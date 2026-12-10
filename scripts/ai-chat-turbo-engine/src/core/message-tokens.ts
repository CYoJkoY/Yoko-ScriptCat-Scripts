import { Tiktoken } from "js-tiktoken/lite";
import cl100kBase from "js-tiktoken/ranks/cl100k_base";

/**
 * Exact token counts for chat messages.
 *
 * The tokenizer is OpenAI's cl100k_base byte-level BPE, the encoding used by
 * GPT-4, GPT-3.5-turbo, and the text-embedding models. The vocabulary ships
 * inside the userscript (about 1 MB) so counts are exact and offline instead
 * of a character heuristic.
 *
 * A message is counted by pre-tokenizing it with the encoding's own pattern
 * and adding the BPE pieces of every match. Pieces never merge across a match
 * boundary, so this equals encoding the whole text, while committed pieces
 * can be counted once and reused while an answer streams.
 */

/** Role and message delimiters that the chat format adds around each message. */
export const MESSAGE_OVERHEAD_TOKENS = 4;

let encoding: Tiktoken | null = null;
let pretokenPattern: RegExp | null = null;

/**
 * The encoding is built on first use: reading the ~1 MB vocabulary takes
 * about 150 ms, so HUD-only paths stay cheap when no message was indexed yet.
 */
function getEncoding(): Tiktoken {
  encoding ??= new Tiktoken(cl100kBase);
  return encoding;
}

function getPretokenPattern(): RegExp {
  /*
   * The pre-tokenization pattern is part of the vocabulary data but typed as
   * private. Reading it keeps the split in sync with the shipped table
   * instead of a hand-copied regex.
   */
  const pattern = (getEncoding() as unknown as { patStr: string }).patStr;
  pretokenPattern ??= new RegExp(pattern, "gu");
  return pretokenPattern;
}

/** Exact BPE tokens of one text, without any chat-format overhead. */
export function countTextTokens(text: string): number {
  if (!text) return 0;
  const bpe = getEncoding();
  let tokens = 0;
  for (const match of text.matchAll(getPretokenPattern())) {
    tokens += bpe.encode(match[0]).length;
  }
  return tokens;
}

/** Exact BPE tokens of one message including its chat-format overhead. */
export function countMessageTokens(text: string): number {
  return countTextTokens(text) + MESSAGE_OVERHEAD_TOKENS;
}

/**
 * Token counter for one message whose text keeps growing.
 *
 * Every pre-token is final once the next one starts: the pattern only extends
 * the last match (a word run, a digit run, a whitespace tail), so counting
 * each finished piece once and re-measuring only the last one gives exactly
 * the same total as re-encoding the whole text on every streaming update.
 */
export interface IncrementalTokenCounter {
  /** Exact tokens of the full text; only the last piece is re-measured. */
  update(text: string): number;
}

export function createIncrementalTokenCounter(): IncrementalTokenCounter {
  const bpe = getEncoding();
  const pattern = getPretokenPattern();
  let committedTokens = 0;
  let settledPieces = 0;
  let previousText = "";

  return {
    update(text: string): number {
      if (!text.startsWith(previousText)) {
        committedTokens = 0;
        settledPieces = 0;
      }
      previousText = text;
      const pieces: string[] = [];
      for (const match of text.matchAll(pattern)) {
        pieces.push(match[0]);
      }
      if (pieces.length === 0) return 0;
      // A shorter text means an edit, not a growing answer: start over.
      if (settledPieces > pieces.length - 1) {
        committedTokens = 0;
        settledPieces = 0;
      }
      // Every piece followed by another one is final and counted once.
      for (let index = settledPieces; index < pieces.length - 1; index++) {
        committedTokens += bpe.encode(pieces[index]).length;
      }
      settledPieces = pieces.length - 1;
      return committedTokens + bpe.encode(pieces[pieces.length - 1]).length;
    },
  };
}

/**
 * Stable content fingerprint of one message, used as its ledger mark.
 *
 * The text is normalized first so a re-render with different whitespace maps
 * to the same mark, and the role prefix keeps a user prompt from colliding
 * with an identical assistant answer. FNV-1a keeps the mark short enough for
 * a storage key and deterministic across sessions.
 */
export function messageMark(
  role: "user" | "assistant",
  text: string,
): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  let hash = 0x811c9dc5;
  for (let index = 0; index < normalized.length; index++) {
    hash ^= normalized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  const prefix = role === "user" ? "u" : "a";
  return `${prefix}:${(hash >>> 0).toString(36)}:${normalized.length.toString(36)}`;
}

/**
 * Whether a message may be marked final.
 *
 * The trailing message of a chat can still be generating, and a slow model
 * may pause far longer than any idle delay, so it is never settled by time
 * alone. A message followed by another one has finished. A message that left
 * the page is final too, unless its element vanished while it was streaming.
 */
export function canSettleMessage(options: {
  followedByAnotherMessage: boolean;
  stillOnPage: boolean;
}): boolean {
  return options.followedByAnotherMessage || !options.stillOnPage;
}
