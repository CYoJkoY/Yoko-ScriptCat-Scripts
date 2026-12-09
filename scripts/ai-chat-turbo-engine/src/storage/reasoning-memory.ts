import { STORAGE_KEY_REASONING } from "../config";
import { reportRecoverableError } from "../core/diagnostics";
import { createReportedStorage } from "./reported";

const memoryStore = createReportedStorage("localStorage", (failure) => {
  const scope =
    failure.operation === "write" || failure.operation === "remove"
      ? "save reasoning memory"
      : "load reasoning memory";
  reportRecoverableError(scope, failure.error);
});

export interface ReasoningRecord {
  mode: "choice" | "toggle";
  key?: string;
  controlLabel?: string;
  path?: string[];
  option?: string;
  hint?: string;
  resultLabel?: string;
  label?: string;
  on?: boolean;
  ts?: number;
}

export type ReasoningMemory = Record<string, ReasoningRecord | ReasoningRecord[]>;

/** Shared guard for JSON payloads read from localStorage or sessionStorage. */
export function isObjectRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toReasoningRecord(value: unknown): ReasoningRecord | null {
  if (!isObjectRecord(value)) return null;
  const mode = value["mode"];
  if (mode !== "choice" && mode !== "toggle") return null;
  const record: ReasoningRecord = { mode };
  const key = value["key"];
  if (typeof key === "string") record.key = key;
  const controlLabel = value["controlLabel"];
  if (typeof controlLabel === "string") record.controlLabel = controlLabel;
  const option = value["option"];
  if (typeof option === "string") record.option = option;
  const hint = value["hint"];
  if (typeof hint === "string") record.hint = hint;
  const resultLabel = value["resultLabel"];
  if (typeof resultLabel === "string") record.resultLabel = resultLabel;
  const label = value["label"];
  if (typeof label === "string") record.label = label;
  const on = value["on"];
  if (typeof on === "boolean") record.on = on;
  const ts = value["ts"];
  if (typeof ts === "number") record.ts = ts;
  const path = value["path"];
  if (Array.isArray(path)) {
    record.path = path.filter((part): part is string => typeof part === "string");
  }
  return record;
}

export function loadReasoningMemory(): ReasoningMemory {
  try {
    const raw = memoryStore.read(STORAGE_KEY_REASONING);
    // The released script treated a missing or empty value as an empty memory.
    const parsed: unknown = raw === null || raw === ""
      ? {}
      : JSON.parse(raw);
    if (!isObjectRecord(parsed)) return {};
    const memory: ReasoningMemory = {};
    for (const [scope, entry] of Object.entries(parsed)) {
      const entries = Array.isArray(entry) ? entry : [entry];
      const records = entries
        .map(toReasoningRecord)
        .filter((record): record is ReasoningRecord => record !== null);
      if (records.length === 1) memory[scope] = records[0];
      if (records.length > 1) memory[scope] = records;
    }
    return memory;
  } catch (error: unknown) {
    reportRecoverableError("load reasoning memory", error);
    return {};
  }
}

export function saveReasoningMemory(memory: ReasoningMemory): void {
  memoryStore.writeJson(STORAGE_KEY_REASONING, memory);
}

/** Gemini account slots (/u/0, /u/1, ...) keep independent reasoning memories. */
export function reasoningScope(): string {
  const account = location.pathname.match(/^\/u\/(\d+)(?:\/|$)/);
  return account ? `${location.hostname}#u${account[1]}` : location.hostname;
}

export function readReasoningRecord(
  memory?: ReasoningMemory,
  mode?: ReasoningRecord["mode"],
): ReasoningRecord | null {
  const all = memory ?? loadReasoningMemory();
  const scoped = all[reasoningScope()] ?? all[location.hostname];
  const records = Array.isArray(scoped) ? scoped : scoped ? [scoped] : [];
  return records
    .filter((record) => !mode || record.mode === mode)
    .sort((first, second) => (second.ts ?? 0) - (first.ts ?? 0))[0] ?? null;
}

export function readReasoningRecords(memory?: ReasoningMemory): ReasoningRecord[] {
  const all = memory ?? loadReasoningMemory();
  const scoped = all[reasoningScope()] ?? all[location.hostname];
  return (Array.isArray(scoped) ? scoped : scoped ? [scoped] : [])
    .slice()
    .sort((first, second) => (first.mode === "toggle" ? -1 : 1) - (second.mode === "toggle" ? -1 : 1));
}

export function writeReasoningRecord(record: ReasoningRecord): ReasoningRecord {
  const memory = loadReasoningMemory();
  const scope = reasoningScope();
  const existing = memory[scope] ?? memory[location.hostname];
  const records = Array.isArray(existing) ? existing : existing ? [existing] : [];
  const next = records.filter((saved) => saved.mode !== record.mode);
  next.push(record);
  memory[scope] = next.length === 1 ? next[0] : next;
  // A scoped write supersedes the old hostname-wide record.
  if (scope !== location.hostname) delete memory[location.hostname];
  saveReasoningMemory(memory);
  return record;
}

export function clearReasoningRecord(): void {
  const memory = loadReasoningMemory();
  delete memory[reasoningScope()];
  delete memory[location.hostname];
  saveReasoningMemory(memory);
}
