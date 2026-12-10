import { STORAGE_KEY_TOKEN_LEDGER } from "../config";
import { reportRecoverableError } from "../core/diagnostics";
import { createReportedStorage } from "./reported";
import { isObjectRecord } from "./reasoning-memory";

/**
 * Cumulative token usage for one conversation.
 *
 * A conversation can be closed and reopened at any time, so the ledger is
 * persisted and each message is recorded once under a stable mark: the site's
 * message id when the markup exposes one, otherwise the role and a content
 * fingerprint. Re-rendering a history, streaming an answer, or reopening the
 * page then re-reads the same marks instead of counting a message again.
 */

const ledgerStore = createReportedStorage("localStorage", (failure) => {
  const scope =
    failure.operation === "write" || failure.operation === "remove"
      ? "save token ledger"
      : "load token ledger";
  reportRecoverableError(scope, failure.error);
});

/** Conversations kept on disk; the least recently used entry is dropped. */
export const TOKEN_LEDGER_MAX_CONVERSATIONS = 40;

export interface TokenLedgerEntry {
  inputTokens: number;
  outputTokens: number;
  /** False while a message was counted before it finished streaming. */
  settled: boolean;
  text?: string;
  ts: number;
}

export interface TokenLedgerConversation {
  entries: Record<string, TokenLedgerEntry>;
  aliases?: Record<string, string>;
  order: string[];
  ts: number;
}

export type TokenLedger = Record<string, TokenLedgerConversation>;

function countOf(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0;
}

function toEntry(value: unknown): TokenLedgerEntry | null {
  if (!isObjectRecord(value)) return null;
  const inputTokens = countOf(value["inputTokens"]);
  const outputTokens = countOf(value["outputTokens"]);
  if (inputTokens + outputTokens === 0) return null;
  return {
    inputTokens,
    outputTokens,
    settled: value["settled"] === true,
    ...(typeof value["text"] === "string" ? { text: value["text"] } : {}),
    ts: countOf(value["ts"]),
  };
}

function toConversation(value: unknown): TokenLedgerConversation | null {
  if (!isObjectRecord(value)) return null;
  const rawEntries = value["entries"];
  if (!isObjectRecord(rawEntries)) return null;
  const entries: Record<string, TokenLedgerEntry> = {};
  const order: string[] = [];
  for (const [rawMark, rawEntry] of Object.entries(rawEntries)) {
    const entry = toEntry(rawEntry);
    if (!entry) continue;
    const mark = rawMark.replace(/#\d+$/, "");
    const previous = entries[mark];
    entries[mark] = previous
      ? {
          inputTokens: Math.max(previous.inputTokens, entry.inputTokens),
          outputTokens: Math.max(previous.outputTokens, entry.outputTokens),
          settled: previous.settled || entry.settled,
          ts: Math.max(previous.ts, entry.ts),
        }
      : entry;
    if (!previous) order.push(mark);
  }
  const rawOrder = value["order"];
  if (Array.isArray(rawOrder)) {
    const ordered = [...new Set(rawOrder
      .filter((mark): mark is string => typeof mark === "string")
      .map((mark) => mark.replace(/#\d+$/, ""))
      .filter((mark) => mark in entries))];
    for (const mark of order) if (!ordered.includes(mark)) ordered.push(mark);
    order.splice(0, order.length, ...ordered);
  }
  const aliases: Record<string, string> = {};
  if (isObjectRecord(value["aliases"])) {
    for (const [alias, target] of Object.entries(value["aliases"])) {
      if (typeof target === "string" && target in entries) aliases[alias] = target;
    }
  }
  return { entries, aliases, order, ts: countOf(value["ts"]) };
}

export function loadTokenLedger(): TokenLedger {
  try {
    const raw = ledgerStore.read(STORAGE_KEY_TOKEN_LEDGER);
    const parsed: unknown = raw === null || raw === "" ? {} : JSON.parse(raw);
    if (!isObjectRecord(parsed)) return {};
    const ledger: TokenLedger = {};
    for (const [scope, value] of Object.entries(parsed)) {
      const conversation = toConversation(value);
      if (conversation) ledger[scope] = conversation;
    }
    return ledger;
  } catch (error: unknown) {
    reportRecoverableError("load token ledger", error);
    return {};
  }
}

export function saveTokenLedger(ledger: TokenLedger): void {
  ledgerStore.writeJson(STORAGE_KEY_TOKEN_LEDGER, ledger);
}

/** Drop the oldest conversations so the stored ledger stays bounded. */
export function pruneTokenLedger(ledger: TokenLedger): void {
  const scopes = Object.keys(ledger);
  if (scopes.length <= TOKEN_LEDGER_MAX_CONVERSATIONS) return;
  scopes
    .sort((first, second) => ledger[first].ts - ledger[second].ts)
    .slice(0, scopes.length - TOKEN_LEDGER_MAX_CONVERSATIONS)
    .forEach((scope) => delete ledger[scope]);
}

export interface ConversationTokens {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export function sumConversationTokens(
  conversation: TokenLedgerConversation | undefined,
): ConversationTokens {
  let inputTokens = 0;
  let outputTokens = 0;
  if (conversation) {
    for (const entry of Object.values(conversation.entries)) {
      inputTokens += entry.inputTokens;
      outputTokens += entry.outputTokens;
    }
  }
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
  };
}

/**
 * Record one message under its mark. A settled entry is final: streaming
 * re-renders of the same message update nothing once the answer completed,
 * and a reopened conversation never re-counts a message already final.
 * Returns the conversation's totals after the write.
 */
export function recordMessageTokens(
  ledger: TokenLedger,
  scope: string,
  mark: string,
  tokens: { input: number; output: number; settled: boolean; text?: string },
  now: number,
): ConversationTokens {
  let conversation = ledger[scope];
  if (!conversation) {
    conversation = { entries: {}, order: [], ts: now };
    ledger[scope] = conversation;
  }
  conversation.ts = now;

  const existing = conversation.entries[mark];
  if (existing?.settled === true) return sumConversationTokens(conversation);

  conversation.entries[mark] = {
    inputTokens: Math.max(existing?.inputTokens ?? 0, countOf(tokens.input)),
    outputTokens: Math.max(existing?.outputTokens ?? 0, countOf(tokens.output)),
    settled: tokens.settled,
    ...(tokens.text !== undefined ? { text: tokens.text } : {}),
    ts: now,
  };
  if (!existing) conversation.order.push(mark);

  return sumConversationTokens(conversation);
}

export function resolveMessageMark(
  ledger: TokenLedger,
  scope: string,
  mark: string,
  text?: string,
): string {
  const conversation = ledger[scope];
  const known = conversation?.aliases?.[mark];
  if (known) return known;
  if (!conversation || conversation.entries[mark] || !text) return mark;
  const matches = Object.entries(conversation.entries).filter(([candidate, entry]) =>
    !entry.settled && candidate.slice(0, 2) === mark.slice(0, 2) &&
    entry.text && (text.startsWith(entry.text) || entry.text.startsWith(text)),
  );
  return matches.length === 1 ? matches[0][0] : mark;
}

export function linkMessageMark(
  ledger: TokenLedger,
  scope: string,
  alias: string,
  target: string,
): boolean {
  const conversation = ledger[scope];
  if (!conversation || alias === target || conversation.aliases?.[alias] === target) return false;
  conversation.aliases ??= {};
  conversation.aliases[alias] = target;
  return true;
}
