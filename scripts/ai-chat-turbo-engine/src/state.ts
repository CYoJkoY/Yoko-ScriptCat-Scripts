import {
  DEFAULT_MESSAGE_LIMIT,
  DEFAULT_TOKEN_LIMIT,
  MESSAGE_LIMIT_MAX,
  MESSAGE_LIMIT_MIN,
  SIDEBAR_PEEK_DELAY_MAX,
  SIDEBAR_PEEK_DELAY_MIN,
  SIDEBAR_PEEK_HIDE_DELAY_MS,
  SIDEBAR_PEEK_SHOW_DELAY_MS,
  STORAGE_KEY_CONFIG,
  TOKEN_LIMIT_MAX,
  TOKEN_LIMIT_MIN,
} from "./config";
import { reportRecoverableError } from "./core/diagnostics";
import { createReportedStorage } from "./storage/reported";
import type { TurnRecord } from "./core/turns";

export type HudTheme = "auto" | "light" | "dark";

export interface PersistedEngineConfig {
  pruneEnabled: boolean;
  keepTurns: number;
  messageLimit: number;
  tokenLimit: number;
  collapseCode: boolean;
  virtualFileEnabled: boolean;
  sidebarPeekEnabled: boolean;
  sidebarPeekDelayMs: number;
  sidebarPeekHideDelayMs: number;
  newChatShortcutLock: boolean;
  rememberReasoning: boolean;
  rememberTools: boolean;
  hudTheme: HudTheme;
}

const DEFAULT_PERSISTED_CONFIG: PersistedEngineConfig = {
  pruneEnabled: true,
  keepTurns: 8,
  messageLimit: DEFAULT_MESSAGE_LIMIT,
  tokenLimit: DEFAULT_TOKEN_LIMIT,
  collapseCode: true,
  virtualFileEnabled: true,
  sidebarPeekEnabled: true,
  sidebarPeekDelayMs: SIDEBAR_PEEK_SHOW_DELAY_MS,
  sidebarPeekHideDelayMs: SIDEBAR_PEEK_HIDE_DELAY_MS,
  newChatShortcutLock: true,
  rememberReasoning: true,
  rememberTools: true,
  hudTheme: "auto",
};

/**
 * Reads and writes keep the released diagnostics: one message per failed
 * settings load or save, routed through the shared adapter.
 */
const configStore = createReportedStorage("localStorage", (failure) => {
  const scope =
    failure.operation === "write" || failure.operation === "remove"
      ? "save engine config"
      : "load saved engine config";
  reportRecoverableError(scope, failure.error);
});

/** Mutable engine state shared by the HUD, turn pruning, and code folding. */
export interface EngineState extends PersistedEngineConfig {
  hudOpen: boolean;
  totalTurns: number;
  hiddenCount: number;
  foldedCodeCount: number;
  indexedTurns: TurnRecord[];
  tokenInput: number;
  tokenOutput: number;
}

function clampSidebarPeekDelay(rawDelay: unknown, fallback: number): number {
  const numericDelay = Number(rawDelay);
  if (!Number.isFinite(numericDelay)) return fallback;
  return Math.min(
    SIDEBAR_PEEK_DELAY_MAX,
    Math.max(SIDEBAR_PEEK_DELAY_MIN, Math.round(numericDelay)),
  );
}

export function normalizeSidebarPeekDelay(rawDelay: unknown): number {
  return clampSidebarPeekDelay(rawDelay, SIDEBAR_PEEK_SHOW_DELAY_MS);
}

export function normalizeSidebarPeekHideDelay(rawDelay: unknown): number {
  return clampSidebarPeekDelay(rawDelay, SIDEBAR_PEEK_HIDE_DELAY_MS);
}

/** Persisted subset of the engine state; key order matches the legacy payload. */
type SavedEngineConfig = Partial<PersistedEngineConfig>;

export function createEngineState(): EngineState {
  return {
    ...DEFAULT_PERSISTED_CONFIG,
    hudOpen: false,
    totalTurns: 0,
    hiddenCount: 0,
    foldedCodeCount: 0,
    indexedTurns: [],
    tokenInput: 0,
    tokenOutput: 0,
  };
}

export function normalizeMessageLimit(rawLimit: unknown): number {
  const numericLimit = Number(rawLimit);
  if (!Number.isFinite(numericLimit)) return DEFAULT_MESSAGE_LIMIT;
  return Math.min(
    MESSAGE_LIMIT_MAX,
    Math.max(MESSAGE_LIMIT_MIN, Math.round(numericLimit)),
  );
}

export function normalizeTokenLimit(rawLimit: unknown): number {
  const numericLimit = Number(rawLimit);
  if (!Number.isFinite(numericLimit)) return DEFAULT_TOKEN_LIMIT;
  return Math.min(
    TOKEN_LIMIT_MAX,
    Math.max(TOKEN_LIMIT_MIN, Math.round(numericLimit)),
  );
}

function isSavedConfig(value: unknown): value is SavedEngineConfig {
  return typeof value === "object" && value !== null;
}

/** Read the stored settings; malformed payloads keep every default. */
export function loadSavedConfig(state: EngineState): void {
  try {
    const raw = configStore.read(STORAGE_KEY_CONFIG);
    if (raw === null || raw === "") return;
    const parsed: unknown = JSON.parse(raw);
    if (!isSavedConfig(parsed)) return;
    if (typeof parsed.keepTurns === "number" && !isNaN(parsed.keepTurns)) {
      state.keepTurns = Math.max(2, Math.min(50, parsed.keepTurns));
    }
    if (
      typeof parsed.messageLimit === "number" &&
      Number.isFinite(parsed.messageLimit)
    ) {
      state.messageLimit = normalizeMessageLimit(parsed.messageLimit);
    }
    if (
      typeof parsed.tokenLimit === "number" &&
      Number.isFinite(parsed.tokenLimit)
    ) {
      state.tokenLimit = normalizeTokenLimit(parsed.tokenLimit);
    }
    if (typeof parsed.pruneEnabled === "boolean") {
      state.pruneEnabled = parsed.pruneEnabled;
    }
    if (typeof parsed.collapseCode === "boolean") {
      state.collapseCode = parsed.collapseCode;
    }
    if (typeof parsed.virtualFileEnabled === "boolean") {
      state.virtualFileEnabled = parsed.virtualFileEnabled;
    }
    if (typeof parsed.sidebarPeekEnabled === "boolean") {
      state.sidebarPeekEnabled = parsed.sidebarPeekEnabled;
    }
    if (
      typeof parsed.sidebarPeekDelayMs === "number" &&
      Number.isFinite(parsed.sidebarPeekDelayMs)
    ) {
      state.sidebarPeekDelayMs = normalizeSidebarPeekDelay(
        parsed.sidebarPeekDelayMs,
      );
    }
    if (
      typeof parsed.sidebarPeekHideDelayMs === "number" &&
      Number.isFinite(parsed.sidebarPeekHideDelayMs)
    ) {
      state.sidebarPeekHideDelayMs = normalizeSidebarPeekHideDelay(
        parsed.sidebarPeekHideDelayMs,
      );
    }
    if (typeof parsed.newChatShortcutLock === "boolean") {
      state.newChatShortcutLock = parsed.newChatShortcutLock;
    }
    if (typeof parsed.rememberReasoning === "boolean") {
      state.rememberReasoning = parsed.rememberReasoning;
    }
    if (typeof parsed.rememberTools === "boolean") {
      state.rememberTools = parsed.rememberTools;
    }
    if (
      parsed.hudTheme === "auto" ||
      parsed.hudTheme === "light" ||
      parsed.hudTheme === "dark"
    ) {
      state.hudTheme = parsed.hudTheme;
    }
  } catch (error: unknown) {
    reportRecoverableError("load saved engine config", error);
  }
}

/** Restore persisted defaults without touching live counters or HUD placement. */
export function resetPersistedConfig(state: EngineState): void {
  Object.assign(state, DEFAULT_PERSISTED_CONFIG);
}

export function saveCurrentConfig(state: EngineState): void {
  try {
    const config: PersistedEngineConfig = {
      keepTurns: state.keepTurns,
      messageLimit: state.messageLimit,
      tokenLimit: state.tokenLimit,
      pruneEnabled: state.pruneEnabled,
      collapseCode: state.collapseCode,
      virtualFileEnabled: state.virtualFileEnabled,
      sidebarPeekEnabled: state.sidebarPeekEnabled,
      sidebarPeekDelayMs: state.sidebarPeekDelayMs,
      sidebarPeekHideDelayMs: state.sidebarPeekHideDelayMs,
      newChatShortcutLock: state.newChatShortcutLock,
      rememberReasoning: state.rememberReasoning,
      rememberTools: state.rememberTools,
      hudTheme: state.hudTheme,
    };
    configStore.write(STORAGE_KEY_CONFIG, JSON.stringify(config));
  } catch (error: unknown) {
    reportRecoverableError("save engine config", error);
  }
}
