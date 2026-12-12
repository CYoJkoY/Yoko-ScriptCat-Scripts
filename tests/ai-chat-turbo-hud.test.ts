// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HUD_ID,
  PLATFORMS,
  SIDEBAR_PEEK_HIDE_DELAY_MS,
  STORAGE_KEY_CONFIG,
  STORAGE_KEY_DOCK,
  STORAGE_KEY_POS,
} from "../scripts/ai-chat-turbo-engine/src/config";
import {
  createEngineState,
  loadSavedConfig,
  normalizeSidebarPeekDelay,
  normalizeSidebarPeekHideDelay,
  resetPersistedConfig,
  saveCurrentConfig,
  type EngineState,
} from "../scripts/ai-chat-turbo-engine/src/state";
import {
  createHudUtils,
  type HudDeps,
  type HudUtils,
} from "../scripts/ai-chat-turbo-engine/src/ui/hud";
import type { ElementFactory } from "../scripts/ai-chat-turbo-engine/src/ui/code-blocks";
import type { PlatformDefinition } from "../scripts/ai-chat-turbo-engine/src/config";
import type { NewChatLockSnapshot } from "../scripts/ai-chat-turbo-engine/src/core/new-chat-lock";
import { HUD_STYLES } from "../scripts/ai-chat-turbo-engine/src/ui/hud-styles";

function createTestElement<Tag extends keyof HTMLElementTagNameMap = "div">(
  tag: Tag,
  attrs: Readonly<Record<string, string | EventListener>> = {},
  children: readonly (string | Node)[] = [],
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === "function") {
      node.addEventListener(key.replace(/^on/, ""), value);
      continue;
    }
    if (key === "className") {
      node.className = value;
      continue;
    }
    if (key === "style") {
      node.style.cssText = value;
      continue;
    }
    node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}

const el: ElementFactory = createTestElement;

function installMemoryStorage(): void {
  const values = new Map<string, string>();
  const storage: Storage = {
    get length(): number {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
  Object.defineProperty(window, "localStorage", {
    value: storage,
    configurable: true,
  });
}

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", {
    value: width,
    configurable: true,
  });
  Object.defineProperty(window, "innerHeight", {
    value: height,
    configurable: true,
  });
}

interface HudFixture {
  state: EngineState;
  hud: HudUtils;
  shadow: ShadowRoot;
  panel: HTMLElement;
  pill: HTMLElement;
  markRestoredTurn: ReturnType<typeof vi.fn>;
  saveConfig: ReturnType<typeof vi.fn>;
  flushTextIndex: ReturnType<typeof vi.fn>;
  requestCodeScanForTurn: ReturnType<typeof vi.fn>;
  newChatLockToggle: ReturnType<typeof vi.fn>;
  newChatLockDeactivate: ReturnType<typeof vi.fn>;
  renderDiagnostics: ReturnType<typeof vi.fn>;
  syncSidebarPeek: ReturnType<typeof vi.fn>;
  emitNewChatLock: (snapshot: NewChatLockSnapshot) => void;
}

const activeHuds: HudUtils[] = [];

function createHud(
  options: {
    platform?: PlatformDefinition;
    state?: EngineState;
    onSaved?: () => void;
  } = {},
): HudFixture {
  const state = options.state ?? createEngineState();
  const platform = options.platform ?? PLATFORMS.chatgpt;
  const markRestoredTurn = vi.fn();
  const flushTextIndex = vi.fn(() => 0);
  const requestCodeScanForTurn = vi.fn();
  const saveConfig = vi.fn(() => {
    saveCurrentConfig(state);
    options.onSaved?.();
  });
  const newChatLockToggle = vi.fn(async () => undefined);
  const newChatLockDeactivate = vi.fn();
  const renderDiagnostics = vi.fn();
  const syncSidebarPeek = vi.fn();
  const newChatLockListeners = new Set<
    (snapshot: NewChatLockSnapshot) => void
  >();
  const deps: HudDeps = {
    el,
    state,
    currentPlatform: platform,
    version: "0.17.1",
    reasoningStatusNode: document.createElement("div"),
    reasoningDiagnosticsNode: document.createElement("div"),
    toolStatusNode: document.createElement("div"),
    codeBlocks: { requestCodeScan: vi.fn(), requestCodeScanForTurn },
    reasoning: {
      attachStatusNode: vi.fn(),
      attachDiagnosticsNode: vi.fn(),
      scheduleReasoningRestore: vi.fn(),
      renderReasoningStatus: vi.fn(),
      renderDiagnostics,
    },
    toolMemory: {
      attachStatusNode: vi.fn(),
      scheduleRestore: vi.fn(),
      renderStatus: vi.fn(),
    },
    handoff: {
      attachStatusNode: vi.fn(),
      setHandoffStatus: vi.fn(),
      exportCleanContext: vi.fn(),
      startOneClickHandoff: vi.fn(),
      notifyConversationChanged: vi.fn(),
      resumePendingHandoffPrompt: vi.fn(),
      prepareNewConversationFromYaml: vi.fn(),
      clearResumeTimer: vi.fn(),
    },
    newChatLock: {
      toggle: newChatLockToggle,
      deactivate: newChatLockDeactivate,
      subscribe: (listener) => {
        newChatLockListeners.add(listener);
        listener({ status: "inactive", error: null });
        return () => newChatLockListeners.delete(listener);
      },
    },
    isEngineDormant: () => false,
    requestUpdate: vi.fn(),
    requestFullTurnSync: vi.fn(),
    saveConfig,
    markRestoredTurn,
    flushTextIndex,
    activeFileCount: () => 0,
    clearFiles: vi.fn(),
    syncSidebarPeek,
    injectStyles: vi.fn(),
  };
  const hud = createHudUtils(deps);
  activeHuds.push(hud);
  hud.buildHUD();
  const root = document.getElementById(HUD_ID);
  if (!(root instanceof HTMLElement) || !root.shadowRoot) {
    throw new Error("HUD did not mount a shadow root");
  }
  const panel = root.shadowRoot.getElementById("panel");
  const pill = root.shadowRoot.getElementById("pill-trigger");
  if (!(panel instanceof HTMLElement) || !(pill instanceof HTMLElement)) {
    throw new Error("HUD is missing the panel or pill");
  }
  return {
    state,
    hud,
    shadow: root.shadowRoot,
    panel,
    pill,
    markRestoredTurn,
    saveConfig,
    flushTextIndex,
    requestCodeScanForTurn,
    newChatLockToggle,
    newChatLockDeactivate,
    renderDiagnostics,
    syncSidebarPeek,
    emitNewChatLock: (snapshot) => {
      for (const listener of newChatLockListeners) listener(snapshot);
    },
  };
}

function shadowInput(
  shadow: ShadowRoot,
  id: string,
): HTMLInputElement {
  const node = shadow.getElementById(id);
  if (!(node instanceof HTMLInputElement)) {
    throw new Error("Missing input #" + id);
  }
  return node;
}

function pressPointer(
  target: EventTarget,
  type: string,
  x: number,
  y: number,
): void {
  target.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: x,
      clientY: y,
    }),
  );
}

let scrollIntoView: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  installMemoryStorage();
  window.localStorage.clear();
  setViewport(1024, 768);
  document.documentElement.className = "";
  document.documentElement.removeAttribute("style");
  for (const attribute of [
    "data-theme",
    "data-color-mode",
    "data-theme-mode",
    "data-mode",
    "data-color-scheme",
  ]) {
    document.documentElement.removeAttribute(attribute);
  }
  vi.spyOn(window, "confirm").mockReturnValue(true);
  scrollIntoView = vi.fn();
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    value: scrollIntoView,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  for (const hud of activeHuds.splice(0)) hud.teardown();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
  window.localStorage.clear();
});

describe("HUD panel structure", () => {
  it("shows the version the bundle was built with", () => {
    const { shadow } = createHud();
    const subtitle = shadow.querySelector(".brand-subtitle");
    expect(subtitle?.textContent).toContain("v0.17.1");
    expect(subtitle?.textContent).not.toContain("0.0.0");
  });

  it("renders the six status cards and advanced settings closed by default", () => {
    const { shadow, panel } = createHud();
    const labels = Array.from(
      panel.querySelectorAll(".status-label"),
      (node) => node.textContent,
    );
    expect(labels).toEqual([
      "输入 token",
      "输出 token",
      "消息总数",
      "已脱水",
      "代码折叠",
      "虚拟文件",
    ]);

    const order = [
      "会话工具",
      "历史检索",
      "上下文交接",
      "功能开关",
      "新对话快捷键",
      "高级设置",
    ].map((title) => panel.textContent.indexOf(title));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);

    const advanced = shadow.getElementById("advanced-settings");
    expect(advanced).toBeInstanceOf(HTMLDetailsElement);
    expect((advanced as HTMLDetailsElement).open).toBe(false);
    expect(panel.textContent).toContain(
      "修改会立即生效并自动保存",
    );
    expect(panel.textContent).toContain("恢复默认设置");
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.getAttribute("aria-modal")).toBe("true");
    expect(panel.getAttribute("aria-labelledby")).toBe("hud-title");
    expect(panel.getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the tool memory switch only on platforms that declare support", () => {
    const chatgpt = createHud();
    expect(chatgpt.shadow.getElementById("hud-tools")).toBeNull();
    chatgpt.hud.teardown();
    activeHuds.splice(activeHuds.indexOf(chatgpt.hud), 1);

    const yuanbao = createHud({ platform: PLATFORMS.yuanbao });
    expect(yuanbao.shadow.getElementById("hud-tools")).not.toBeNull();
  });

  it("associates every switch with a unique id and visible label", () => {
    const { shadow } = createHud({ platform: PLATFORMS.yuanbao });
    const switches = Array.from(
      shadow.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      ),
    );
    const ids = switches.map((input) => input.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const input of switches) {
      expect(input.id).not.toBe("");
      const label = shadow.querySelector(
        'label[for="' + input.id + '"]',
      );
      expect(label).not.toBeNull();
      expect(label?.textContent?.trim()).not.toBe("");
    }

    expect(
      shadow
        .querySelector('label[for="token-limit"]')
        ?.textContent?.trim(),
    ).toBe("token 提醒上限（0 关闭）");
    expect(
      shadow
        .querySelector('label[for="hud-theme"]')
        ?.textContent?.trim(),
    ).toBe("界面主题");
    expect(
      shadow
        .querySelector('label[for="sidebar-peek-delay"]')
        ?.textContent?.trim(),
    ).toBe("侧栏探出延迟");
    expect(
      shadow
        .querySelector('label[for="sidebar-peek-hide-delay"]')
        ?.textContent?.trim(),
    ).toBe("移出后关闭延迟");
    const stepButtons = Array.from(
      shadow.querySelectorAll<HTMLButtonElement>(".stepper button"),
    );
    expect(stepButtons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "减少活跃保留轮次",
      "增加活跃保留轮次",
    ]);
    expect(
      shadowInput(shadow, "hud-search").getAttribute("aria-label"),
    ).toBe("检索当前会话内容");
    expect(
      shadow.getElementById("hud-theme")?.getAttribute("aria-label"),
    ).toBe("界面主题");
  });

  it("uses cumulative input and output tokens for the readout and warning", () => {
    const state = createEngineState();
    state.totalTurns = 3;
    state.tokenInput = 180_000;
    state.tokenOutput = 120_000;
    const { shadow, pill, hud } = createHud({ state });
    const warning = shadow.querySelector<HTMLElement>(".load-warning");
    if (!warning) throw new Error("Missing load warning");
    expect(warning.hidden).toBe(false);
    expect(warning.textContent).toContain("累计 token 已达到提醒上限");
    expect(warning.textContent).toContain("检索会话");
    expect(warning.textContent).toContain("调整提醒上限");
    expect(shadow.querySelector(".turbo-count")?.textContent).toBe("100%");
    expect(shadow.querySelector(".usage-percent")?.textContent).toBe("100%");
    expect(shadow.querySelector(".usage-detail")?.textContent).toBe("300,000 / 300,000 tokens");
    expect(shadowInput(shadow, "token-limit").closest("details")).toBeNull();
    expect(pill.dataset["loadTone"]).toBe("critical");
    expect(pill.title).toContain("300000/300000");
    state.tokenOutput = 30_000;
    hud.updateHudDashboard();
    expect(pill.dataset["loadTone"]).toBe("warning");
    expect(shadow.querySelector(".turbo-count")?.textContent).toBe("70%");
    state.tokenOutput = 270_000;
    hud.updateHudDashboard();
    expect(shadow.querySelector(".turbo-count")?.textContent).toBe("150%");
    state.totalTurns = 900;
    state.tokenInput = 1;
    state.tokenOutput = 2;
    hud.updateHudDashboard();
    expect(pill.dataset["loadTone"]).toBe("normal");
    expect(warning.hidden).toBe(true);
    expect(shadow.querySelector(".turbo-count")?.textContent).toBe("0%");
  });

  it("saves a token ceiling, restores it and supports disabling warnings", () => {
    const { shadow, state, hud, pill } = createHud();
    const input = shadowInput(shadow, "token-limit");
    input.value = "256000";
    input.dispatchEvent(new Event("change"));
    const restored = createEngineState();
    loadSavedConfig(restored);
    expect(restored.tokenLimit).toBe(256000);
    state.tokenInput = 256000;
    hud.updateHudDashboard();
    const adjust = Array.from(shadow.querySelectorAll("button")).find(
      (button) => button.textContent === "调整提醒上限",
    );
    adjust?.click();
    expect(shadow.activeElement).toBe(input);
    input.value = "0";
    input.dispatchEvent(new Event("change"));
    expect(state.tokenLimit).toBe(0);
    expect(pill.dataset["loadTone"]).toBe("normal");
    expect(pill.title).toContain("未设上限");
    expect(shadow.querySelector(".turbo-count")?.textContent).toBe("—");
    expect(shadow.querySelector<HTMLElement>(".load-warning")?.hidden).toBe(
      true,
    );
    input.value = "";
    input.dispatchEvent(new Event("change"));
    expect(input.value).toBe("0");
    input.value = "9000000";
    input.dispatchEvent(new Event("change"));
    expect(state.tokenLimit).toBe(2_000_000);
  });

  it("steps the token ceiling with SVG controls and saves only changed values", () => {
    const { shadow, state, saveConfig } = createHud();
    const input = shadowInput(shadow, "token-limit");
    const control = input.closest(".number-control");
    const decrease = control?.querySelector<HTMLButtonElement>('button[aria-label="减少token 提醒上限"]');
    const increase = control?.querySelector<HTMLButtonElement>('button[aria-label="增加token 提醒上限"]');
    if (!decrease || !increase) throw new Error("Missing token step buttons");
    for (const button of [decrease, increase]) {
      expect(button.getAttribute("aria-controls")).toBe(input.id);
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.textContent).toBe("");
    }
    increase.click();
    expect(input.value).toBe("300001");
    expect(state.tokenLimit).toBe(300001);
    expect(saveConfig).toHaveBeenCalledTimes(1);
    decrease.click();
    expect(state.tokenLimit).toBe(300000);

    input.value = "2000000";
    input.dispatchEvent(new Event("change"));
    saveConfig.mockClear();
    increase.click();
    expect(state.tokenLimit).toBe(2_000_000);
    expect(saveConfig).not.toHaveBeenCalled();

    input.value = "0";
    input.dispatchEvent(new Event("change"));
    saveConfig.mockClear();
    decrease.click();
    expect(state.tokenLimit).toBe(0);
    expect(saveConfig).not.toHaveBeenCalled();
    increase.click();
    expect(state.tokenLimit).toBe(1);
    expect(saveConfig).toHaveBeenCalledTimes(1);
  });
});

describe("HUD sidebar peek delays", () => {
  it("uses the same step controls for both sidebar delays", () => {
    const { shadow, state, syncSidebarPeek, saveConfig } = createHud();
    for (const id of ["sidebar-peek-delay", "sidebar-peek-hide-delay"]) {
      const input = shadowInput(shadow, id);
      const buttons = input.closest(".number-control")?.querySelectorAll<HTMLButtonElement>("button");
      if (!buttons || buttons.length !== 2) throw new Error("Missing delay step buttons");
      input.value = "2000";
      input.dispatchEvent(new Event("change"));
      saveConfig.mockClear();
      buttons[1]?.click();
      expect(input.value).toBe("2000");
      expect(saveConfig).not.toHaveBeenCalled();
      buttons[0]?.click();
      expect(input.value).toBe("1999");
      expect(saveConfig).toHaveBeenCalledTimes(1);
    }
    expect(state.sidebarPeekDelayMs).toBe(1999);
    expect(state.sidebarPeekHideDelayMs).toBe(1999);
    expect(syncSidebarPeek).toHaveBeenCalledTimes(2);
  });

  it("starts both delay inputs from the persisted state", () => {
    const state = createEngineState();
    state.sidebarPeekDelayMs = 420;
    state.sidebarPeekHideDelayMs = 680;
    const { shadow } = createHud({ state });

    expect(shadowInput(shadow, "sidebar-peek-delay").value).toBe("420");
    expect(shadowInput(shadow, "sidebar-peek-hide-delay").value).toBe("680");
  });

  it("saves a custom leave delay and announces it", () => {
    const { shadow, state, saveConfig } = createHud();
    const input = shadowInput(shadow, "sidebar-peek-hide-delay");
    input.value = "640";
    input.dispatchEvent(new Event("change", { bubbles: true }));

    expect(state.sidebarPeekHideDelayMs).toBe(640);
    expect(saveConfig).toHaveBeenCalledTimes(1);
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY_CONFIG) ?? "null",
    );
    expect(saved).toMatchObject({ sidebarPeekHideDelayMs: 640 });
    expect(shadow.querySelector(".sr-live")?.textContent).toContain(
      "移出侧栏后关闭延迟：640 毫秒，设置已保存",
    );
  });

  it("clamps an out-of-range leave delay and reverts an empty one", () => {
    const { shadow, state } = createHud();
    const input = shadowInput(shadow, "sidebar-peek-hide-delay");

    input.value = "5000";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(state.sidebarPeekHideDelayMs).toBe(2000);
    expect(input.value).toBe("2000");

    input.value = "";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(state.sidebarPeekHideDelayMs).toBe(2000);
    expect(input.value).toBe("2000");
  });
});

describe("HUD theme", () => {
  it("renders read-only reasoning diagnostics and refreshes them on open", () => {
    const { shadow, hud, renderDiagnostics } = createHud();
    const advanced = shadow.getElementById("advanced-settings");
    expect(advanced?.querySelector(".diagnostics")).not.toBeNull();
    expect(advanced?.textContent).toContain("推理记忆诊断");
    expect(advanced?.querySelector(".diagnostics button")).toBeNull();
    expect(advanced?.querySelector(".diagnostics input")).toBeNull();

    renderDiagnostics.mockClear();
    hud.togglePanel(true);
    expect(renderDiagnostics).toHaveBeenCalledTimes(1);
    hud.togglePanel(true);
    expect(renderDiagnostics).toHaveBeenCalledTimes(1);
  });

  it("follows the host theme in auto mode and lets a manual choice win", () => {
    document.documentElement.classList.add("dark");
    const { state, shadow, hud } = createHud();
    const root = document.getElementById(HUD_ID);
    expect(root?.getAttribute("data-hud-theme")).toBe("dark");

    document.documentElement.className = "light";
    hud.updateHudDashboard();
    expect(root?.getAttribute("data-hud-theme")).toBe("light");

    state.hudTheme = "dark";
    hud.updateHudDashboard();
    expect(root?.getAttribute("data-hud-theme")).toBe("dark");
    expect(shadow.getElementById("hud-theme")).not.toBeNull();
  });

  it("persists the theme selection and announces it", () => {
    const { shadow, state } = createHud();
    const select = shadow.getElementById("hud-theme");
    if (!(select instanceof HTMLSelectElement)) {
      throw new Error("Missing theme select");
    }
    select.value = "dark";
    select.dispatchEvent(new Event("change", { bubbles: true }));

    expect(state.hudTheme).toBe("dark");
    expect(
      document.getElementById(HUD_ID)?.getAttribute("data-hud-theme"),
    ).toBe("dark");
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY_CONFIG) ?? "null",
    );
    expect(saved).toMatchObject({ hudTheme: "dark" });
    expect(shadow.querySelector(".sr-live")?.textContent).toContain(
      "设置已保存",
    );
  });
});

describe("HUD focus and keyboard behavior", () => {
  it("moves focus into the panel and restores it on close", () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const { shadow, hud, state, pill } = createHud();
    hud.togglePanel(true);

    expect(state.hudOpen).toBe(true);
    expect(shadow.activeElement).toBe(shadow.getElementById("hud-search"));
    expect(pill.getAttribute("aria-expanded")).toBe("true");
    expect(
      shadow.getElementById("backdrop")?.hasAttribute("inert"),
    ).toBe(false);

    hud.togglePanel(false);
    expect(state.hudOpen).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    expect(
      shadow.getElementById("backdrop")?.hasAttribute("inert"),
    ).toBe(true);
    expect(
      shadow.getElementById("panel")?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("falls back to the pill when the opener is gone", () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const { hud, pill } = createHud();
    hud.togglePanel(true);
    opener.remove();
    hud.togglePanel(false);
    expect(
      (document.getElementById(HUD_ID)?.shadowRoot?.activeElement) ?? null,
    ).toBe(pill);
  });

  it("loops Tab and Shift+Tab inside the dialog", () => {
    const { shadow, hud } = createHud();
    hud.togglePanel(true);
    const focusables = Array.from(
      shadow
        .getElementById("panel")
        ?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), summary',
        ) ?? [],
    ).filter((node) => {
      if (node.closest("[hidden]")) return false;
      const closedDetails = node.closest("details:not([open])");
      return !closedDetails || node.tagName === "SUMMARY";
    });
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    expect(first).toBeDefined();
    expect(last).toBeDefined();

    last.focus();
    shadow.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
    expect(shadow.activeElement).toBe(first);

    first.focus();
    shadow.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Tab",
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(shadow.activeElement).toBe(last);
  });

  it("opens from a native click on the pill", () => {
    const { hud, pill, state } = createHud();
    expect(pill.getAttribute("aria-haspopup")).toBe("dialog");
    expect(pill.getAttribute("aria-controls")).toBe("panel");
    expect(pill.tagName).toBe("BUTTON");
    pill.click();
    expect(state.hudOpen).toBe(true);
    expect(hud).toBeTruthy();
  });
});

describe("HUD pill dragging", () => {
  it("starts dragging only after the pointer moves more than 4px", () => {
    window.localStorage.setItem(
      STORAGE_KEY_POS,
      JSON.stringify({ x: 100, y: 100 }),
    );
    const { pill, state } = createHud();

    pressPointer(pill, "pointerdown", 200, 200);
    pressPointer(window, "pointermove", 202, 202);
    pressPointer(window, "pointerup", 202, 202);
    pill.click();
    expect(state.hudOpen).toBe(true);

    state.hudOpen = false;
    pressPointer(pill, "pointerdown", 200, 200);
    pressPointer(window, "pointermove", 206, 206);
    pressPointer(window, "pointerup", 206, 206);
    pill.click();
    expect(state.hudOpen).toBe(false);

    const saved: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY_POS) ?? "null",
    );
    expect(saved).toEqual({ x: 106, y: 106 });
    pill.click();
    expect(state.hudOpen).toBe(true);
  });

  it("suppresses the click after pointercancel and removes move listeners", () => {
    window.localStorage.setItem(
      STORAGE_KEY_POS,
      JSON.stringify({ x: 100, y: 100 }),
    );
    const { pill, state } = createHud();
    pressPointer(pill, "pointerdown", 200, 200);
    pressPointer(window, "pointermove", 210, 210);
    pressPointer(window, "pointercancel", 210, 210);
    pill.click();
    expect(state.hudOpen).toBe(false);

    pressPointer(window, "pointermove", 400, 400);
    expect(pill.style.left).toBe("110px");
  });

  it("clamps a saved position and re-clamps it after a viewport resize", () => {
    window.localStorage.setItem(
      STORAGE_KEY_POS,
      JSON.stringify({ x: 5000, y: 5000 }),
    );
    const { pill } = createHud();
    expect(pill.style.left).toBe("968px");
    expect(pill.style.top).toBe("712px");
    expect(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY_POS) ?? "null"),
    ).toEqual({ x: 968, y: 712 });

    setViewport(400, 300);
    window.dispatchEvent(new Event("resize"));
    expect(pill.style.left).toBe("344px");
    expect(pill.style.top).toBe("244px");
    expect(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY_POS) ?? "null"),
    ).toEqual({ x: 344, y: 244 });
  });
});

describe("HUD dock", () => {
  it("styles the docked tab wide and the panel readable", () => {
    expect(HUD_STYLES).toMatch(/:host\(\[data-hud-dock\]\) \.docked-pill \{[^}]*width: 44px;/s);
    expect(HUD_STYLES).toMatch(/\.hud-panel \{[^}]*width: min\(460px/s);
    expect(HUD_STYLES).toMatch(/\.usage-percent \{[^}]*font-size: 38px/s);
    expect(HUD_STYLES).toMatch(/\.usage-percent\[data-load-tone="critical"\]/);
    expect(HUD_STYLES).toMatch(/:host\(\[data-hud-dock="left"\]\) \.docked-pill \{[^}]*border-radius: 0 14px 14px 0;[^}]*border-left: 0;/);
    expect(HUD_STYLES).toMatch(/:host\(\[data-hud-dock="right"\]\) \.docked-pill \{[^}]*border-radius: 14px 0 0 14px;[^}]*border-right: 0;/);
  });

  it("folds into the left edge when released inside the snap band", () => {
    window.localStorage.setItem(
      STORAGE_KEY_POS,
      JSON.stringify({ x: 100, y: 100 }),
    );
    const { pill, shadow } = createHud();

    pressPointer(pill, "pointerdown", 200, 200);
    pressPointer(window, "pointermove", 108, 200);
    pressPointer(window, "pointerup", 108, 200);

    const root = document.getElementById(HUD_ID);
    expect(root?.getAttribute("data-hud-dock")).toBe("left");
    expect(window.localStorage.getItem(STORAGE_KEY_DOCK)).toBe("left");
    expect(pill.style.left).toBe("0px");
    expect(shadow.getElementById("backdrop")?.getAttribute("data-dock")).toBe(
      "left",
    );
    const dockButton = shadow.querySelector<HTMLButtonElement>(".dock-btn");
    expect(dockButton?.textContent).toBe("取消贴边");
    expect(dockButton?.getAttribute("aria-pressed")).toBe("true");
  });

  it("docks against the right edge when a drag ends there", () => {
    window.localStorage.setItem(
      STORAGE_KEY_POS,
      JSON.stringify({ x: 100, y: 100 }),
    );
    const { pill } = createHud();

    pressPointer(pill, "pointerdown", 200, 200);
    pressPointer(window, "pointermove", 1060, 200);
    pressPointer(window, "pointerup", 1060, 200);

    expect(document.getElementById(HUD_ID)?.getAttribute("data-hud-dock")).toBe(
      "right",
    );
    expect(pill.style.left).toBe("980px");
  });

  it("restores a saved dock and returns to the floating pill on demand", () => {
    window.localStorage.setItem(STORAGE_KEY_DOCK, "right");
    const { pill, shadow } = createHud();

    expect(pill.style.left).toBe("980px");
    expect(
      document.getElementById(HUD_ID)?.getAttribute("data-hud-dock"),
    ).toBe("right");

    const dockButton = shadow.querySelector<HTMLButtonElement>(".dock-btn");
    if (!dockButton) throw new Error("Missing dock button");
    dockButton.click();

    expect(
      document.getElementById(HUD_ID)?.hasAttribute("data-hud-dock"),
    ).toBe(false);
    expect(shadow.getElementById("backdrop")?.hasAttribute("data-dock")).toBe(
      false,
    );
    expect(window.localStorage.getItem(STORAGE_KEY_DOCK)).toBeNull();
    expect(pill.style.left).toBe("952px");
    expect(dockButton.textContent).toBe("贴边");
    expect(dockButton.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("HUD search restore", () => {
  it("marks the restored turn before removing dehydration state", () => {
    const turn = document.createElement("div");
    turn.className = "turn ai-turbo-dehydrated";
    turn.style.setProperty("--turbo-cached-h", "320px");
    document.body.append(turn);
    const state = createEngineState();
    state.indexedTurns.push({ id: 0, element: turn, text: "needle text" });
    const {
      hud,
      shadow,
      markRestoredTurn,
      requestCodeScanForTurn,
      panel,
    } = createHud({ state });
    hud.togglePanel(true);

    const input = shadowInput(shadow, "hud-search");
    input.value = "needle";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    vi.advanceTimersByTime(120);

    const result = shadow.querySelector<HTMLButtonElement>(".result-item");
    if (!result) throw new Error("Missing search result");
    result.click();

    expect(markRestoredTurn).toHaveBeenCalledWith(turn);
    expect(requestCodeScanForTurn).toHaveBeenCalledWith(turn);
    expect(turn.classList.contains("ai-turbo-dehydrated")).toBe(false);
    expect(turn.style.getPropertyValue("--turbo-cached-h")).toBe("");
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "center",
    });
    expect(turn.style.outline).toContain("2px solid");
    expect(panel.getAttribute("aria-hidden")).toBe("true");
    vi.advanceTimersByTime(1800);
    expect(turn.style.outline).toBe("");
  });
});

describe("HUD search indexing", () => {
  it("shows known matches with a pending notice instead of an empty result", () => {
    const turn = document.createElement("div");
    document.body.append(turn);
    const state = createEngineState();
    state.indexedTurns.push({ id: 0, element: turn, text: "alpha answer" });
    const { shadow, hud, flushTextIndex } = createHud({ state });
    flushTextIndex.mockReturnValue(1);
    hud.togglePanel(true);

    const input = shadowInput(shadow, "hud-search");
    input.value = "alpha";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    vi.advanceTimersByTime(120);

    expect(shadow.querySelector(".result-item")?.textContent).toContain("alpha");
    const pending = shadow.querySelector(".result-pending");
    expect(pending?.textContent).toBe("正在索引 1 条消息…");
    expect(pending?.getAttribute("role")).toBe("status");
    expect(shadow.textContent).not.toContain("没有匹配的消息");

    flushTextIndex.mockReturnValue(0);
    vi.advanceTimersByTime(200);
    expect(shadow.querySelector(".result-pending")).toBeNull();
    expect(shadow.querySelector(".result-item")?.textContent).toContain("alpha");
  });

  it("does not report no match while indexing is still pending", () => {
    const { shadow, hud, flushTextIndex } = createHud();
    flushTextIndex.mockReturnValue(2);
    hud.togglePanel(true);

    const input = shadowInput(shadow, "hud-search");
    input.value = "missing";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    vi.advanceTimersByTime(120);

    expect(shadow.querySelector(".result-empty")).toBeNull();
    expect(shadow.querySelector(".result-pending")).not.toBeNull();

    flushTextIndex.mockReturnValue(0);
    vi.advanceTimersByTime(200);
    expect(shadow.querySelector(".result-empty")).not.toBeNull();
  });
});

describe("HUD reset", () => {
  it("restores persisted defaults while keeping live counters", () => {
    const state = createEngineState();
    state.hudTheme = "dark";
    state.keepTurns = 22;
    state.messageLimit = 999;
    state.tokenLimit = 256000;
    state.pruneEnabled = false;
    state.collapseCode = false;
    state.virtualFileEnabled = false;
    state.rememberReasoning = false;
    state.totalTurns = 17;
    state.hiddenCount = 5;
    state.foldedCodeCount = 3;
    const { shadow, hud } = createHud({ state });
    hud.togglePanel(true);

    const reset = shadow.querySelector<HTMLButtonElement>(".reset-btn");
    if (!reset) throw new Error("Missing reset button");
    reset.click();

    expect(window.confirm).toHaveBeenCalled();
    expect(state.hudTheme).toBe("auto");
    expect(state.keepTurns).toBe(8);
    expect(state.messageLimit).toBe(60);
    expect(state.tokenLimit).toBe(300000);
    expect(shadowInput(shadow, "token-limit").value).toBe("300000");
    expect(state.pruneEnabled).toBe(true);
    expect(state.collapseCode).toBe(true);
    expect(state.virtualFileEnabled).toBe(true);
    expect(state.rememberReasoning).toBe(true);
    expect(state.totalTurns).toBe(17);
    expect(state.hiddenCount).toBe(5);
    expect(state.foldedCodeCount).toBe(3);
    const select = shadow.getElementById("hud-theme");
    expect((select as HTMLSelectElement).value).toBe("auto");

    const saved: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY_CONFIG) ?? "null",
    );
    expect(saved).toMatchObject({
      hudTheme: "auto",
      keepTurns: 8,
      messageLimit: 60,
      tokenLimit: 300000,
    });
  });
});

describe("HUD persisted config", () => {
  it("falls back to auto when an older payload has no theme", () => {
    window.localStorage.setItem(
      STORAGE_KEY_CONFIG,
      JSON.stringify({ keepTurns: 12, collapseCode: false }),
    );
    const state = createEngineState();
    loadSavedConfig(state);
    expect(state.hudTheme).toBe("auto");
    expect(state.keepTurns).toBe(12);
    expect(state.tokenLimit).toBe(300000);
    expect(state.collapseCode).toBe(false);
  });

  it("clamps the sidebar peek delay into its configured bounds", () => {
    expect(normalizeSidebarPeekDelay(-1)).toBe(0);
    expect(normalizeSidebarPeekDelay("250.8")).toBe(251);
    expect(normalizeSidebarPeekDelay(2500)).toBe(2000);
    expect(normalizeSidebarPeekDelay("not-a-number")).toBe(180);
    expect(normalizeSidebarPeekHideDelay("not-a-number")).toBe(160);
    expect(normalizeSidebarPeekHideDelay(2500)).toBe(2000);
  });

  it("loads and saves a custom sidebar peek delay", () => {
    window.localStorage.setItem(
      STORAGE_KEY_CONFIG,
      JSON.stringify({ sidebarPeekDelayMs: 3000 }),
    );
    const state = createEngineState();
    loadSavedConfig(state);
    expect(state.sidebarPeekDelayMs).toBe(2000);

    state.sidebarPeekDelayMs = 300;
    saveCurrentConfig(state);
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY_CONFIG) ?? "null",
    );
    expect(saved).toMatchObject({ sidebarPeekDelayMs: 300 });
  });

  it("loads and saves a custom sidebar peek hide delay", () => {
    window.localStorage.setItem(
      STORAGE_KEY_CONFIG,
      JSON.stringify({ sidebarPeekHideDelayMs: 5000 }),
    );
    const state = createEngineState();
    loadSavedConfig(state);
    expect(state.sidebarPeekHideDelayMs).toBe(2000);

    state.sidebarPeekHideDelayMs = 640;
    saveCurrentConfig(state);
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY_CONFIG) ?? "null",
    );
    expect(saved).toMatchObject({ sidebarPeekHideDelayMs: 640 });
  });

  it("defaults the sidebar peek hide delay to the released grace", () => {
    const state = createEngineState();
    expect(state.sidebarPeekHideDelayMs).toBe(SIDEBAR_PEEK_HIDE_DELAY_MS);
  });

  it("ignores an invalid theme value and keeps auto", () => {
    window.localStorage.setItem(
      STORAGE_KEY_CONFIG,
      JSON.stringify({ hudTheme: "sepia" }),
    );
    const state = createEngineState();
    loadSavedConfig(state);
    expect(state.hudTheme).toBe("auto");
  });

  it("saves the theme alongside the existing config keys", () => {
    const state = createEngineState();
    state.hudTheme = "light";
    saveCurrentConfig(state);
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY_CONFIG) ?? "null",
    );
    expect(saved).toMatchObject({
      hudTheme: "light",
      pruneEnabled: true,
      keepTurns: 8,
      messageLimit: 60,
      tokenLimit: 300000,
      collapseCode: true,
      virtualFileEnabled: true,
      rememberReasoning: true,
      rememberTools: true,
    });
  });

  it("resets only persisted settings", () => {
    const state = createEngineState();
    const element = document.createElement("div");
    state.hudTheme = "dark";
    state.keepTurns = 30;
    state.pruneEnabled = false;
    state.rememberTools = false;
    state.totalTurns = 9;
    state.hiddenCount = 2;
    state.foldedCodeCount = 1;
    state.indexedTurns.push({ id: 0, element, text: "kept" });

    resetPersistedConfig(state);

    expect(state.hudTheme).toBe("auto");
    expect(state.keepTurns).toBe(8);
    expect(state.pruneEnabled).toBe(true);
    expect(state.rememberTools).toBe(true);
    expect(state.totalTurns).toBe(9);
    expect(state.hiddenCount).toBe(2);
    expect(state.foldedCodeCount).toBe(1);
    expect(state.indexedTurns).toHaveLength(1);
  });
});

describe("new chat shortcut takeover", () => {
  function lockButton(shadow: ShadowRoot): HTMLButtonElement {
    const button = Array.from(shadow.querySelectorAll("button")).find(
      (candidate) => candidate.textContent?.includes("Ctrl+Shift+O") === true,
    );
    if (!(button instanceof HTMLButtonElement)) {
      throw new Error("HUD is missing the shortcut takeover button");
    }
    return button;
  }

  it("toggles the takeover from the panel", () => {
    const fixture = createHud();
    const button = lockButton(fixture.shadow);

    button.click();

    expect(fixture.newChatLockToggle).toHaveBeenCalledTimes(1);
  });

  it("persists the automatic takeover switch and releases the lock", () => {
    const fixture = createHud();
    const checkbox = shadowInput(fixture.shadow, "hud-new-chat-lock");
    expect(checkbox.checked).toBe(true);

    checkbox.checked = false;
    checkbox.dispatchEvent(new Event("change"));

    expect(fixture.state.newChatShortcutLock).toBe(false);
    expect(fixture.saveConfig).toHaveBeenCalledTimes(1);
    expect(fixture.newChatLockDeactivate).toHaveBeenCalledTimes(1);

    checkbox.checked = true;
    checkbox.dispatchEvent(new Event("change"));

    expect(fixture.state.newChatShortcutLock).toBe(true);
    expect(fixture.saveConfig).toHaveBeenCalledTimes(2);
    expect(fixture.newChatLockDeactivate).toHaveBeenCalledTimes(1);
  });

  it("reflects the active and unsupported states", () => {
    const fixture = createHud();
    const button = lockButton(fixture.shadow);

    fixture.emitNewChatLock({ status: "active", error: null });
    expect(button.textContent).toBe("退出快捷键接管");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.disabled).toBe(false);

    fixture.emitNewChatLock({ status: "unsupported", error: null });
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });
});
