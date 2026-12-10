import type { PlatformDefinition } from "../config";
import {
  HUD_ID,
  LOAD_RING_CIRCUMFERENCE,
  LOAD_RING_RADIUS,
  LOAD_WARNING_RATIO,
  SIDEBAR_PEEK_DELAY_MAX,
  SIDEBAR_PEEK_DELAY_MIN,
  SEARCH_LIMIT,
  SEARCH_PREVIEW_LIMIT,
  STORAGE_KEY_DOCK,
  STORAGE_KEY_POS,
  TOKEN_LIMIT_MAX,
  TOKEN_LIMIT_MIN,
} from "../config";
import type { CodeBlockUtils, ElementFactory } from "./code-blocks";
import type { ReasoningUtils } from "../core/reasoning";
import type { ToolMemoryUtils } from "../core/tool-memory";
import type { HandoffUtils } from "../core/handoff";
import { NEW_CHAT_ALTERNATIVE_MODIFIERS } from "../core/new-chat";
import type {
  NewChatLockSnapshot,
  NewChatLockStatus,
  NewChatLockUtils,
} from "../core/new-chat-lock";
import { reportRecoverableError } from "../core/diagnostics";
import {
  resetPersistedConfig,
  normalizeSidebarPeekDelay,
  normalizeSidebarPeekHideDelay,
  normalizeTokenLimit,
  type EngineState,
  type HudTheme,
} from "../state";
import { createReportedStorage } from "../storage/reported";
import { HUD_STYLES } from "./hud-styles";
import { createUiIcon } from "./icons";

const positionStore = createReportedStorage("localStorage", (failure) => {
  const scope =
    failure.operation === "write" || failure.operation === "remove"
      ? "save pill position"
      : "restore pill position";
  reportRecoverableError(scope, failure.error);
});

const THEME_ATTRIBUTES = [
  "class",
  "style",
  "data-theme",
  "data-color-mode",
  "data-theme-mode",
  "data-mode",
  "data-color-scheme",
] as const;

/** Screen edge the HUD info display is folded into. */
type HudDockSide = "left" | "right";

/** Distance from an edge that turns a drag release into a dock. */
const DOCK_EDGE_SNAP = 26;
/** Visible width of the collapsed side tab while docked. */
const DOCK_TAB_WIDTH = 44;
const DOCK_TAB_HEIGHT = 86;

interface HudRefs {
  total: HTMLElement;
  hidden: HTMLElement;
  folded: HTMLElement;
  files: HTMLElement;
  tokenInput: HTMLElement;
  tokenOutput: HTMLElement;
  totalStatusItem: HTMLElement;
  warning: HTMLElement;
  warningText: HTMLElement;
  panel: HTMLElement;
  backdrop: HTMLElement;
  pillRoot: HTMLElement;
  dockButton: HTMLButtonElement;
  newChatLockButton: HTMLButtonElement;
  newChatLockStatus: HTMLElement;
  pillCount: HTMLElement;
  usagePercent: HTMLElement;
  usageDetail: HTMLElement;
  usageProgress: HTMLElement;
  pillLoadProgress: SVGElement;
  liveRegion: HTMLElement;
  signature: string;
}

export interface HudDeps {
  el: ElementFactory;
  state: EngineState;
  currentPlatform: PlatformDefinition;
  version: string;
  reasoningStatusNode: HTMLElement;
  reasoningDiagnosticsNode: HTMLElement;
  toolStatusNode: HTMLElement;
  codeBlocks: Pick<
    CodeBlockUtils,
    "requestCodeScan" | "requestCodeScanForTurn"
  >;
  reasoning: Pick<
    ReasoningUtils,
    | "attachStatusNode"
    | "attachDiagnosticsNode"
    | "scheduleReasoningRestore"
    | "renderReasoningStatus"
    | "renderDiagnostics"
  >;
  toolMemory: Pick<
    ToolMemoryUtils,
    "attachStatusNode" | "scheduleRestore" | "renderStatus"
  >;
  handoff: HandoffUtils;
  newChatLock: Pick<NewChatLockUtils, "toggle" | "deactivate" | "subscribe">;
  isEngineDormant: () => boolean;
  requestUpdate: () => void;
  requestFullTurnSync: () => void;
  saveConfig: () => void;
  markRestoredTurn: (turnElement: Element) => void;
  /** Finish pending text extraction and return how many turns remain queued. */
  flushTextIndex: () => number;
  activeFileCount: () => number;
  clearFiles: () => void;
  /** Drop an active hover peek after the preference is switched off. */
  syncSidebarPeek: () => void;
  injectStyles: () => void;
}

interface PillPosition {
  readonly x: number;
  readonly y: number;
}

export interface HudUtils {
  buildHUD(): void;
  ensureHUDMounted(): void;
  togglePanel(forceState?: boolean): void;
  updateHudDashboard(): void;
  teardown(): void;
}

function isPillPosition(value: unknown): value is PillPosition {
  if (typeof value !== "object" || value === null) return false;
  if (!("x" in value) || !("y" in value)) return false;
  return typeof value.x === "number" && typeof value.y === "number";
}

export function parseHudTheme(value: unknown): HudTheme {
  return value === "light" || value === "dark" ? value : "auto";
}

function themeFromText(value: string | null | undefined): "light" | "dark" | null {
  if (!value) return null;
  const normalized = value.toLowerCase();
  if (normalized.includes("dark") || normalized.includes("night")) return "dark";
  if (normalized.includes("light") || normalized.includes("day")) return "light";
  return null;
}

function themeFromClasses(node: Element): "light" | "dark" | null {
  const tokens = Array.from(node.classList, (token) => token.toLowerCase());
  for (const token of tokens) {
    if (
      token === "dark" ||
      token === "night" ||
      token === "theme-dark" ||
      token === "dark-theme" ||
      token.startsWith("dark-") ||
      token.endsWith("-dark")
    ) {
      return "dark";
    }
  }
  for (const token of tokens) {
    if (
      token === "light" ||
      token === "day" ||
      token === "theme-light" ||
      token === "light-theme" ||
      token.startsWith("light-") ||
      token.endsWith("-light")
    ) {
      return "light";
    }
  }
  return null;
}

function parseCssColor(
  value: string,
): { r: number; g: number; b: number; a: number } | null {
  const match = value.trim().match(/^rgba?\(([^)]+)\)$/i);
  if (!match) return null;
  const parts = match[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const red = Number(parts[0]);
  const green = Number(parts[1]);
  const blue = Number(parts[2]);
  const alpha = parts.length >= 4 ? Number(parts[3]) : 1;
  if (![red, green, blue, alpha].every(Number.isFinite)) return null;
  return { r: red, g: green, b: blue, a: alpha };
}

function relativeLuminance(color: { r: number; g: number; b: number }): number {
  const channel = (value: number): number => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  };
  return (
    0.2126 * channel(color.r) +
    0.7152 * channel(color.g) +
    0.0722 * channel(color.b)
  );
}

function detectBackgroundTheme(): "light" | "dark" | null {
  for (const node of [document.documentElement, document.body]) {
    if (!node) continue;
    const background = window.getComputedStyle(node).backgroundColor;
    const color = parseCssColor(background);
    if (!color || color.a === 0) continue;
    return relativeLuminance(color) < 0.35 ? "dark" : "light";
  }
  return null;
}

function detectHostTheme(): "light" | "dark" {
  const nodes = [document.documentElement, document.body];

  for (const node of nodes) {
    if (!node) continue;
    const fromClasses = themeFromClasses(node);
    if (fromClasses) return fromClasses;
  }

  for (const node of nodes) {
    if (!node) continue;
    for (const attribute of THEME_ATTRIBUTES) {
      if (attribute === "class" || attribute === "style") continue;
      const fromAttribute = themeFromText(node.getAttribute(attribute));
      if (fromAttribute) return fromAttribute;
    }
  }

  for (const node of nodes) {
    if (!node) continue;
    const scheme = window
      .getComputedStyle(node)
      .getPropertyValue("color-scheme");
    const fromScheme = themeFromText(scheme);
    if (fromScheme) return fromScheme;
  }

  const fromBackground = detectBackgroundTheme();
  if (fromBackground) return fromBackground;

  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

function resolveLoadTone(
  used: number,
  limit: number,
): "critical" | "warning" | "normal" {
  if (limit <= 0) return "normal";
  const loadRatio = used / limit;
  if (loadRatio >= 1) return "critical";
  if (loadRatio >= LOAD_WARNING_RATIO) return "warning";
  return "normal";
}

/** Compact display for a cumulative token count: 1234 stays exact. */
export function formatTokenCount(value: number): string {
  const count = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  if (count >= 1_000_000) return (count / 1_000_000).toFixed(1) + "M";
  if (count >= 10_000) return (count / 1_000).toFixed(1) + "k";
  return String(count);
}

export function createHudUtils(deps: HudDeps): HudUtils {
  const {
    el,
    state,
    currentPlatform,
    version: VERSION,
    reasoningStatusNode,
    reasoningDiagnosticsNode,
    toolStatusNode,
    codeBlocks,
    reasoning,
    toolMemory,
    handoff,
    newChatLock,
    isEngineDormant,
    requestUpdate,
    requestFullTurnSync,
    saveConfig,
    markRestoredTurn,
    flushTextIndex,
    activeFileCount,
    clearFiles,
    injectStyles,
  } = deps;

  let hudRootElement: HTMLElement | null = null;
  let hudShadowRoot: ShadowRoot | null = null;
  let hudStats: HudRefs | null = null;
  let unsubscribeNewChatLock: (() => void) | null = null;
  let searchInput: HTMLInputElement | null = null;
  let searchResultsBox: HTMLElement | null = null;
  let searchDebounceTimer: number | null = null;
  let searchRefreshTimer: number | null = null;
  let announceTimer: number | null = null;
  let themeObserver: MutationObserver | null = null;
  let themeMediaQuery: MediaQueryList | null = null;
  let cleanupPillDrag: (() => void) | null = null;
  let suppressPillClick = false;
  let focusBeforeOpen: HTMLElement | null = null;
  let dockSide: HudDockSide | null = null;
  /** Repositions the pill after the dock state changes; set while mounted. */
  let dockController:
    | ((side: HudDockSide | null, wasDocked?: boolean) => void)
    | null = null;

  function parseDockSide(value: unknown): HudDockSide | null {
    return value === "left" || value === "right" ? value : null;
  }

  function readDockSide(): HudDockSide | null {
    try {
      return parseDockSide(positionStore.read(STORAGE_KEY_DOCK));
    } catch (error: unknown) {
      reportRecoverableError("restore HUD dock", error);
      return null;
    }
  }

  function persistDockSide(side: HudDockSide | null): void {
    if (side) positionStore.write(STORAGE_KEY_DOCK, side);
    else positionStore.remove(STORAGE_KEY_DOCK);
  }

  /**
   * The dock state lives in two places: the host attribute drives the set of
   * styles that fold the pill into a side tab, and the backdrop attribute turns
   * the modal into a drawer sliding out of the same edge.
   */
  function syncDockChrome(): void {
    if (!hudStats) return;
    if (hudRootElement) {
      if (dockSide) hudRootElement.setAttribute("data-hud-dock", dockSide);
      else hudRootElement.removeAttribute("data-hud-dock");
    }
    if (dockSide) hudStats.backdrop.setAttribute("data-dock", dockSide);
    else hudStats.backdrop.removeAttribute("data-dock");

    const docked = dockSide !== null;
    hudStats.dockButton.textContent = docked ? "取消贴边" : "贴边";
    hudStats.dockButton.title = docked
      ? "取消贴边，恢复悬浮仪表"
      : "贴到屏幕边缘，收成侧边信息条";
    hudStats.dockButton.setAttribute("aria-pressed", docked ? "true" : "false");
    hudStats.dockButton.setAttribute(
      "aria-label",
      docked ? "取消贴边，恢复悬浮仪表" : "把信息面板贴到屏幕边缘",
    );
  }

  function setDockSide(side: HudDockSide | null): void {
    if (dockSide === side) return;
    const wasDocked = dockSide !== null;
    dockSide = side;
    persistDockSide(side);
    syncDockChrome();
    dockController?.(side, wasDocked);
  }

  let keepValue: HTMLElement | null = null;
  let tokenLimitInput: HTMLInputElement | null = null;
  let sidebarPeekDelayInput: HTMLInputElement | null = null;
  let sidebarPeekHideDelayInput: HTMLInputElement | null = null;
  let themeSelect: HTMLSelectElement | null = null;
  let advancedSettings: HTMLDetailsElement | null = null;
  let chkPrune: HTMLInputElement | null = null;
  let chkCollapse: HTMLInputElement | null = null;
  let chkVirtualFile: HTMLInputElement | null = null;
  let chkSidebarPeek: HTMLInputElement | null = null;
  let chkNewChatLock: HTMLInputElement | null = null;
  let chkReasoning: HTMLInputElement | null = null;
  let chkTools: HTMLInputElement | null = null;

  function announce(message: string): void {
    if (!hudStats) return;
    if (announceTimer !== null) {
      window.clearTimeout(announceTimer);
      announceTimer = null;
    }
    hudStats.liveRegion.textContent = message;
    announceTimer = window.setTimeout(() => {
      if (hudStats) hudStats.liveRegion.textContent = "";
      announceTimer = null;
    }, 2400);
  }

  function syncTheme(): void {
    if (!hudRootElement) return;
    const resolved =
      state.hudTheme === "auto" ? detectHostTheme() : state.hudTheme;
    if (hudRootElement.dataset["hudTheme"] !== resolved) {
      hudRootElement.dataset["hudTheme"] = resolved;
    }
  }

  function bindThemeWatchers(): void {
    if (themeObserver || !hudRootElement) return;
    themeObserver = new MutationObserver(() => syncTheme());
    const options: MutationObserverInit = {
      attributes: true,
      attributeFilter: Array.from(THEME_ATTRIBUTES),
    };
    themeObserver.observe(document.documentElement, options);
    if (document.body) themeObserver.observe(document.body, options);

    if (typeof window.matchMedia === "function") {
      themeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      themeMediaQuery.addEventListener("change", syncTheme);
    }
  }

  function unbindThemeWatchers(): void {
    themeObserver?.disconnect();
    themeObserver = null;
    if (themeMediaQuery) {
      themeMediaQuery.removeEventListener("change", syncTheme);
      themeMediaQuery = null;
    }
  }

  function syncControls(): void {
    if (keepValue) keepValue.textContent = String(state.keepTurns);
    if (tokenLimitInput) {
      tokenLimitInput.value = String(state.tokenLimit);
    }
    if (sidebarPeekDelayInput) {
      sidebarPeekDelayInput.value = String(state.sidebarPeekDelayMs);
    }
    if (sidebarPeekHideDelayInput) {
      sidebarPeekHideDelayInput.value = String(state.sidebarPeekHideDelayMs);
    }
    if (themeSelect) themeSelect.value = state.hudTheme;
    if (chkPrune) chkPrune.checked = state.pruneEnabled;
    if (chkCollapse) chkCollapse.checked = state.collapseCode;
    if (chkVirtualFile) chkVirtualFile.checked = state.virtualFileEnabled;
    if (chkSidebarPeek) chkSidebarPeek.checked = state.sidebarPeekEnabled;
    if (chkNewChatLock) chkNewChatLock.checked = state.newChatShortcutLock;
    if (chkReasoning) chkReasoning.checked = state.rememberReasoning;
    if (chkTools) chkTools.checked = state.rememberTools;
  }

  function resetAllSettings(): void {
    if (
      !window.confirm(
        "恢复默认设置？HUD 位置、当前统计与会话数据会保留。",
      )
    ) {
      return;
    }
    resetPersistedConfig(state);
    syncControls();
    deps.syncSidebarPeek();
    saveConfig();
    syncTheme();
    if (!state.virtualFileEnabled) clearFiles();
    codeBlocks.requestCodeScan();
    requestFullTurnSync();
    requestUpdate();
    reasoning.scheduleReasoningRestore();
    reasoning.renderReasoningStatus();
    toolMemory.scheduleRestore();
    toolMemory.renderStatus();
    if (hudStats) {
      hudStats.signature = "";
      updateHudDashboard();
    }
    announce("已恢复默认设置");
  }

  function newChatLockButtonLabel(status: NewChatLockStatus): string {
    if (status === "active") return "退出快捷键接管";
    if (status === "activating") return "正在接管…";
    if (status === "unsupported") return "当前浏览器不支持接管";
    return "全屏接管 Ctrl+Shift+O";
  }

  function newChatLockHint(snapshot: NewChatLockSnapshot): string {
    if (snapshot.status === "unsupported") {
      return "当前浏览器不支持键盘锁，请在 Chrome 或 Edge 中使用。";
    }
    if (snapshot.status === "activating") return "正在申请全屏并接管快捷键…";
    if (snapshot.status === "active") {
      return "接管中：Ctrl+Shift+O 打开新对话。按 Esc 退出全屏并恢复浏览器快捷键。";
    }
    if (snapshot.status === "error") {
      const reason = snapshot.error ?? "浏览器未允许键盘锁";
      return `接管失败：${reason}。请重试。`;
    }
    return `浏览器把 Ctrl+Shift+O 用于收藏夹。按 ${NEW_CHAT_ALTERNATIVE_MODIFIERS} 无需接管即可打开新对话；自动接管已开启时，在页面内完成新对话后，下一次点击或按键会全屏锁住 Ctrl+Shift+O，按 Esc 退出全屏即恢复浏览器快捷键。`;
  }

  function renderNewChatLockStatus(snapshot: NewChatLockSnapshot): void {
    if (!hudStats) return;
    const button = hudStats.newChatLockButton;
    button.disabled =
      snapshot.status === "unsupported" || snapshot.status === "activating";
    button.textContent = newChatLockButtonLabel(snapshot.status);
    button.setAttribute("aria-pressed", String(snapshot.status === "active"));
    hudStats.newChatLockStatus.textContent = newChatLockHint(snapshot);
  }

  function updateHudDashboard(): void {
    syncTheme();
    if (!hudStats) return;
    const fileCount = activeFileCount();
    const hudSignature =
      String(state.totalTurns) +
      "|" +
      String(state.hiddenCount) +
      "|" +
      String(state.foldedCodeCount) +
      "|" +
      String(fileCount) +
      "|" +
      String(state.tokenInput) +
      "|" +
      String(state.tokenOutput) +
      "|" +
      String(state.tokenLimit);
    if (hudStats.signature === hudSignature) return;
    hudStats.signature = hudSignature;

    hudStats.total.textContent = String(state.totalTurns);
    hudStats.hidden.textContent = String(state.hiddenCount);
    hudStats.folded.textContent = String(state.foldedCodeCount);
    hudStats.files.textContent = String(fileCount);
    hudStats.tokenInput.textContent = formatTokenCount(state.tokenInput);
    hudStats.tokenOutput.textContent = formatTokenCount(state.tokenOutput);

    const totalTokens = state.tokenInput + state.tokenOutput;
    const percentage = state.tokenLimit > 0
      ? String(Math.round(totalTokens / state.tokenLimit * 100)) + "%"
      : "—";
    const tokenLoad =
      String(totalTokens) +
      "/" +
      (state.tokenLimit > 0 ? String(state.tokenLimit) : "未设上限");
    const loadProgress =
      state.tokenLimit > 0
        ? Math.min(1, Math.max(0, totalTokens) / state.tokenLimit)
        : 0;
    const loadTone = resolveLoadTone(totalTokens, state.tokenLimit);
    const loadToneLabel =
      loadTone === "critical"
        ? "已达到提醒上限"
        : loadTone === "warning"
          ? "接近提醒上限"
          : "负载正常";

    hudStats.pillRoot.dataset["loadTone"] = loadTone;
    hudStats.pillRoot.title =
      "累计 token " +
      percentage +
      "（" +
      tokenLoad +
      "，" +
      loadToneLabel +
      "）；点击打开面板，拖动可移动，拖到屏幕边缘会收成侧边条";
    hudStats.pillRoot.setAttribute(
      "aria-label",
      "累计 token " +
        percentage +
        "，上限占比；累计 " +
        tokenLoad +
        "，" +
        loadToneLabel +
        "；消息 " +
        state.totalTurns +
        "，已脱水 " +
        state.hiddenCount +
        "，代码折叠 " +
        state.foldedCodeCount +
        "，虚拟文件 " +
        fileCount +
        "；点击打开面板，拖动可移动，拖到屏幕边缘会收成侧边条",
    );
    hudStats.pillCount.textContent = percentage;
    hudStats.pillRoot.title = percentage + " · " + hudStats.pillRoot.title;
    hudStats.pillRoot.dataset["readoutSize"] = percentage.length > 5 ? "long" : "normal";
    hudStats.usagePercent.textContent = percentage;
    hudStats.usageDetail.textContent = totalTokens.toLocaleString("en-US") +
      (state.tokenLimit > 0 ? " / " + state.tokenLimit.toLocaleString("en-US") + " tokens" : " tokens · 未设上限");
    hudStats.usageProgress.style.width = String(loadProgress * 100) + "%";
    hudStats.usagePercent.dataset["loadTone"] = loadTone;
    hudStats.pillLoadProgress.setAttribute(
      "stroke-dashoffset",
      String(LOAD_RING_CIRCUMFERENCE * (1 - loadProgress)),
    );

    hudStats.warning.hidden = loadTone === "normal";
    hudStats.warning.dataset["tone"] = loadTone;
    hudStats.warningText.textContent =
      loadTone === "critical"
        ? "累计 token 已达到提醒上限（" +
          tokenLoad +
          "）。可新建对话继续，或调整提醒上限。"
        : loadTone === "warning"
          ? "累计 token 已接近提醒上限（" +
            tokenLoad +
            "）。可新建对话继续，或调整提醒上限。"
          : "";
  }

  function getFocusableElements(): HTMLElement[] {
    if (!hudStats) return [];
    const selector =
      'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])';
    return Array.from(
      hudStats.panel.querySelectorAll<HTMLElement>(selector),
    ).filter((node) => {
      if (node.hasAttribute("hidden") || node.closest("[hidden]")) return false;
      const closedDetails = node.closest("details:not([open])");
      if (closedDetails && node.tagName !== "SUMMARY") return false;
      return true;
    });
  }

  function restoreFocus(): void {
    if (!hudStats) return;
    const candidate = focusBeforeOpen;
    focusBeforeOpen = null;
    const target =
      candidate &&
      candidate.isConnected &&
      !candidate.hasAttribute("disabled") &&
      candidate.getAttribute("aria-disabled") !== "true"
        ? candidate
        : hudStats.pillRoot;
    target.focus();
    const active = hudShadowRoot?.activeElement ?? document.activeElement;
    if (active !== target) hudStats.pillRoot.focus();
  }

  function rememberFocus(): void {
    if (!hudStats) return;
    const active = document.activeElement;
    focusBeforeOpen =
      active instanceof HTMLElement &&
      active !== document.body &&
      active !== document.documentElement
        ? active
        : hudStats.pillRoot;
  }

  function applyPanelState(open: boolean): void {
    if (!hudStats) return;
    hudStats.backdrop.classList.toggle("open", open);
    hudStats.backdrop.setAttribute("aria-hidden", String(!open));
    hudStats.panel.setAttribute("aria-hidden", String(!open));
    hudStats.pillRoot.setAttribute("aria-expanded", String(open));
    if (open) {
      hudStats.backdrop.removeAttribute("inert");
    } else {
      hudStats.backdrop.setAttribute("inert", "");
    }
  }

  function togglePanel(forceState?: boolean): void {
    ensureHUDMounted();
    if (!hudStats) return;
    const next =
      typeof forceState === "boolean" ? forceState : !state.hudOpen;
    if (next === state.hudOpen) {
      if (next) searchInput?.focus();
      return;
    }
    if (next) rememberFocus();
    state.hudOpen = next;
    applyPanelState(next);
    if (next) {
      reasoning.renderDiagnostics();
      searchInput?.focus();
    } else {
      restoreFocus();
    }
  }

  function handleShadowKeydown(event: Event): void {
    if (!(event instanceof KeyboardEvent)) return;
    if (event.key !== "Tab" || !state.hudOpen || !hudStats) return;
    const focusables = getFocusableElements();
    if (!focusables.length) {
      event.preventDefault();
      hudStats.panel.focus();
      return;
    }
    const active = hudShadowRoot?.activeElement ?? document.activeElement;
    const index = focusables.indexOf(active as HTMLElement);
    if (event.shiftKey) {
      if (index <= 0) {
        event.preventDefault();
        focusables[focusables.length - 1].focus();
      }
      return;
    }
    if (index === -1 || index === focusables.length - 1) {
      event.preventDefault();
      focusables[0].focus();
    }
  }

  function renderSearchResults(queryText: string): void {
    if (!searchResultsBox) return;
    searchResultsBox.textContent = "";
    if (!queryText) return;

    const pendingCount = flushTextIndex();
    const normalizedQuery = queryText.toLowerCase();
    const matches = state.indexedTurns
      .filter((record) => record.text.toLowerCase().includes(normalizedQuery))
      .slice(0, SEARCH_LIMIT);

    if (!matches.length) {
      if (pendingCount === 0) {
        searchResultsBox.appendChild(
          el("div", { className: "result-empty" }, ["没有匹配的消息"]),
        );
        return;
      }
    } else {
      for (const record of matches) {
        const previewText = record.text || "（无文本）";
        const resultText =
          previewText.length > SEARCH_PREVIEW_LIMIT
            ? previewText.slice(0, SEARCH_PREVIEW_LIMIT) + "…"
            : previewText;
        const resultButton = el(
          "button",
          {
            type: "button",
            className: "result-item",
          },
          ["#" + String(record.id + 1) + "  " + resultText],
        );
        resultButton.addEventListener("click", () => {
          const targetElement = record.element;
          if (!(targetElement instanceof Element)) return;
          markRestoredTurn(targetElement);
          targetElement.classList.remove("ai-turbo-dehydrated");
          if (targetElement instanceof HTMLElement) {
            targetElement.style.removeProperty("--turbo-cached-h");
          }
          togglePanel(false);
          targetElement.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
          codeBlocks.requestCodeScanForTurn(targetElement);
          if (targetElement instanceof HTMLElement) {
            targetElement.style.outline = "2px solid rgba(52, 211, 153, 0.85)";
            targetElement.style.outlineOffset = "4px";
            window.setTimeout(() => {
              targetElement.style.outline = "";
              targetElement.style.outlineOffset = "";
            }, 1800);
          }
        });
        searchResultsBox.appendChild(resultButton);
      }
    }

    if (pendingCount > 0) {
      searchResultsBox.appendChild(
        el(
          "div",
          { className: "result-pending", role: "status", "aria-live": "polite" },
          ["正在索引 " + String(pendingCount) + " 条消息…"],
        ),
      );
      if (searchRefreshTimer !== null) {
        window.clearTimeout(searchRefreshTimer);
      }
      searchRefreshTimer = window.setTimeout(() => {
        searchRefreshTimer = null;
        const currentQuery = searchInput?.value.trim() ?? "";
        if (currentQuery === queryText) renderSearchResults(currentQuery);
      }, 200);
    }
  }

  function initPillDrag(pill: HTMLElement): () => void {
    const pillWidth = pill.offsetWidth || 48;
    const pillHeight = pill.offsetHeight || 48;
    let posX = Math.max(8, window.innerWidth - pillWidth - 8);
    let posY = Math.max(8, window.innerHeight - pillHeight - 8);
    let hadSaved = false;

    try {
      const raw = positionStore.read(STORAGE_KEY_POS);
      const saved: unknown = JSON.parse(
        raw === null || raw === "" ? "null" : raw,
      );
      if (isPillPosition(saved)) {
        posX = saved.x;
        posY = saved.y;
        hadSaved = true;
      }
    } catch (error: unknown) {
      reportRecoverableError("restore pill position", error);
    }

    const limits = (): { maxX: number; maxY: number } => ({
      maxX: Math.max(8, window.innerWidth - (pill.offsetWidth || 48) - 8),
      maxY: Math.max(8, window.innerHeight - (pill.offsetHeight || 48) - 8),
    });

    const clamp = (): void => {
      const { maxX, maxY } = limits();
      posX = Math.min(maxX, Math.max(8, posX));
      posY = Math.min(maxY, Math.max(8, posY));
    };

    const apply = (): void => {
      pill.style.left = String(posX) + "px";
      pill.style.top = String(posY) + "px";
    };

    /** Pin the collapsed tab flush against one edge at the current height. */
    const applyDock = (side: HudDockSide): void => {
      const width = pill.offsetWidth || DOCK_TAB_WIDTH;
      const height = pill.offsetHeight || DOCK_TAB_HEIGHT;
      const maxY = Math.max(8, window.innerHeight - height - 8);
      posY = Math.min(maxY, Math.max(8, posY));
      pill.style.left =
        side === "left"
          ? "0px"
          : String(Math.max(0, window.innerWidth - width)) + "px";
      pill.style.top = String(posY) + "px";
    };

    /** A release inside the snap band folds the HUD into that edge. */
    const resolveDockSide = (): HudDockSide | null => {
      const width = pill.offsetWidth || 48;
      const rightGap = window.innerWidth - (posX + width);
      if (posX <= DOCK_EDGE_SNAP) return "left";
      if (rightGap <= DOCK_EDGE_SNAP) return "right";
      return null;
    };

    const persist = (): void => {
      positionStore.writeJson(STORAGE_KEY_POS, { x: posX, y: posY });
    };

    const beforeX = posX;
    const beforeY = posY;
    clamp();
    apply();
    if (hadSaved && (beforeX !== posX || beforeY !== posY)) persist();

    let pointerDown = false;
    let dragStarted = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;

    /*
     * The dock button and the drag release share one controller: docking
     * rewrites the inline position to the edge, undocking nudges the pill back
     * inside the snap band so the next release does not immediately redock.
     */
    dockController = (side, wasDocked = false): void => {
      if (side) {
        applyDock(side);
        return;
      }
      if (wasDocked) {
        const width = pill.offsetWidth || 48;
        if (posX <= DOCK_EDGE_SNAP) posX = 24;
        else if (posX + width >= window.innerWidth - DOCK_EDGE_SNAP) {
          posX = window.innerWidth - width - 24;
        }
      }
      clamp();
      apply();
    };

    const removeMoveListeners = (): void => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    };

    const finishDrag = (): void => {
      pointerDown = false;
      dragStarted = false;
      pill.classList.remove("dragging");
      removeMoveListeners();
    };

    function onPointerMove(event: PointerEvent): void {
      if (!pointerDown) return;
      const deltaX = event.clientX - startX;
      const deltaY = event.clientY - startY;
      if (!dragStarted && Math.sqrt(deltaX * deltaX + deltaY * deltaY) <= 4) {
        return;
      }
      if (!dragStarted) {
        dragStarted = true;
        suppressPillClick = true;
        pill.classList.add("dragging");
      }
      event.preventDefault();
      const { maxX, maxY } = limits();
      posX = Math.min(maxX, Math.max(8, originX + deltaX));
      posY = Math.min(maxY, Math.max(8, originY + deltaY));
      apply();
    }

    function onPointerUp(event: PointerEvent): void {
      if (!pointerDown) return;
      const dragged = dragStarted;
      finishDrag();
      if (dragged) {
        suppressPillClick = true;
        const nextDock = resolveDockSide();
        if (nextDock) {
          setDockSide(nextDock);
          persist();
        } else {
          if (dockSide) setDockSide(null);
          clamp();
          apply();
          persist();
        }
      }
      event.preventDefault();
    }

    function onPointerCancel(): void {
      if (!pointerDown) return;
      const dragged = dragStarted;
      finishDrag();
      if (dragged) {
        suppressPillClick = true;
        if (dockSide) applyDock(dockSide);
        else apply();
        persist();
      }
    }

    const onPointerDown = (event: PointerEvent): void => {
      if (event.button !== 0) return;
      suppressPillClick = false;
      pointerDown = true;
      dragStarted = false;
      startX = event.clientX;
      startY = event.clientY;
      if (dockSide) {
        const rect = pill.getBoundingClientRect();
        posX = rect.left;
        posY = rect.top;
      }
      originX = posX;
      originY = posY;
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
    };

    const onViewportResize = (): void => {
      if (dockSide) {
        applyDock(dockSide);
        return;
      }
      const beforeX = posX;
      const beforeY = posY;
      clamp();
      apply();
      if (beforeX !== posX || beforeY !== posY) persist();
    };

    pill.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onViewportResize, { passive: true });
    window.visualViewport?.addEventListener("resize", onViewportResize);

    dockSide = readDockSide();
    syncDockChrome();
    dockController(dockSide);

    return () => {
      removeMoveListeners();
      pill.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onViewportResize);
      window.visualViewport?.removeEventListener("resize", onViewportResize);
      pill.classList.remove("dragging");
      dockController = null;
      pointerDown = false;
      dragStarted = false;
    };
  }

  function buildHUD(): void {
    reasoning.attachStatusNode(reasoningStatusNode);
    reasoning.attachDiagnosticsNode(reasoningDiagnosticsNode);
    toolMemory.attachStatusNode(toolStatusNode);
    if (isEngineDormant()) return;
    if (hudRootElement?.isConnected && hudStats) {
      updateHudDashboard();
      return;
    }

    const mountTarget = document.body || document.documentElement;
    if (!mountTarget) return;

    document.getElementById(HUD_ID)?.remove();
    cleanupPillDrag?.();
    cleanupPillDrag = null;
    unbindThemeWatchers();
    hudStats = null;

    hudRootElement = el("div", {
      id: HUD_ID,
      style:
        "all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important;",
    });
    hudShadowRoot = hudRootElement.attachShadow({ mode: "open" });

    const styles = document.createElement("style");
    styles.textContent = HUD_STYLES;
    hudShadowRoot.appendChild(styles);

    const pillCountValue = el("strong", { className: "turbo-count" }, ["0"]);
    const svgNamespace = "http://www.w3.org/2000/svg";
    const pillLoadRing = document.createElementNS(svgNamespace, "svg");
    pillLoadRing.setAttribute("class", "pill-load-ring");
    pillLoadRing.setAttribute("viewBox", "0 0 40 40");
    pillLoadRing.setAttribute("aria-hidden", "true");

    const pillLoadTrack = document.createElementNS(svgNamespace, "circle");
    pillLoadTrack.setAttribute("class", "pill-load-track");
    pillLoadTrack.setAttribute("cx", "20");
    pillLoadTrack.setAttribute("cy", "20");
    pillLoadTrack.setAttribute("r", String(LOAD_RING_RADIUS));

    const pillLoadProgress = document.createElementNS(svgNamespace, "circle");
    pillLoadProgress.setAttribute("class", "pill-load-progress");
    pillLoadProgress.setAttribute("cx", "20");
    pillLoadProgress.setAttribute("cy", "20");
    pillLoadProgress.setAttribute("r", String(LOAD_RING_RADIUS));
    pillLoadProgress.setAttribute(
      "stroke-dasharray",
      String(LOAD_RING_CIRCUMFERENCE),
    );
    pillLoadProgress.setAttribute(
      "stroke-dashoffset",
      String(LOAD_RING_CIRCUMFERENCE),
    );
    pillLoadProgress.setAttribute("transform", "rotate(-90 20 20)");
    pillLoadRing.append(pillLoadTrack, pillLoadProgress);

    const pill = el(
      "button",
      {
        className: "docked-pill",
        id: "pill-trigger",
        type: "button",
        "data-load-tone": "normal",
        title: "累计 token；点击打开面板，拖动可移动",
        "aria-label":
          "累计 token；点击打开面板，拖动可移动",
        "aria-haspopup": "dialog",
        "aria-controls": "panel",
        "aria-expanded": "false",
      },
      [
        el("span", { className: "turbo-gauge", "aria-hidden": "true" }, [
          pillLoadRing,
          el("span", { className: "turbo-readout" }, [pillCountValue]),
        ]),
        el("span", { className: "dock-mark", "aria-hidden": "true" }, [
          createUiIcon("bolt", 14),
        ]),
      ],
    );

    pill.addEventListener("click", (event) => {
      if (suppressPillClick) {
        suppressPillClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      togglePanel(true);
    });

    const totalVal = el("strong", { className: "status-value" }, ["0"]);
    const hiddenVal = el("strong", { className: "status-value" }, ["0"]);
    const foldedVal = el("strong", { className: "status-value" }, ["0"]);
    const filesVal = el("strong", { className: "status-value" }, ["0"]);
    const tokenInputVal = el("strong", { className: "status-value" }, ["0"]);
    const tokenOutputVal = el("strong", { className: "status-value" }, ["0"]);

    /*
     * The token readout already owns the total, and dehydration and code
     * folding only act inside that total, so the cards carry the breakdown
     * instead: where the tokens came from and how many messages are live.
     */
    const totalStatusItem = el("div", { className: "status-item" }, [
      el("span", { className: "status-label" }, ["消息总数"]),
      totalVal,
    ]);
    const statusStrip = el("div", { className: "status-strip" }, [
      el("div", { className: "status-item" }, [
        el("span", { className: "status-label" }, ["输入 token"]),
        tokenInputVal,
      ]),
      el("div", { className: "status-item" }, [
        el("span", { className: "status-label" }, ["输出 token"]),
        tokenOutputVal,
      ]),
      totalStatusItem,
      el("div", { className: "status-item" }, [
        el("span", { className: "status-label" }, ["已脱水"]),
        hiddenVal,
      ]),
      el("div", { className: "status-item" }, [
        el("span", { className: "status-label" }, ["代码折叠"]),
        foldedVal,
      ]),
      el("div", { className: "status-item" }, [
        el("span", { className: "status-label" }, ["虚拟文件"]),
        filesVal,
      ]),
    ]);

    const warningText = el("p", { className: "load-warning-text" });
    const warningSearch = el(
      "button",
      { type: "button" },
      ["检索会话"],
    );
    const warningLimit = el(
      "button",
      { type: "button" },
      ["调整提醒上限"],
    );
    const warning = el(
      "div",
      {
        className: "load-warning",
        role: "status",
        "aria-live": "polite",
        hidden: "",
      },
      [
        warningText,
        el("div", { className: "load-warning-actions" }, [
          warningSearch,
          warningLimit,
        ]),
      ],
    );
    warningSearch.addEventListener("click", () => searchInput?.focus());
    warningLimit.addEventListener("click", () => {
      tokenLimitInput?.focus();
      tokenLimitInput?.select();
    });

    searchInput = el("input", {
      className: "search-input",
      id: "hud-search",
      type: "text",
      placeholder: "检索当前会话内容...",
      autocomplete: "off",
      "aria-label": "检索当前会话内容",
    });
    searchInput.addEventListener("input", () => {
      if (searchDebounceTimer !== null) {
        window.clearTimeout(searchDebounceTimer);
      }
      const inputElement = searchInput;
      searchDebounceTimer = window.setTimeout(() => {
        renderSearchResults(inputElement?.value.trim() ?? "");
      }, 120);
    });
    searchResultsBox = el("div", { className: "results" });
    const forkText = el("span", {}, ["复制原始上下文（回退）"]);
    const btnFork = el(
      "button",
      { className: "action-btn", type: "button" },
      [forkText],
    );
    btnFork.addEventListener("click", () => {
      handoff.exportCleanContext((count) => {
        btnFork.classList.add("copied");
        forkText.textContent = "已复制 " + String(count) + " 条完整消息";
        window.setTimeout(() => {
          btnFork.classList.remove("copied");
          forkText.textContent = "复制原始上下文（回退）";
        }, 2200);
      });
    });

    const btnOneClickHandoff = el(
      "button",
      { className: "action-btn", type: "button" },
      ["一键交接（生成并恢复）"],
    );
    btnOneClickHandoff.addEventListener("click", () =>
      handoff.startOneClickHandoff(),
    );
    const handoffStatusNode = el(
      "div",
      { className: "handoff-status", role: "status", "aria-live": "polite" },
      ["交接状态：未开始"],
    );
    handoff.attachStatusNode(handoffStatusNode);
    const toolsSection = el("div", { className: "section" }, [
      el("div", { className: "section-head" }, [
        el("span", { className: "section-title" }, ["会话工具"]),
        el("span", { className: "section-note" }, ["检索与交接"]),
      ]),
      el("div", { className: "section-group" }, [
        el("div", { className: "group-head" }, [
          el("span", { className: "group-title" }, ["历史检索"]),
          el("span", { className: "section-note" }, ["定位当前会话中的消息"]),
        ]),
        el("div", { className: "search-wrap" }, [searchInput]),
        searchResultsBox,
      ]),
      el("div", { className: "section-group" }, [
        el("div", { className: "group-head" }, [
          el("span", { className: "group-title" }, ["上下文交接"]),
          el("span", { className: "section-note" }, ["迁移到新对话继续"]),
        ]),
        btnOneClickHandoff,
        handoffStatusNode,
        btnFork,
      ]),
    ]);

    chkPrune = el("input", { id: "hud-prune", type: "checkbox" });
    chkCollapse = el("input", { id: "hud-collapse", type: "checkbox" });
    chkVirtualFile = el("input", {
      id: "hud-virtual-file",
      type: "checkbox",
    });
    chkSidebarPeek = el("input", {
      id: "hud-sidebar-peek",
      type: "checkbox",
    });
    chkNewChatLock = el("input", {
      id: "hud-new-chat-lock",
      type: "checkbox",
    });
    chkReasoning = el("input", { id: "hud-reasoning", type: "checkbox" });

    const switchRow = (
      id: string,
      labelText: string,
      input: HTMLInputElement,
    ): HTMLElement =>
      el("div", { className: "control-row" }, [
        el("label", { for: id, className: "control-label" }, [labelText]),
        el("label", { className: "switch" }, [
          input,
          el("span", { className: "slider" }),
        ]),
      ]);

    chkPrune.checked = state.pruneEnabled;
    chkCollapse.checked = state.collapseCode;
    chkVirtualFile.checked = state.virtualFileEnabled;
    chkSidebarPeek.checked = state.sidebarPeekEnabled;
    chkNewChatLock.checked = state.newChatShortcutLock;
    chkReasoning.checked = state.rememberReasoning;

    chkPrune.addEventListener("change", () => {
      state.pruneEnabled = chkPrune?.checked ?? true;
      saveConfig();
      requestFullTurnSync();
      requestUpdate();
      announce(
        "安全视口脱水" +
          (state.pruneEnabled ? "已开启" : "已关闭") +
          "，设置已保存",
      );
    });
    chkCollapse.addEventListener("change", () => {
      state.collapseCode = chkCollapse?.checked ?? true;
      saveConfig();
      codeBlocks.requestCodeScan();
      requestUpdate();
      announce(
        "长代码自动折叠" +
          (state.collapseCode ? "已开启" : "已关闭") +
          "，设置已保存",
      );
    });
    chkVirtualFile.addEventListener("change", () => {
      state.virtualFileEnabled = chkVirtualFile?.checked ?? true;
      saveConfig();
      if (!state.virtualFileEnabled) clearFiles();
      updateHudDashboard();
      announce(
        "长文本伪文件胶囊" +
          (state.virtualFileEnabled ? "已开启" : "已关闭") +
          "，设置已保存",
      );
    });
    chkSidebarPeek.addEventListener("change", () => {
      state.sidebarPeekEnabled = chkSidebarPeek?.checked ?? true;
      saveConfig();
      deps.syncSidebarPeek();
      announce(
        "悬停展开侧栏" +
          (state.sidebarPeekEnabled ? "已开启" : "已关闭") +
          "，设置已保存",
      );
    });
    chkNewChatLock.addEventListener("change", () => {
      state.newChatShortcutLock = chkNewChatLock?.checked ?? true;
      saveConfig();
      if (!state.newChatShortcutLock) newChatLock.deactivate();
      announce(
        "自动接管 Ctrl+Shift+O" +
          (state.newChatShortcutLock ? "已开启" : "已关闭") +
          "，设置已保存",
      );
    });
    chkReasoning.addEventListener("change", () => {
      state.rememberReasoning = chkReasoning?.checked ?? true;
      saveConfig();
      reasoning.scheduleReasoningRestore();
      reasoning.renderReasoningStatus();
      announce(
        "记住推理强度" +
          (state.rememberReasoning ? "已开启" : "已关闭") +
          "，设置已保存",
      );
    });

    const commonRows: HTMLElement[] = [
      switchRow("hud-prune", "安全视口脱水", chkPrune),
      switchRow("hud-collapse", "长代码自动折叠", chkCollapse),
      switchRow("hud-virtual-file", "长文本伪文件胶囊", chkVirtualFile),
      switchRow("hud-sidebar-peek", "悬停展开侧栏", chkSidebarPeek),
      switchRow("hud-reasoning", "记住推理强度", chkReasoning),
      reasoningStatusNode,
    ];

    if (currentPlatform.supportsToolMemory === true) {
      const toolInput = el("input", { id: "hud-tools", type: "checkbox" });
      toolInput.checked = state.rememberTools;
      toolInput.addEventListener("change", () => {
        state.rememberTools = toolInput.checked;
        saveConfig();
        toolMemory.scheduleRestore();
        toolMemory.renderStatus();
        announce(
          "记住工具选择" +
            (state.rememberTools ? "已开启" : "已关闭") +
            "，设置已保存",
        );
      });
      chkTools = toolInput;
      commonRows.push(
        switchRow("hud-tools", "记住工具选择", toolInput),
        toolStatusNode,
      );
    }

    const commonSection = el("div", { className: "section" }, [
      el("div", { className: "section-head" }, [
        el("span", { className: "section-title" }, ["功能开关"]),
        el("span", { className: "section-note" }, ["即时生效 · 自动保存"]),
      ]),
      el("p", { className: "settings-hint" }, [
        "修改会立即生效并自动保存。",
      ]),
      ...commonRows,
    ]);

    const newChatLockButton = el(
      "button",
      { className: "action-btn", type: "button", "aria-pressed": "false" },
      ["全屏接管 Ctrl+Shift+O"],
    );
    const newChatLockStatus = el(
      "div",
      { className: "handoff-status", role: "status", "aria-live": "polite" },
      [],
    );
    newChatLockButton.addEventListener("click", () => {
      void newChatLock.toggle();
    });
    const newChatLockSection = el("div", { className: "section" }, [
      el("div", { className: "section-title" }, ["新对话快捷键"]),
      switchRow("hud-new-chat-lock", "自动接管 Ctrl+Shift+O", chkNewChatLock),
      newChatLockButton,
      newChatLockStatus,
    ]);

    keepValue = el("span", { id: "keep-val" }, [String(state.keepTurns)]);
    const stepDec = el(
      "button",
      {
        type: "button",
        "aria-label": "减少活跃保留轮次",
      },
      [createUiIcon("minus", 12)],
    );
    const stepInc = el(
      "button",
      {
        type: "button",
        "aria-label": "增加活跃保留轮次",
      },
      [createUiIcon("plus", 12)],
    );
    stepDec.addEventListener("click", () => {
      if (state.keepTurns <= 2) return;
      state.keepTurns--;
      if (keepValue) keepValue.textContent = String(state.keepTurns);
      saveConfig();
      requestFullTurnSync();
      requestUpdate();
      announce("活跃保留轮次：" + String(state.keepTurns) + "，设置已保存");
    });
    stepInc.addEventListener("click", () => {
      if (state.keepTurns >= 50) return;
      state.keepTurns++;
      if (keepValue) keepValue.textContent = String(state.keepTurns);
      saveConfig();
      requestFullTurnSync();
      requestUpdate();
      announce("活跃保留轮次：" + String(state.keepTurns) + "，设置已保存");
    });

    const numberControl = (input: HTMLInputElement): HTMLElement => {
      const label = input.getAttribute("aria-label") ?? "数值";
      const stepButton = (direction: "minus" | "plus"): HTMLButtonElement => {
        const button = el("button", {
          className: "number-step",
          type: "button",
          "aria-label": (direction === "minus" ? "减少" : "增加") + label,
          "aria-controls": input.id,
        }, [createUiIcon(direction, 14)]);
        button.addEventListener("click", () => {
          const previous = input.value;
          if (direction === "minus") input.stepDown();
          else input.stepUp();
          if (input.value !== previous) {
            input.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });
        return button;
      };
      return el("div", {
        className:
          "number-control" +
          (input.classList.contains("token-limit-input")
            ? " token-limit-control"
            : ""),
        role: "group",
        "aria-label": label,
      }, [stepButton("minus"), input, stepButton("plus")]);
    };

    const tokenLimitField = el("input", {
      className: "limit-input token-limit-input",
      id: "token-limit",
      type: "number",
      min: String(TOKEN_LIMIT_MIN),
      max: String(TOKEN_LIMIT_MAX),
      step: "1",
      value: String(state.tokenLimit),
      title: "累计输入与输出 token 的提醒上限，0 关闭提醒，最大 2000000",
      "aria-label": "token 提醒上限",
    });
    tokenLimitField.value = String(state.tokenLimit);
    tokenLimitField.addEventListener("change", () => {
      const value = tokenLimitField.value.trim();
      if (value === "") {
        tokenLimitField.value = String(state.tokenLimit);
        return;
      }
      state.tokenLimit = normalizeTokenLimit(value);
      tokenLimitField.value = String(state.tokenLimit);
      saveConfig();
      updateHudDashboard();
      announce(
        "token 提醒上限：" +
          (state.tokenLimit > 0 ? String(state.tokenLimit) : "已关闭") +
          "，设置已保存",
      );
    });
    tokenLimitInput = tokenLimitField;

    const sidebarPeekDelayField = el("input", {
      className: "limit-input",
      id: "sidebar-peek-delay",
      type: "number",
      min: String(SIDEBAR_PEEK_DELAY_MIN),
      max: String(SIDEBAR_PEEK_DELAY_MAX),
      step: "1",
      value: String(state.sidebarPeekDelayMs),
      title:
        "悬停展开侧栏延迟，范围 " +
        String(SIDEBAR_PEEK_DELAY_MIN) +
        " 至 " +
        String(SIDEBAR_PEEK_DELAY_MAX) +
        " 毫秒",
      "aria-label": "悬停展开侧栏延迟",
    });
    sidebarPeekDelayField.value = String(state.sidebarPeekDelayMs);
    sidebarPeekDelayField.addEventListener("change", () => {
      const rawValue = sidebarPeekDelayField.value.trim();
      if (rawValue === "") {
        sidebarPeekDelayField.value = String(state.sidebarPeekDelayMs);
        return;
      }
      state.sidebarPeekDelayMs = normalizeSidebarPeekDelay(rawValue);
      sidebarPeekDelayField.value = String(state.sidebarPeekDelayMs);
      saveConfig();
      deps.syncSidebarPeek();
      announce(
        "悬停展开侧栏延迟：" +
          String(state.sidebarPeekDelayMs) +
          " 毫秒，设置已保存",
      );
    });
    sidebarPeekDelayInput = sidebarPeekDelayField;

    const sidebarPeekHideDelayField = el("input", {
      className: "limit-input",
      id: "sidebar-peek-hide-delay",
      type: "number",
      min: String(SIDEBAR_PEEK_DELAY_MIN),
      max: String(SIDEBAR_PEEK_DELAY_MAX),
      step: "1",
      value: String(state.sidebarPeekHideDelayMs),
      title:
        "鼠标移出侧栏后延迟关闭，范围 " +
        String(SIDEBAR_PEEK_DELAY_MIN) +
        " 至 " +
        String(SIDEBAR_PEEK_DELAY_MAX) +
        " 毫秒",
      "aria-label": "鼠标移出侧栏后关闭延迟",
    });
    sidebarPeekHideDelayField.value = String(state.sidebarPeekHideDelayMs);
    sidebarPeekHideDelayField.addEventListener("change", () => {
      const rawValue = sidebarPeekHideDelayField.value.trim();
      if (rawValue === "") {
        sidebarPeekHideDelayField.value = String(state.sidebarPeekHideDelayMs);
        return;
      }
      state.sidebarPeekHideDelayMs = normalizeSidebarPeekHideDelay(rawValue);
      sidebarPeekHideDelayField.value = String(state.sidebarPeekHideDelayMs);
      saveConfig();
      announce(
        "移出侧栏后关闭延迟：" +
          String(state.sidebarPeekHideDelayMs) +
          " 毫秒，设置已保存",
      );
    });
    sidebarPeekHideDelayInput = sidebarPeekHideDelayField;

    themeSelect = el("select", {
      className: "theme-select",
      id: "hud-theme",
      "aria-label": "界面主题",
    });
    for (const option of [
      ["auto", "自动"],
      ["light", "浅色"],
      ["dark", "深色"],
    ] as const) {
      themeSelect.appendChild(
        el("option", { value: option[0] }, [option[1]]),
      );
    }
    themeSelect.value = state.hudTheme;
    themeSelect.addEventListener("change", () => {
      state.hudTheme = parseHudTheme(themeSelect?.value);
      if (themeSelect) themeSelect.value = state.hudTheme;
      saveConfig();
      syncTheme();
      const label =
        state.hudTheme === "auto"
          ? "自动"
          : state.hudTheme === "light"
            ? "浅色"
            : "深色";
      announce("界面主题：" + label + "，设置已保存");
    });

    const resetButton = el(
      "button",
      { className: "action-btn reset-btn", type: "button" },
      ["恢复默认设置"],
    );
    resetButton.addEventListener("click", resetAllSettings);

    const usagePercent = el("strong", { className: "usage-percent" }, ["0%"]);
    const usageDetail = el("span", { className: "usage-detail" });
    const usageProgress = el("span", { className: "usage-progress" });
    const usageSection = el("div", { className: "usage-section" }, [
      el("div", { className: "usage-heading" }, [
        el("span", { className: "section-title" }, ["TOKEN 用量"]),
        el("span", { className: "usage-caption" }, ["累计输入 + 输出"]),
      ]),
      el("div", { className: "usage-readout" }, [usagePercent, usageDetail]),
      el("div", { className: "usage-track", "aria-hidden": "true" }, [usageProgress]),
      el("div", { className: "control-row" }, [
        el("label", { for: "token-limit" }, ["token 提醒上限（0 关闭）"]),
        el("div", { className: "limit-control" }, [
          numberControl(tokenLimitField),
          el("span", { className: "limit-unit" }, ["tokens"]),
        ]),
      ]),
    ]);
    const advancedBody = el("div", { className: "advanced-body" }, [
      el("div", { className: "section-group" }, [
        el("div", { className: "group-head" }, [
          el("span", { className: "group-title" }, ["性能与会话"]),
        ]),
        el("div", { className: "control-row" }, [
          el("span", { className: "control-label" }, ["活跃保留轮次"]),
          el("div", { className: "stepper" }, [stepDec, keepValue, stepInc]),
        ]),
      ]),
      el("div", { className: "section-group" }, [
        el("div", { className: "group-head" }, [
          el("span", { className: "group-title" }, ["侧栏悬停响应"]),
        ]),
        el("div", { className: "control-row" }, [
          el("label", { for: "sidebar-peek-delay" }, ["侧栏探出延迟"]),
          el("div", { className: "limit-control" }, [
            numberControl(sidebarPeekDelayField),
            el("span", { className: "limit-unit" }, ["毫秒"]),
          ]),
        ]),
        el("div", { className: "control-row" }, [
          el("label", { for: "sidebar-peek-hide-delay" }, [
            "移出后关闭延迟",
          ]),
          el("div", { className: "limit-control" }, [
            numberControl(sidebarPeekHideDelayField),
            el("span", { className: "limit-unit" }, ["毫秒"]),
          ]),
        ]),
      ]),
      el("div", { className: "section-group" }, [
        el("div", { className: "group-head" }, [
          el("span", { className: "group-title" }, ["外观"]),
        ]),
        el("div", { className: "control-row" }, [
          el("label", { for: "hud-theme" }, ["界面主题"]),
          themeSelect,
        ]),
      ]),
      resetButton,
    ]);
    const diagnosticsSection = el("div", { className: "diagnostics" }, [
      el("div", { className: "section-title" }, ["推理记忆诊断"]),
      el("p", { className: "settings-hint" }, [
        "只读快照：显示当前识别到的控件与最近的还原结果。",
      ]),
      reasoningDiagnosticsNode,
    ]);
    advancedBody.append(diagnosticsSection);
    advancedSettings = el(
      "details",
      { className: "section advanced", id: "advanced-settings" },
      [
        el("summary", {}, ["高级设置"]),
        advancedBody,
      ],
    );

    const btnClose = el(
      "button",
      {
        className: "close-btn",
        type: "button",
        "aria-label": "关闭面板",
      },
      [createUiIcon("close", 14)],
    );
    btnClose.addEventListener("click", () => togglePanel(false));

    const btnDock = el(
      "button",
      {
        className: "dock-btn",
        type: "button",
        title: "贴到屏幕边缘，收成侧边信息条",
        "aria-label": "把信息面板贴到屏幕边缘",
        "aria-pressed": "false",
      },
      ["贴边"],
    );
    btnDock.addEventListener("click", () => {
      if (dockSide) {
        setDockSide(null);
        announce("已取消贴边，恢复悬浮仪表");
        return;
      }
      const pillCenter = pill.offsetLeft + pill.offsetWidth / 2;
      const side: HudDockSide =
        pillCenter < window.innerWidth / 2 ? "left" : "right";
      setDockSide(side);
      announce(side === "left" ? "已贴到左侧边缘" : "已贴到右侧边缘");
    });

    const panelHeader = el("div", { className: "header" }, [
      el("div", {}, [
        el("div", { className: "brand-title", id: "hud-title" }, [
          "AI Turbo Engine",
        ]),
        el("div", { className: "brand-subtitle" }, [
          currentPlatform.name + " · v" + VERSION,
        ]),
      ]),
      el("div", { className: "header-actions" }, [btnDock, btnClose]),
    ]);

    const footerHint = el("div", { className: "footer-hint" }, [
      el("kbd", {}, ["Alt"]),
      " + ",
      el("kbd", {}, ["T"]),
      " 呼出 / 收起 · ",
      el("kbd", {}, ["Esc"]),
      " 退出",
    ]);

    const liveRegion = el("div", {
      className: "sr-live",
      role: "status",
      "aria-live": "polite",
      "aria-atomic": "true",
    });

    const panel = el(
      "div",
      {
        className: "hud-panel",
        id: "panel",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "hud-title",
        "aria-hidden": "true",
        tabindex: "-1",
      },
      [
        panelHeader,
        usageSection,
        statusStrip,
        warning,
        toolsSection,
        commonSection,
        newChatLockSection,
        advancedSettings,
        footerHint,
        liveRegion,
      ],
    );

    const backdrop = el(
      "div",
      {
        className: "modal-backdrop",
        id: "backdrop",
        "aria-hidden": "true",
        inert: "",
      },
      [panel],
    );
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) togglePanel(false);
    });

    hudShadowRoot.append(pill, backdrop);
    mountTarget.appendChild(hudRootElement);
    hudShadowRoot.addEventListener("keydown", handleShadowKeydown);

    hudStats = {
      total: totalVal,
      hidden: hiddenVal,
      folded: foldedVal,
      files: filesVal,
      tokenInput: tokenInputVal,
      tokenOutput: tokenOutputVal,
      totalStatusItem,
      warning,
      warningText,
      panel,
      backdrop,
      pillRoot: pill,
      dockButton: btnDock,
      newChatLockButton,
      newChatLockStatus,
      pillCount: pillCountValue,
      usagePercent,
      usageDetail,
      usageProgress,
      pillLoadProgress,
      liveRegion,
      signature: "",
    };
    syncControls();
    unsubscribeNewChatLock?.();
    unsubscribeNewChatLock = newChatLock.subscribe(renderNewChatLockStatus);
    bindThemeWatchers();
    applyPanelState(state.hudOpen);
    updateHudDashboard();
    cleanupPillDrag = initPillDrag(pill);
    if (state.hudOpen) searchInput.focus();
  }

  function ensureHUDMounted(): void {
    if (isEngineDormant()) return;
    injectStyles();
    if (!hudRootElement?.isConnected) {
      buildHUD();
    } else if (document.body && hudRootElement.parentElement !== document.body) {
      document.body.appendChild(hudRootElement);
    }
  }

  function teardown(): void {
    unsubscribeNewChatLock?.();
    unsubscribeNewChatLock = null;
    if (searchDebounceTimer !== null) {
      window.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
    }
    if (announceTimer !== null) {
      window.clearTimeout(announceTimer);
      announceTimer = null;
    }
    if (searchRefreshTimer !== null) {
      window.clearTimeout(searchRefreshTimer);
      searchRefreshTimer = null;
    }
    cleanupPillDrag?.();
    cleanupPillDrag = null;
    unbindThemeWatchers();
    document.getElementById(HUD_ID)?.remove();
    hudRootElement = null;
    hudShadowRoot = null;
    hudStats = null;
    searchInput = null;
    searchResultsBox = null;
    keepValue = null;
    tokenLimitInput = null;
    sidebarPeekDelayInput = null;
    sidebarPeekHideDelayInput = null;
    themeSelect = null;
    advancedSettings = null;
    chkPrune = null;
    chkCollapse = null;
    chkVirtualFile = null;
    chkSidebarPeek = null;
    chkNewChatLock = null;
    chkReasoning = null;
    chkTools = null;
    focusBeforeOpen = null;
    suppressPillClick = false;
    state.hudOpen = false;
  }

  return {
    buildHUD,
    ensureHUDMounted,
    togglePanel,
    updateHudDashboard,
    teardown,
  };
}
