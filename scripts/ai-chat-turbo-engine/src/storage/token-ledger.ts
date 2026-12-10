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
/** Settled message marks kept per conversation. */
export const TOKEN_LEDGER_MAX_MESSAGES = 600;

export interface TokenLedgerEntry {
  inputTokens: number;
  outputTokens: number;
  /** False while a message was counted before it finished streaming. */
  settled: boolean;
  ts: number;
}

export interface TokenLedgerConversation {
  entries: Record<string, TokenLedgerEntry>;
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
    ts: countOf(value["ts"]),
  };
}

function toConversation(value: unknown): TokenLedgerConversation | null {
  if (!isObjectRecord(value)) return null;
  const rawEntries = value["entries"];
  if (!isObjectRecord(rawEntries)) return null;
  const entries: Record<string, TokenLedgerEntry> = {};
  const order: string[] = [];
  for (const [mark, rawEntry] of Object.entries(rawEntries)) {
    const entry = toEntry(rawEntry);
    if (!entry) continue;
    entries[mark] = entry;
    order.push(mark);
  }
  const rawOrder = value["order"];
  if (Array.isArray(rawOrder)) {
    const ordered = rawOrder.filter(
      (mark): mark is string => typeof mark === "string" && mark in entries,
    );
    for (const mark of order) if (!ordered.includes(mark)) ordered.push(mark);
    order.splice(0, order.length, ...ordered);
  }
  return { entries, order, ts: countOf(value["ts"]) };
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
  tokens: { input: number; output: number; settled: boolean },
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
    inputTokens: countOf(tokens.input),
    outputTokens: countOf(tokens.output),
    settled: tokens.settled,
    ts: now,
  };
  if (!existing) conversation.order.push(mark);

  trimSettledEntries(conversation);
  return sumConversationTokens(conversation);
}

/**
 * Keep only the newest settled marks when the cap is exceeded.
 *
 * A provisional entry is either the growing tail of an answer or a message
 * that left the page before it settled; it is re-measured from the DOM when
 * it comes back, and callers forget it explicitly. The cap therefore only
 * evicts final messages, so a long conversation keeps its accumulated total
 * instead of losing old ones to a stream of provisional re-writes.
 */
function trimSettledEntries(conversation: TokenLedgerConversation): void {
  let settledCount = 0;
  for (const mark of conversation.order) {
    if (conversation.entries[mark]?.settled === true) settledCount += 1;
  }
  const excess = Math.max(0, settledCount - TOKEN_LEDGER_MAX_MESSAGES);
  if (excess === 0) return;
  let toEvict = excess;
  conversation.order = conversation.order.filter((mark) => {
    if (toEvict === 0 || conversation.entries[mark]?.settled !== true) {
      return true;
    }
    toEvict -= 1;
    delete conversation.entries[mark];
    return false;
  });
}

/**
 * Forget one provisional mark, e.g. when a streaming answer grew or an
 * element left the page before its text settled. Settled marks never match.
 */
export function forgetMessageMark(
  ledger: TokenLedger,
  scope: string,
  mark: string,
): void {
  const conversation = ledger[scope];
  if (!conversation || !(mark in conversation.entries)) return;
  // A settled message is part of the cumulative total even after its DOM
  // element is gone: dropping it here would lose history the page can no
  // longer re-measure. Only provisional marks are forgotten.
  if (conversation.entries[mark]?.settled === true) return;
  delete conversation.entries[mark];
  const index = conversation.order.indexOf(mark);
  if (index !== -1) conversation.order.splice(index, 1);
}
