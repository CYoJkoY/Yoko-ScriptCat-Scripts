// @vitest-environment jsdom
/// <reference types="vitest/jsdom" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createToolPopupScope } from "../scripts/ai-chat-turbo-engine/src/core/tool-scope";
import {
  createToolMemoryUtils,
} from "../scripts/ai-chat-turbo-engine/src/core/tool-memory";
import { createReasoningUtils } from "../scripts/ai-chat-turbo-engine/src/core/reasoning";
import { createRestoreCoordinator } from "../scripts/ai-chat-turbo-engine/src/core/restore-coordination";
import { canRestoreChoice, readRestoreChoice, writeRestoreChoice } from "../scripts/ai-chat-turbo-engine/src/storage/restore-choice";
import { STORAGE_KEY_RESTORE_CHOICE } from "../scripts/ai-chat-turbo-engine/src/config";
import { readToolRecord, writeToolRecord } from "../scripts/ai-chat-turbo-engine/src/storage/tool-memory";
import {
  readReasoningRecord,
  writeReasoningRecord,
} from "../scripts/ai-chat-turbo-engine/src/storage/reasoning-memory";
import {
  readYuanbaoSelectionRecord,
  writeYuanbaoSelectionRecord,
} from "../scripts/ai-chat-turbo-engine/src/storage/yuanbao-selection";
import { setEngineActive } from "../scripts/ai-chat-turbo-engine/src/core/auth";
import { createEngineState } from "../scripts/ai-chat-turbo-engine/src/state";
import type { ElementFactory } from "../scripts/ai-chat-turbo-engine/src/ui/code-blocks";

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
    if (key === "checked" && node instanceof HTMLInputElement) {
      node.checked = value === "checked";
      continue;
    }
    node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}

const el: ElementFactory = createTestElement;

/** Node 26 exposes localStorage but leaves it undefined; tests own the area. */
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

function visibleRect(): DOMRect {
  return {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 160,
    bottom: 40,
    width: 160,
    height: 40,
    toJSON: () => ({}),
  } as DOMRect;
}

function press(node: Element): MouseEvent {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  node.dispatchEvent(event);
  return event;
}

function manualClick(node: HTMLElement, handler: (event: MouseEvent) => void): void {
  handler({ target: node, isTrusted: true } as unknown as MouseEvent);
  node.click();
}

function clickLikeUser(node: Element): void {
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
  }
}

function hover(node: Element): void {
  node.dispatchEvent(
    new MouseEvent("mousemove", { bubbles: true, cancelable: true }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  jsdom.reconfigure({ url: "https://example.test/" });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(visibleRect);
  installMemoryStorage();
  window.localStorage.clear();
  setEngineActive(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
  window.localStorage.clear();
  setEngineActive(false);
  jsdom.reconfigure({ url: "https://example.test/" });
});

interface ToolFixture {
  toolbar: HTMLElement;
  writing: HTMLButtonElement;
  painting: HTMLButtonElement;
  overflow: HTMLButtonElement;
  overflowMenu: HTMLElement;
  overflowPainting: HTMLButtonElement;
  chipHost: HTMLElement;
}

let selectedTool: { id: string; label: string } | null = null;

function renderChip(host: HTMLElement): void {
  host.replaceChildren();
  if (!selectedTool) return;
  const chip = el("div", {
    "data-new-input-control": "selected-atomic-action",
    "data-application-id": selectedTool.id,
  });
  const wrap = el("span", {});
  const label = el("span", {}, [selectedTool.label]);
  const remove = el("button", { "aria-label": `移除 ${selectedTool.label}` }, ["x"]);
  remove.addEventListener("click", (event) => {
    event.stopPropagation();
    selectedTool = null;
    renderChip(host);
  });
  wrap.append(label, remove);
  chip.append(wrap);
  host.append(chip);
}

function installToolToolbar(): ToolFixture {
  selectedTool = null;
  const toolbar = el("div", {
    "data-new-input-control": "atomic-actions",
  });
  const writing = el("button", { "data-application-id": "AI_WRITING", "aria-label": "专业写作" });
  const painting = el("button", { "data-application-id": "AI_PAINTING", "aria-label": "AI生图" });
  const overflowMenu = el("div", { role: "menu", "aria-label": "工具" });
  const overflowPainting = el("button", {
    role: "menuitem",
    "data-application-id": "AI_PAINTING",
    "aria-label": "AI生图",
  });
  const overflow = el("button", { "aria-label": "工具", "aria-expanded": "false" });
  const select = (id: string, label: string): void => {
    selectedTool = { id, label };
    renderChip(chipHost);
  };
  writing.addEventListener("click", () => select("AI_WRITING", "专业写作"));
  painting.addEventListener("click", () => select("AI_PAINTING", "AI生图"));
  overflowPainting.addEventListener("click", () => {
    overflow.setAttribute("aria-expanded", "false");
    overflowMenu.remove();
    select("AI_PAINTING", "AI生图");
  });
  overflow.addEventListener("click", () => {
    const open = overflow.getAttribute("aria-expanded") === "true";
    overflow.setAttribute("aria-expanded", open ? "false" : "true");
    if (open) overflowMenu.remove();
    else toolbar.append(overflowMenu);
  });
  overflowMenu.append(overflowPainting);
  toolbar.append(writing, painting, overflow);
  const chipHost = el("div", {});
  document.body.append(toolbar, chipHost);
  return { toolbar, writing, painting, overflow, overflowMenu, overflowPainting, chipHost };
}

function createToolMemory(restoreCoordinator = createRestoreCoordinator()) {
  return createToolMemoryUtils({
    el,
    state: createEngineState(),
    triggerSendButton: (control) => {
      control.click();
      return true;
    },
    restoreCoordinator,
  });
}

describe("createToolPopupScope", () => {
  it("registers the popup named by aria-controls and owns its rows", () => {
    const container = el("div", { "data-new-input-control": "add-tools" });
    const trigger = el("button", {
      "data-new-input-control": "add-tools-trigger",
      "aria-expanded": "false",
      "aria-controls": "yuanbao-tools-menu",
    }, ["添加工具"]);
    const row = el("button", { role: "menuitemcheckbox" }, ["绘画"]);
    const popup = el("div", { id: "yuanbao-tools-menu", role: "menu" }, [row]);
    container.append(trigger);
    document.body.append(container, popup);
    const fixture = { trigger, menu: popup, row };
    const scope = createToolPopupScope();
    const resolved = scope.note(fixture.trigger, new Set<Element>());
    expect(resolved).toBe(fixture.menu);
    expect(scope.active(fixture.trigger)).toBe(fixture.menu);
    expect(scope.isInside(fixture.row)).toBe(true);
    expect(scope.isInside(document.body)).toBe(false);
  });

  it("does not claim unrelated menus as tool popups", () => {
    const foreign = el("div", { role: "menu" }, [el("button", {}, ["High"])]);
    document.body.append(foreign);
    const scope = createToolPopupScope();
    expect(scope.isInside(foreign.firstElementChild)).toBe(false);
  });

  it("skips popups that belong to the engine UI", () => {
    const shell = el("div", { className: "ai-turbo-code-bar" });
    const popup = el("div", { role: "menu" });
    shell.append(popup);
    document.body.append(shell);
    const scope = createToolPopupScope();
    expect(scope.snapshot().has(popup)).toBe(false);
  });
});

describe("tool selection memory", () => {
  it("records the selected application chip after a tool click", async () => {
    const fixture = installToolToolbar();
    const toolMemory = createToolMemory();
    window.addEventListener("click", toolMemory.handleToolClick, true);

    press(fixture.writing);
    await vi.advanceTimersByTimeAsync(200);

    expect(readToolRecord()?.applicationId).toBe("AI_WRITING");
    expect(readToolRecord()?.label).toBe("专业写作");
    window.removeEventListener("click", toolMemory.handleToolClick, true);
    toolMemory.teardown();
  });

  it("clears the record when the selected tool chip is removed", async () => {
    const fixture = installToolToolbar();
    selectedTool = { id: "AI_PAINTING", label: "AI生图" };
    renderChip(fixture.chipHost);
    writeToolRecord({
      key: "atomic-actions",
      controlLabel: "工具",
      applicationId: "AI_PAINTING",
      label: "AI生图",
      legacyLabels: ["AI生图"],
      ts: Date.now(),
    });
    const toolMemory = createToolMemory();
    window.addEventListener("click", toolMemory.handleToolClick, true);

    const remove = fixture.chipHost.querySelector("button");
    expect(remove).not.toBeNull();
    if (remove) press(remove);
    await vi.advanceTimersByTimeAsync(200);

    expect(readToolRecord()).toBeNull();
    window.removeEventListener("click", toolMemory.handleToolClick, true);
    toolMemory.teardown();
  });

  it("restores an inline tool and does not click an already selected chip", async () => {
    const fixture = installToolToolbar();
    const clicks = vi.fn();
    fixture.writing.addEventListener("click", clicks);
    selectedTool = { id: "AI_WRITING", label: "专业写作" };
    renderChip(fixture.chipHost);
    writeToolRecord({
      key: "atomic-actions",
      controlLabel: "工具",
      applicationId: "AI_WRITING",
      label: "专业写作",
      legacyLabels: ["专业写作"],
      ts: Date.now(),
    });
    const toolMemory = createToolMemory();
    const status = el("div", {});
    toolMemory.attachStatusNode(status);
    toolMemory.maybeRestore();
    await vi.advanceTimersByTimeAsync(500);

    expect(clicks).not.toHaveBeenCalled();
    expect(status.textContent).toContain("专业写作");
    toolMemory.teardown();
  });

  it("restores a tool through the overflow menu when it is not inline", async () => {
    const fixture = installToolToolbar();
    fixture.painting.remove();
    writeToolRecord({
      key: "atomic-actions",
      controlLabel: "工具",
      applicationId: "AI_PAINTING",
      label: "AI生图",
      legacyLabels: ["AI生图"],
      ts: Date.now(),
    });
    const toolMemory = createToolMemory();
    const status = el("div", {});
    toolMemory.attachStatusNode(status);
    toolMemory.maybeRestore();
    await vi.advanceTimersByTimeAsync(700);

    expect(selectedTool?.id).toBe("AI_PAINTING");
    expect(fixture.overflow.getAttribute("aria-expanded")).toBe("false");
    expect(status.textContent).toContain("已恢复 AI生图");
    toolMemory.teardown();
  });

  it("retries when the first click does not produce a chip", async () => {
    const fixture = installToolToolbar();
    let failedOnce = false;
    fixture.painting.addEventListener("click", (event) => {
      if (failedOnce) return;
      failedOnce = true;
      event.stopImmediatePropagation();
    }, true);
    writeToolRecord({
      key: "atomic-actions",
      controlLabel: "工具",
      applicationId: "AI_PAINTING",
      label: "AI生图",
      legacyLabels: ["AI生图"],
      ts: Date.now(),
    });
    const toolMemory = createToolMemory();
    const status = el("div", {});
    toolMemory.attachStatusNode(status);
    toolMemory.maybeRestore();
    await vi.advanceTimersByTimeAsync(2500);
    toolMemory.maybeRestore();
    await vi.advanceTimersByTimeAsync(1800);

    expect(failedOnce).toBe(true);
    expect(selectedTool?.id).toBe("AI_PAINTING");
    toolMemory.teardown();
  });

  it("falls back to the saved label for records written by older versions", async () => {
    installToolToolbar();
    writeToolRecord({
      key: "add-tools",
      controlLabel: "添加工具",
      applicationId: "",
      label: "AI生图",
      legacyLabels: ["AI生图"],
      ts: Date.now(),
    });
    const toolMemory = createToolMemory();
    toolMemory.maybeRestore();
    await vi.advanceTimersByTimeAsync(1600);
    expect(selectedTool?.id).toBe("AI_PAINTING");
    toolMemory.teardown();
  });
});

interface ReasoningFixture {
  button: HTMLButtonElement;
  clicks: ReturnType<typeof vi.fn>;
}

function installReasoningToggle(attrs: Record<string, string>): ReasoningFixture {
  const button = el("button", attrs, ["深度思考"]);
  const clicks = vi.fn();
  button.addEventListener("click", clicks);
  document.body.append(button);
  return { button, clicks };
}

function createReasoning(
  state = createEngineState(),
  restoreCoordinator = createRestoreCoordinator(),
  triggerSendButton: (control: HTMLElement) => boolean = () => true,
) {
  return createReasoningUtils({
    el,
    state,
    toolScope: createToolPopupScope(),
    withSelfMutation: <T>(task: () => T): T => task(),
    triggerSendButton,
    requestUpdate: () => undefined,
    markRestoredTurn: () => undefined,
    requestFullTurnSync: () => undefined,
    restoreCoordinator,
  });
}

function installChatGptComposer(): HTMLElement {
  const composer = el("div", { "data-chatgpt-composer": "true" });
  document.body.append(composer);
  return composer;
}

function makeChatGptToggle(composer: HTMLElement, on: boolean): HTMLButtonElement {
  const toggle = el("button", {
    "data-testid": "chatgpt-thinking-toggle",
    "aria-label": "Thinking",
    "aria-pressed": String(on),
  }, ["Thinking"]);
  composer.append(toggle);
  return toggle;
}

describe("reasoning toggle restore", () => {
  it.each(["same route", "new route"])("re-audits both ChatGPT records after a delayed reset on %s", async (route) => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const composer = installChatGptComposer();
    const toggle = makeChatGptToggle(composer, true);
    const clicks = vi.fn(() => toggle.setAttribute("aria-pressed", "true"));
    toggle.addEventListener("click", clicks);
    const effort = el("button", {
      "data-testid": "reasoning-menu", "aria-label": "Thinking effort",
      "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "effort-menu",
    }, ["Thinking effort High"]);
    Object.defineProperty(effort, "innerText", { get: () => effort.textContent ?? "" });
    const menu = el("div", { id: "effort-menu", role: "menu" });
    const high = el("button", { role: "menuitemradio", "aria-checked": "false" }, ["High"]);
    high.addEventListener("click", () => {
      high.setAttribute("aria-checked", "true");
      effort.textContent = "Thinking effort High";
      effort.setAttribute("aria-expanded", "false");
      menu.remove();
    });
    menu.append(high);
    effort.addEventListener("click", () => {
      effort.setAttribute("aria-expanded", "true");
      document.body.append(menu);
    });
    composer.append(effort);
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: true });
    writeReasoningRecord({ mode: "choice", key: "reasoning-menu", controlLabel: "Thinking effort", option: "High" });
    const reasoning = createReasoning();
    try {
      reasoning.scheduleReasoningRestore();
      await vi.advanceTimersByTimeAsync(100);
      if (route === "new route") {
        history.pushState(null, "", "/");
        reasoning.scheduleReasoningRestore();
      } else reasoning.noteConversationBoundary();
      await vi.advanceTimersByTimeAsync(800);
      toggle.setAttribute("aria-pressed", "false");
      await vi.advanceTimersByTimeAsync(1000);
      expect(toggle.getAttribute("aria-pressed")).toBe("true");
      effort.textContent = "Thinking effort Medium";
      await vi.advanceTimersByTimeAsync(1000);
      expect(effort.textContent).toBe("Thinking effort High");
      expect(clicks).toHaveBeenCalledTimes(1);
      expect(readReasoningRecord(undefined, "toggle")?.on).toBe(true);
    } finally {
      reasoning.teardown();
    }
  });

  it("keeps observing after a boundary restore finds no ChatGPT composer", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    makeChatGptToggle(composer, true);
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: true });
    const reasoning = createReasoning();
    try {
      reasoning.scheduleReasoningRestore();
      await vi.advanceTimersByTimeAsync(100);
      reasoning.noteConversationBoundary();
      composer.remove();
      await vi.advanceTimersByTimeAsync(1500);
      const replacement = makeChatGptToggle(installChatGptComposer(), false);
      replacement.addEventListener("click", () => replacement.setAttribute("aria-pressed", "true"));
      await vi.advanceTimersByTimeAsync(1000);
      expect(replacement.getAttribute("aria-pressed")).toBe("true");
    } finally {
      reasoning.teardown();
    }
  });

  it("does not let a boundary audit override subsequent user interaction", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    const toggle = makeChatGptToggle(composer, true);
    const clicks = vi.fn(() => toggle.setAttribute("aria-pressed", "true"));
    toggle.addEventListener("click", clicks);
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: true });
    const reasoning = createReasoning();
    try {
      reasoning.noteConversationBoundary();
      await vi.advanceTimersByTimeAsync(500);
      reasoning.handleRestoreInteraction({ target: composer, type: "pointerdown", isTrusted: true } as unknown as Event);
      toggle.setAttribute("aria-pressed", "false");
      await vi.advanceTimersByTimeAsync(2000);
      expect(clicks).not.toHaveBeenCalled();
      expect(toggle.getAttribute("aria-pressed")).toBe("false");
    } finally {
      reasoning.teardown();
    }
  });

  it.each([
    ["pointerdown", true], ["pointerdown", false],
    ["mousedown", true], ["mousedown", false],
    ["pointerup", true], ["pointerup", false],
    ["mouseup", true], ["mouseup", false],
  ] as const)("records ChatGPT state committed on %s before click capture: %s", async (type, on) => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const toggle = makeChatGptToggle(installChatGptComposer(), !on);
    toggle.addEventListener(type, () => toggle.setAttribute("aria-pressed", String(on)));
    const reasoning = createReasoning();
    const status = el("div");
    reasoning.attachStatusNode(status);
    window.addEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      clickLikeUser(toggle);
      await vi.advanceTimersByTimeAsync(1200);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on });
      expect(status.textContent).toContain(`Thinking（${on ? "开" : "关"}）`);
    } finally {
      window.removeEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it.each(["Enter", " "])("records ChatGPT state committed on activation key %s", async (key) => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const toggle = makeChatGptToggle(installChatGptComposer(), false);
    toggle.addEventListener("keydown", () => toggle.setAttribute("aria-pressed", "true"));
    const reasoning = createReasoning();
    window.addEventListener("keydown", reasoning.handleRestoreInteraction, true);
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      toggle.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      toggle.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on: true });
    } finally {
      window.removeEventListener("keydown", reasoning.handleRestoreInteraction, true);
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records the ChatGPT thinking button when its clicked child carries popup data-state", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const toggle = makeChatGptToggle(installChatGptComposer(), false);
    const label = el("span", { "data-state": "closed" }, ["Thinking"]);
    toggle.replaceChildren(label);
    toggle.addEventListener("click", () => toggle.setAttribute("aria-pressed", "true"));
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      label.click();
      await vi.advanceTimersByTimeAsync(1200);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({
        key: "chatgpt-thinking-toggle", on: true,
      });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it.each([true, false])("restores a recorded early ChatGPT toggle in a fresh engine on a new route: %s", async (on) => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    const toggle = makeChatGptToggle(composer, !on);
    const label = el("span", { "data-state": "closed" }, ["Thinking"]);
    toggle.replaceChildren(label);
    toggle.addEventListener("pointerdown", () => toggle.setAttribute("aria-pressed", String(on)));
    const recorder = createReasoning();
    window.addEventListener("pointerdown", recorder.handleRestoreInteraction, true);
    window.addEventListener("click", recorder.handleReasoningClick, true);
    try {
      clickLikeUser(label);
      await vi.advanceTimersByTimeAsync(0);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on });
    } finally {
      window.removeEventListener("pointerdown", recorder.handleRestoreInteraction, true);
      window.removeEventListener("click", recorder.handleReasoningClick, true);
      recorder.clearReasoningRestoreTimer();
    }
    history.pushState(null, "", "/c/next-session");
    composer.remove();
    const restoredToggle = makeChatGptToggle(installChatGptComposer(), !on);
    const clicks = vi.fn(() => restoredToggle.setAttribute("aria-pressed", String(on)));
    restoredToggle.addEventListener("click", clicks);
    const restorer = createReasoning();
    restorer.scheduleReasoningRestore();
    try {
      await vi.advanceTimersByTimeAsync(1000);
      expect(restoredToggle.getAttribute("aria-pressed")).toBe(String(on));
      expect(clicks).toHaveBeenCalledTimes(1);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on });
    } finally {
      restorer.clearReasoningRestoreTimer();
    }
  });

  it("does not record a ChatGPT toggle click whose state never commits", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const toggle = makeChatGptToggle(installChatGptComposer(), false);
    writeReasoningRecord({ mode: "toggle", label: "Thinking", on: true, ts: 10 });
    const reasoning = createReasoning();
    window.addEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      clickLikeUser(toggle);
      await vi.advanceTimersByTimeAsync(1500);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on: true, ts: 10 });
    } finally {
      window.removeEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("keeps ChatGPT popup open/closed state separate from the thinking toggle", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const trigger = el("button", {
      "aria-haspopup": "menu", "aria-expanded": "false", "data-state": "closed",
    }, ["Thinking effort"]);
    trigger.addEventListener("pointerdown", () => {
      trigger.setAttribute("aria-expanded", "true");
      trigger.setAttribute("data-state", "open");
    });
    installChatGptComposer().append(trigger);
    writeReasoningRecord({ mode: "toggle", label: "Thinking", on: true, ts: 10 });
    const reasoning = createReasoning();
    window.addEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      clickLikeUser(trigger);
      await vi.advanceTimersByTimeAsync(1500);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on: true, ts: 10 });
      expect(readReasoningRecord(undefined, "choice")).toBeNull();
    } finally {
      window.removeEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records a ChatGPT toggle after the native pointer event sequence", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const nativeComposer = el("div", { className: "relative w-full flex-col" });
    const inputColumn = el("div", {});
    const input = el("div", {
      id: "prompt-textarea",
      contenteditable: "true",
      role: "textbox",
    });
    const controlRail = el("div", {});
    const toggle = el("button", { "aria-pressed": "true" }, ["思考"]);
    toggle.addEventListener("click", () => toggle.setAttribute("aria-pressed", "false"));
    inputColumn.append(input);
    controlRail.append(toggle);
    nativeComposer.append(inputColumn, controlRail);
    document.body.append(nativeComposer);

    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    window.addEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
    try {
      clickLikeUser(toggle);
      await vi.advanceTimersByTimeAsync(0);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({
        mode: "toggle",
        label: "思考",
        on: false,
      });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      window.removeEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records and restores ChatGPT reasoning controls inside a native composer form", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const form = el("form", { "data-testid": "composer-form" });
    const input = el("div", {
      id: "prompt-textarea",
      contenteditable: "true",
      role: "textbox",
    });
    const toggle = el("button", {
      "data-testid": "thinking-toggle",
      "aria-label": "Thinking",
      "aria-pressed": "false",
    }, ["Thinking"]);
    const trigger = el("button", {
      "data-testid": "reasoning-menu",
      "aria-label": "Thinking effort",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": "reasoning-options",
    }, ["Thinking effort"]);
    const menu = el("div", { id: "reasoning-options", role: "menu" });
    const medium = el("button", { role: "menuitemradio", "aria-checked": "true" }, ["Medium"]);
    const high = el("button", { role: "menuitemradio", "aria-checked": "false" }, ["High"]);
    menu.append(medium, high);
    trigger.addEventListener("click", () => {
      trigger.setAttribute("aria-expanded", "true");
      document.body.append(menu);
    });
    high.addEventListener("click", () => {
      medium.setAttribute("aria-checked", "false");
      high.setAttribute("aria-checked", "true");
      trigger.setAttribute("aria-expanded", "false");
      menu.remove();
    });
    form.append(input, toggle, trigger);
    document.body.append(form);

    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      toggle.addEventListener("click", () => toggle.setAttribute("aria-pressed", "true"));
      writeReasoningRecord({ mode: "toggle", key: "thinking-toggle", label: "Thinking", on: true });
      writeReasoningRecord({ mode: "choice", key: "reasoning-menu", controlLabel: "Thinking effort", option: "High", path: [] });
      reasoning.scheduleReasoningRestore();
      await vi.advanceTimersByTimeAsync(400);

      expect(toggle.getAttribute("aria-pressed")).toBe("true");
      expect(high.getAttribute("aria-checked")).toBe("true");

      trigger.click();
      const next = el("button", { role: "menuitemradio", "aria-checked": "false" }, ["Low"]);
      menu.append(next);
      next.click();
      next.setAttribute("aria-checked", "true");
      high.setAttribute("aria-checked", "false");
      await vi.advanceTimersByTimeAsync(0);
      expect(readReasoningRecord(undefined, "choice")).toMatchObject({ option: "Low" });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it.each([true, false])("records a committed ChatGPT toggle change to %s independently of its choice", async (on) => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const composer = installChatGptComposer();
    const toggle = makeChatGptToggle(composer, !on);
    toggle.addEventListener("click", () => window.setTimeout(() => {
      toggle.setAttribute("aria-pressed", String(on));
    }, 120));
    writeReasoningRecord({ mode: "choice", key: "reasoning-menu", controlLabel: "Thinking effort", option: "High", ts: 10 });
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      toggle.click();
      expect(readReasoningRecord(undefined, "toggle")).toBeNull();
      await vi.advanceTimersByTimeAsync(320);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ mode: "toggle", on });
      expect(readReasoningRecord(undefined, "choice")).toMatchObject({ option: "High" });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records ChatGPT reasoning choices only after selection commits", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const composer = installChatGptComposer();
    const trigger = el("button", {
      id: "reasoning-trigger", "data-testid": "reasoning-menu", "aria-label": "Thinking effort",
      "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "reasoning-menu-panel",
    }, ["Thinking effort"]);
    const menu = el("div", { id: "reasoning-menu-panel", role: "menu" });
    const medium = el("button", { role: "menuitemradio", "aria-checked": "true" }, ["Medium"]);
    const high = el("button", { role: "menuitemradio", "aria-checked": "false" }, ["High"]);
    menu.append(medium, high);
    trigger.addEventListener("click", () => {
      trigger.setAttribute("aria-expanded", "true");
      document.body.append(menu);
    });
    let accepted = false;
    high.addEventListener("click", () => {
      if (accepted) high.setAttribute("aria-checked", "true");
      trigger.setAttribute("aria-expanded", "false");
      menu.remove();
    });
    composer.append(trigger);
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: false });
    writeReasoningRecord({ mode: "choice", key: "reasoning-menu", controlLabel: "Thinking effort", option: "Medium" });
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      trigger.click();
      high.click();
      await vi.runAllTimersAsync();
      expect(readReasoningRecord(undefined, "choice")).toMatchObject({ option: "Medium" });

      accepted = true;
      trigger.click();
      high.click();
      expect(readReasoningRecord(undefined, "choice")).toMatchObject({ option: "Medium" });
      await vi.runAllTimersAsync();
      expect(readReasoningRecord(undefined, "choice")).toMatchObject({
        mode: "choice", key: "reasoning-menu", option: "High", path: [],
      });
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on: false });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("restores both ChatGPT preferences on a new route through late menu rows without moving focus", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: true });
    writeReasoningRecord({ mode: "choice", key: "reasoning-menu", controlLabel: "Thinking effort", option: "High", path: [] });
    history.pushState(null, "", "/c/second");
    const composer = installChatGptComposer();
    const input = el("textarea");
    composer.append(input);
    input.focus();
    const toggle = makeChatGptToggle(composer, false);
    toggle.addEventListener("click", () => toggle.setAttribute("aria-pressed", "true"));
    const trigger = el("button", {
      id: "reasoning-trigger", "data-testid": "reasoning-menu", "aria-label": "Thinking effort",
      "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "reasoning-menu-panel",
    }, ["Thinking effort"]);
    const menu = el("div", { id: "reasoning-menu-panel", role: "menu" });
    const restored = { high: null as HTMLButtonElement | null };
    const medium = el("button", { role: "menuitemradio", "aria-checked": "true" }, ["Medium"]);
    menu.append(medium);
    trigger.addEventListener("click", () => {
      expect(toggle.getAttribute("aria-pressed")).toBe("true");
      trigger.setAttribute("aria-expanded", "true");
      document.body.append(menu);
      const mountFocus = new Event("focusScope.autoFocusOnMount", { cancelable: true });
      medium.dispatchEvent(mountFocus);
      expect(mountFocus.defaultPrevented).toBe(true);
      window.setTimeout(() => {
        restored.high = el("button", { role: "menuitemradio", "aria-checked": "false" }, ["High"]);
        menu.append(restored.high);
        restored.high.addEventListener("click", () => {
          restored.high?.setAttribute("aria-checked", "true");
          trigger.setAttribute("aria-expanded", "false");
          const unmountFocus = new Event("focusScope.autoFocusOnUnmount", { cancelable: true });
          medium.dispatchEvent(unmountFocus);
          expect(unmountFocus.defaultPrevented).toBe(true);
          menu.remove();
        });
      }, 200);
    });
    composer.append(trigger);
    const reasoning = createReasoning();
    reasoning.scheduleReasoningRestore();
    try {
      await vi.advanceTimersByTimeAsync(500);
      expect(toggle.getAttribute("aria-pressed")).toBe("true");
      expect(restored.high?.getAttribute("aria-checked")).toBe("true");
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(input);
    } finally {
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records a ChatGPT choice clicked in a menu the user opened after a SPA route change", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      reasoning.scheduleReasoningRestore();
      history.pushState(null, "", "/c/second");
      await vi.advanceTimersByTimeAsync(0);

      const composer = installChatGptComposer();
      const trigger = el("button", {
        id: "reasoning-trigger", "data-testid": "reasoning-menu", "aria-label": "Thinking effort",
        "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "reasoning-menu-panel",
      }, ["Thinking effort"]);
      const menu = el("div", { id: "reasoning-menu-panel", role: "menu" });
      const medium = el("button", { role: "menuitemradio", "aria-checked": "true" }, ["Medium"]);
      const high = el("button", { role: "menuitemradio", "aria-checked": "false" }, ["High"]);
      menu.append(medium, high);
      trigger.addEventListener("click", () => {
        trigger.setAttribute("aria-expanded", "true");
        document.body.append(menu);
      });
      high.addEventListener("click", () => {
        medium.setAttribute("aria-checked", "false");
        high.setAttribute("aria-checked", "true");
        trigger.setAttribute("aria-expanded", "false");
        menu.remove();
      });
      composer.append(trigger);
      trigger.click();
      high.click();
      expect(readReasoningRecord(undefined, "choice")).toBeNull();
      await vi.runAllTimersAsync();
      expect(readReasoningRecord(undefined, "choice")).toMatchObject({ option: "High", path: [] });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("waits for ChatGPT composer mutations without periodically querying the document", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const reasoning = createReasoning();
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: false });
    reasoning.scheduleReasoningRestore();
    try {
      await vi.advanceTimersByTimeAsync(50);
      const query = vi.spyOn(document, "querySelector");
      const queryAll = vi.spyOn(document, "querySelectorAll");
      document.body.append(el("article", {}, ["Unrelated conversation turn"]));
      await vi.advanceTimersByTimeAsync(3000);
      expect(query).not.toHaveBeenCalled();
      expect(queryAll).not.toHaveBeenCalled();

      const composer = installChatGptComposer();
      const toggle = makeChatGptToggle(composer, true);
      toggle.addEventListener("click", () => toggle.setAttribute("aria-pressed", "false"));
      await vi.advanceTimersByTimeAsync(50);
      expect(toggle.getAttribute("aria-pressed")).toBe("false");
    } finally {
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("cancels a pending restore when the user starts operating the ChatGPT page", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const reasoning = createReasoning();
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: true });
    reasoning.scheduleReasoningRestore();
    await vi.advanceTimersByTimeAsync(50);
    const composer = installChatGptComposer();
    const toggle = makeChatGptToggle(composer, false);
    const click = vi.fn(() => toggle.setAttribute("aria-pressed", "true"));
    toggle.addEventListener("click", click);
    const input = el("textarea");
    composer.append(input);
    input.focus();
    reasoning.handleRestoreInteraction({ isTrusted: true, target: input } as unknown as Event);
    await vi.runAllTimersAsync();
    expect(click).not.toHaveBeenCalled();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(input);
    reasoning.clearReasoningRestoreTimer();
  });

  it("stops recording and restoring ChatGPT preferences when reasoning memory is disabled", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const state = createEngineState();
    const reasoning = createReasoning(state);
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: false });
    const toggle = makeChatGptToggle(installChatGptComposer(), true);
    toggle.addEventListener("click", () => {
      toggle.setAttribute("aria-pressed", String(toggle.getAttribute("aria-pressed") !== "true"));
    });
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      reasoning.scheduleReasoningRestore();
      state.rememberReasoning = false;
      reasoning.scheduleReasoningRestore();
      await vi.runAllTimersAsync();
      expect(toggle.getAttribute("aria-pressed")).toBe("true");

      toggle.click();
      toggle.click();
      await vi.runAllTimersAsync();
      expect(toggle.getAttribute("aria-pressed")).toBe("true");
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on: false });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it.each([
    [false, 180],
    [true, 180],
    [false, 900],
    [true, 900],
  ])("records an asynchronously committed thinking state from %s after %s ms", async (initial, delay) => {
    const fixture = installReasoningToggle({
      "data-testid": "thinking-toggle",
      "aria-pressed": String(initial),
    });
    fixture.button.addEventListener("click", () => {
      window.setTimeout(() => {
        fixture.button.setAttribute("aria-pressed", String(!initial));
      }, Number(delay));
    });
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      writeReasoningRecord({ mode: "toggle", label: "深度思考", on: Boolean(initial) });
      reasoning.scheduleReasoningRestore();
      fixture.button.click();
      await vi.advanceTimersByTimeAsync(1500);
      expect(readReasoningRecord()).toMatchObject({
        mode: "toggle",
        key: "thinking-toggle",
        label: "深度思考",
        on: !initial,
      });
      const freshPage = installReasoningToggle({
        "data-testid": "thinking-toggle",
        "aria-pressed": String(initial),
      });
      fixture.button.remove();
      freshPage.button.addEventListener("click", () => {
        freshPage.button.setAttribute("aria-pressed", String(!initial));
      });
      const restored = createReasoning();
      restored.scheduleReasoningRestore();
      await vi.advanceTimersByTimeAsync(1500);
      expect(freshPage.button.getAttribute("aria-pressed")).toBe(String(!initial));
      expect(freshPage.clicks).toHaveBeenCalledTimes(1);
      restored.clearReasoningRestoreTimer();
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records the replacement control after a thinking click rebuilds the composer", async () => {
    const fixture = installReasoningToggle({ "data-testid": "thinking-toggle", "aria-pressed": "false" });
    fixture.button.addEventListener("click", () => {
      const replacement = fixture.button.cloneNode(true) as HTMLButtonElement;
      replacement.setAttribute("aria-pressed", "true");
      fixture.button.replaceWith(replacement);
    });
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      fixture.button.click();
      await vi.advanceTimersByTimeAsync(1500);
      expect(readReasoningRecord()).toMatchObject({ mode: "toggle", on: true });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("restores the saved toggle rather than the first reasoning control", () => {
    const unrelated = installReasoningToggle({ "aria-pressed": "false" });
    unrelated.button.textContent = "Reasoning level";
    const thinking = installReasoningToggle({ "data-testid": "thinking-toggle", "aria-pressed": "false" });
    writeReasoningRecord({ mode: "toggle", key: "thinking-toggle", label: "深度思考", on: true });
    const reasoning = createReasoning();
    reasoning.applyReasoningMemory();
    expect(thinking.clicks).toHaveBeenCalledTimes(1);
    expect(unrelated.clicks).not.toHaveBeenCalled();
    reasoning.clearReasoningRestoreTimer();
  });

  it.each(["true", "false"])("records aria-selected=%s even when a popup has a closed data-state", async (selected) => {
    const fixture = installReasoningToggle({ "aria-selected": selected, "data-state": "closed" });
    const reasoning = createReasoning();
    reasoning.handleReasoningClick(press(fixture.button));
    await vi.advanceTimersByTimeAsync(1500);
    expect(readReasoningRecord()).toMatchObject({ mode: "toggle", on: selected === "true" });
    reasoning.clearReasoningRestoreTimer();
  });

  it("does not record a navigation trigger as a reasoning choice", async () => {
    const sidebar = el("aside", { id: "chatgpt-sidebar" }, ["Your chats"]);
    const trigger = el("button", {
      "aria-expanded": "false",
      "aria-controls": "chatgpt-sidebar",
    }, ["Open navigation"]);
    trigger.addEventListener("click", () => {
      trigger.textContent = "Close navigation";
      trigger.setAttribute("aria-expanded", "true");
    });
    document.body.append(trigger, sidebar);
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    trigger.click();
    await vi.advanceTimersByTimeAsync(3000);
    expect(readReasoningRecord()).toBeNull();
    window.removeEventListener("click", reasoning.handleReasoningClick, true);
    reasoning.clearReasoningRestoreTimer();
  });

  it("does not restore a legacy navigation trigger record", () => {
    const sidebar = el("aside", { id: "chatgpt-sidebar" }, ["Your chats"]);
    const trigger = el("button", {
      "aria-expanded": "false",
      "aria-controls": "chatgpt-sidebar",
      "data-testid": "sidebar-toggle",
    }, ["Open navigation"]);
    const clicks = vi.fn();
    trigger.addEventListener("click", clicks);
    document.body.append(trigger, sidebar);
    writeReasoningRecord({
      mode: "choice",
      key: "sidebar-toggle",
      controlLabel: "Open navigation",
      option: "Close navigation",
    });
    const reasoning = createReasoning();
    reasoning.applyReasoningMemory();
    expect(clicks).not.toHaveBeenCalled();
    reasoning.clearReasoningRestoreTimer();
  });

  it("continues recording a thinking toggle when the sidebar is present", async () => {
    document.body.append(el("aside", { className: "app-shell-left-panel" }));
    const fixture = installReasoningToggle({ "aria-pressed": "true" });
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    fixture.button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(readReasoningRecord()).toMatchObject({
      mode: "toggle",
      label: "深度思考",
      on: true,
    });
    window.removeEventListener("click", reasoning.handleReasoningClick, true);
    reasoning.clearReasoningRestoreTimer();
  });

  it("records the ChatGPT thinking toggle inside the main column whose class names a sidebar CSS variable", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const main = el("main", {
      className:
        "relative isolate flex min-h-0 flex-1 flex-col border-l " +
        "[--thread-floating-content-top-inset:calc(var(--spacing)*2)] " +
        "[--sidebar-width:260px]",
    });
    const composer = installChatGptComposer();
    const toggle = makeChatGptToggle(composer, false);
    toggle.addEventListener("click", () => toggle.setAttribute("aria-pressed", "true"));
    main.append(composer);
    document.body.append(main);
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    window.addEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
    try {
      clickLikeUser(toggle);
      await vi.advanceTimersByTimeAsync(1200);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({ on: true });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      window.removeEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records the real ChatGPT thinking button shape: aria-pressed plus data-state", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    const input = el("div", {
      id: "prompt-textarea",
      contenteditable: "true",
      role: "textbox",
    });
    const toggle = el("button", {
      type: "button",
      "aria-pressed": "false",
      "data-state": "closed",
    }, ["思考"]);
    toggle.addEventListener("click", () => {
      const on = toggle.getAttribute("aria-pressed") !== "true";
      toggle.setAttribute("aria-pressed", String(on));
      toggle.setAttribute("data-state", on ? "open" : "closed");
    });
    composer.append(input, toggle);
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    window.addEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
    try {
      clickLikeUser(toggle);
      await vi.advanceTimersByTimeAsync(1200);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({
        label: "思考",
        on: true,
      });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      window.removeEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records a native checkbox clicked through its wrapping label", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    const input = el("input", { type: "checkbox" });
    const label = el("label", {}, ["思考"]);
    label.append(input);
    composer.append(label);
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      label.click();
      await vi.advanceTimersByTimeAsync(1200);
      expect(input.checked).toBe(true);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({
        label: "思考",
        on: true,
      });
      label.click();
      await vi.advanceTimersByTimeAsync(1200);
      expect(input.checked).toBe(false);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({
        label: "思考",
        on: false,
      });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("records a native checkbox clicked through a label linked by for", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    const input = el("input", { type: "checkbox", id: "thinking-input" });
    const label = el("label", { for: "thinking-input" }, ["思考"]);
    composer.append(input, label);
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    try {
      label.click();
      await vi.advanceTimersByTimeAsync(1200);
      expect(input.checked).toBe(true);
      expect(readReasoningRecord(undefined, "toggle")).toMatchObject({
        label: "思考",
        on: true,
      });
    } finally {
      window.removeEventListener("click", reasoning.handleReasoningClick, true);
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("restores a saved toggle into a native checkbox", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    const input = el("input", { type: "checkbox" });
    const label = el("label", {}, ["思考"]);
    label.append(input);
    composer.append(label);
    writeReasoningRecord({ mode: "toggle", key: "思考", label: "思考", on: true, ts: 10 });
    const reasoning = createReasoning();
    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1000);
    expect(input.checked).toBe(true);
    reasoning.clearReasoningRestoreTimer();
  });

  it("explains a saved record that has no matching control on this page", () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    installChatGptComposer();
    writeReasoningRecord({ mode: "toggle", key: "Thinking", label: "Thinking", on: true, ts: 10 });
    const status = el("div", {});
    const reasoning = createReasoning();
    reasoning.attachStatusNode(status);
    reasoning.applyReasoningMemory();
    expect(status.textContent).toContain("Thinking");
    expect(status.textContent).toContain("没找到");
    reasoning.clearReasoningRestoreTimer();
  });

  it("does not claim a restore when the target control ignores the click", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    const toggle = makeChatGptToggle(composer, false);
    const status = el("div", {});
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: true, ts: 10 });
    const reasoning = createReasoning();
    reasoning.attachStatusNode(status);
    reasoning.scheduleReasoningRestore();
    try {
      await vi.advanceTimersByTimeAsync(1000);
      expect(toggle.getAttribute("aria-pressed")).toBe("false");
      expect(status.textContent).not.toContain("已还原");
      expect(status.textContent).toContain("未能确认");
    } finally {
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("waits for a late-mounted control without polling once the composer exists", async () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/c/first" });
    const composer = installChatGptComposer();
    writeReasoningRecord({ mode: "toggle", key: "chatgpt-thinking-toggle", label: "Thinking", on: true, ts: 10 });
    const reasoning = createReasoning();
    reasoning.scheduleReasoningRestore();
    try {
      await vi.advanceTimersByTimeAsync(50);
      const query = vi.spyOn(document, "querySelector");
      const queryAll = vi.spyOn(document, "querySelectorAll");
      await vi.advanceTimersByTimeAsync(3000);
      expect(query).not.toHaveBeenCalled();
      expect(queryAll).not.toHaveBeenCalled();

      const toggle = makeChatGptToggle(composer, false);
      toggle.addEventListener("click", () => toggle.setAttribute("aria-pressed", "true"));
      await vi.advanceTimersByTimeAsync(1000);
      expect(toggle.getAttribute("aria-pressed")).toBe("true");
    } finally {
      reasoning.clearReasoningRestoreTimer();
    }
  });

  it("renders a read-only diagnostics snapshot of the current page", () => {
    jsdom.reconfigure({ url: "https://chatgpt.com/" });
    const composer = installChatGptComposer();
    makeChatGptToggle(composer, true);
    writeReasoningRecord({ mode: "toggle", key: "Thinking", label: "Thinking", on: true, ts: 10 });
    const diagnostics = el("div", {});
    const reasoning = createReasoning();
    reasoning.attachDiagnosticsNode(diagnostics);
    const lines = Array.from(diagnostics.children, (node) => node.textContent);
    expect(lines.some((line) => line?.includes("平台：ChatGPT"))).toBe(true);
    expect(lines.some((line) => line?.includes("输入区：已定位"))).toBe(true);
    expect(lines.some((line) => line?.includes("可识别控件：1"))).toBe(true);
    expect(lines.some((line) => line?.includes("已存记录：Thinking：开"))).toBe(true);
    expect(diagnostics.querySelector("button, input")).toBeNull();
    reasoning.clearReasoningRestoreTimer();
  });

  it("continues recording a selected reasoning level", async () => {
    const trigger = el("button", { "aria-haspopup": "menu" }, ["Reasoning level"]);
    const menu = el("div", { role: "menu" });
    const option = el("button", { role: "menuitemradio", "aria-checked": "true" }, ["High"]);
    Object.defineProperty(option, "innerText", { value: "High" });
    menu.append(option);
    trigger.addEventListener("click", () => document.body.append(menu));
    document.body.append(trigger);
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    trigger.click();
    option.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(readReasoningRecord()).toMatchObject({
      mode: "choice",
      option: "High",
    });
    window.removeEventListener("click", reasoning.handleReasoningClick, true);
    reasoning.clearReasoningRestoreTimer();
  });

  it("does not read popup open state as a toggle value", async () => {
    const fixture = installReasoningToggle({ "aria-expanded": "true", "data-state": "open" });
    const reasoning = createReasoning();
    reasoning.handleReasoningClick(press(fixture.button));
    await vi.advanceTimersByTimeAsync(0);
    expect(readReasoningRecord()).toBeNull();
    reasoning.clearReasoningRestoreTimer();
  });

  it("ignores data-state that only describes a closed popup", async () => {
    const fixture = installReasoningToggle({ "data-state": "closed" });
    const reasoning = createReasoning();
    reasoning.handleReasoningClick(press(fixture.button));
    await vi.advanceTimersByTimeAsync(0);
    expect(readReasoningRecord()).toBeNull();
    reasoning.clearReasoningRestoreTimer();
  });

  it("corrects a mismatched toggle once and stops retrying", async () => {
    const fixture = installReasoningToggle({ "aria-pressed": "false" });
    window.localStorage.setItem(
      "ai_turbo_reasoning_memory",
      JSON.stringify({ [location.hostname]: { mode: "toggle", label: "深度思考", on: true } }),
    );
    const reasoning = createReasoning();
    reasoning.applyReasoningMemory();
    expect(fixture.clicks).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    reasoning.applyReasoningMemory();
    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fixture.clicks).toHaveBeenCalledTimes(1);
    reasoning.clearReasoningRestoreTimer();
  });
});

const YUANBAO_MODES = ["快速回答", "深度思考", "专家模式"] as const;
const YUANBAO_MODELS = ["Hy4 preview", "Hy3", "DeepSeek"] as const;

interface YuanbaoFixture {
  trigger: HTMLButtonElement;
  label: HTMLElement;
  clicks: string[];
  modelMenu: () => HTMLElement | null;
  mainMenu: () => HTMLElement | null;
  selectMode: (mode: string) => void;
  resetMode: (mode: string) => void;
}

function installYuanbaoSelector(
  initialModel: string = "Hy3",
  initialMode: string = "快速回答",
): YuanbaoFixture {
  let model = initialModel;
  let mode = initialMode;
  let main: HTMLElement | null = null;
  let submenu: HTMLElement | null = null;
  let modelValue: HTMLElement | null = null;
  const modeRows = new Map<string, HTMLElement>();
  const clicks: string[] = [];
  const trigger = el(
    "button",
    {
      "data-thinking-mode-switcher-trigger": "true",
      "aria-label": "切换模型",
      "aria-expanded": "false",
    },
  );
  const label = el("span", { "data-input-label": "model" }, [initialMode]);
  trigger.append(label);

  const closeSubmenu = (): void => {
    submenu?.remove();
    submenu = null;
  };

  const closeMain = (): void => {
    closeSubmenu();
    main?.remove();
    main = null;
    trigger.setAttribute("aria-expanded", "false");
  };

  const applyMode = (next: string, closeAfter: boolean): void => {
    mode = next;
    label.textContent = next;
    for (const [name, row] of modeRows) {
      row.setAttribute("aria-checked", name === next ? "true" : "false");
    }
    if (closeAfter) closeMain();
  };

  const buildModelMenu = (): void => {
    closeSubmenu();
    const menu = el("div", { role: "menu", "aria-label": "模型列表" });
    for (const name of YUANBAO_MODELS) {
      const row = el(
        "button",
        {
          role: "menuitemradio",
          "aria-checked": name === model ? "true" : "false",
        },
        [name],
      );
      row.addEventListener("click", () => {
        clicks.push(`model:${name}`);
        model = name;
        if (modelValue) modelValue.textContent = name;
        if (name === "Hy4 preview") applyMode("专家模式", false);
        closeSubmenu();
      });
      menu.append(row);
    }
    submenu = menu;
    document.body.append(menu);
  };

  const buildMain = (): void => {
    const menu = el("div", { role: "menu" });
    const modelRow = el("button", { role: "menuitem", "aria-label": "选择模型" });
    modelRow.append(el("span", {}, ["模型"]));
    modelValue = el("span", {}, [model]);
    modelRow.append(modelValue);
    // The live page reveals the model list from pointer movement only; a
    // click on the parent row leaves the picker on that row.
    modelRow.addEventListener("mousemove", () => {
      if (submenu) return;
      clicks.push("hover-model-row");
      buildModelMenu();
    });
    modelRow.addEventListener("click", () => {
      clicks.push("click-model-row");
    });
    menu.append(modelRow);
    modeRows.clear();
    for (const name of YUANBAO_MODES) {
      const row = el(
        "button",
        {
          role: "menuitemradio",
          "aria-checked": name === mode ? "true" : "false",
        },
        [name],
      );
      row.addEventListener("click", () => {
        clicks.push(`mode:${name}`);
        applyMode(name, true);
      });
      modeRows.set(name, row);
      menu.append(row);
    }
    main = menu;
    trigger.setAttribute("aria-expanded", "true");
    document.body.append(menu);
  };

  trigger.addEventListener("click", () => {
    if (main) {
      clicks.push("toggle:close");
      closeMain();
      return;
    }
    clicks.push("toggle:open");
    buildMain();
  });

  document.body.append(trigger);
  return {
    trigger,
    label,
    clicks,
    modelMenu: () =>
      document.querySelector<HTMLElement>("[role='menu'][aria-label='模型列表']"),
    mainMenu: () =>
      document.querySelector<HTMLElement>("div[role='menu']:not([aria-label='模型列表'])"),
    selectMode: (next: string) => {
      const row = modeRows.get(next);
      if (row) row.click();
    },
    resetMode: (next: string) => {
      // The site resets the conversation itself: the mode goes back to its
      // default without the picker being used, so rows and the label change
      // together.
      applyMode(next, false);
    },
  };
}

function yuanbaoRow(menu: HTMLElement, text: string): HTMLElement {
  const row =
    menu.querySelector<HTMLElement>(`[aria-label='${text}']`) ??
    Array.from(menu.querySelectorAll<HTMLElement>("[role='menuitemradio']")).find(
      (node) => node.textContent?.trim() === text,
    );
  if (!row) throw new Error(`missing Yuanbao row: ${text}`);
  return row;
}

describe("yuanbao model and mode memory", () => {
  it("ignores malformed choices and isolates persisted choices by scope", () => {
    window.localStorage.setItem(STORAGE_KEY_RESTORE_CHOICE, "{");
    expect(readRestoreChoice()).toBeNull();
    window.localStorage.setItem(STORAGE_KEY_RESTORE_CHOICE, JSON.stringify({
      "example.test": "invalid",
    }));
    expect(canRestoreChoice("tools")).toBe(true);
    writeRestoreChoice("tools");
    jsdom.reconfigure({ url: "https://example.test/u/1/" });
    expect(readRestoreChoice()).toBe("tools");
    writeRestoreChoice("reasoning");
    expect(canRestoreChoice("tools")).toBe(false);
    jsdom.reconfigure({ url: "https://example.test/u/2/" });
    expect(readRestoreChoice()).toBeNull();
    jsdom.reconfigure({ url: "https://example.test/u/1/" });
    expect(readRestoreChoice()).toBe("reasoning");
  });

  it("does not turn synthetic tool or mode clicks into the last manual choice", async () => {
    jsdom.reconfigure({ url: "https://yuanbao.tencent.com/chat/" });
    const fixture = installYuanbaoSelector();
    const toolbar = installToolToolbar();
    const coordinator = createRestoreCoordinator();
    const reasoning = createReasoning(createEngineState(), coordinator);
    const tools = createToolMemory(coordinator);
    tools.handleToolClick(press(toolbar.painting));
    reasoning.handleReasoningClick(press(fixture.trigger));
    reasoning.handleReasoningClick(press(yuanbaoRow(fixture.mainMenu()!, "深度思考")));
    await vi.advanceTimersByTimeAsync(1500);
    expect(readRestoreChoice()).toBeNull();
    reasoning.teardown();
    tools.teardown();
  });

  it("keeps manual tool removal across reinitialization without reviving old reasoning", async () => {
    jsdom.reconfigure({ url: "https://yuanbao.tencent.com/chat/" });
    const toolbar = installToolToolbar();
    writeYuanbaoSelectionRecord({ mode: "深度思考", ts: Date.now() });
    const tools = createToolMemory();
    manualClick(toolbar.painting, tools.handleToolClick);
    await vi.advanceTimersByTimeAsync(1500);
    manualClick(toolbar.chipHost.querySelector<HTMLButtonElement>("button")!, tools.handleToolClick);
    await vi.advanceTimersByTimeAsync(1500);
    expect(readToolRecord()).toBeNull();
    tools.teardown();
    document.body.replaceChildren();
    const fixture = installYuanbaoSelector();
    installToolToolbar();
    const coordinator = createRestoreCoordinator();
    const reasoning = createReasoning(createEngineState(), coordinator);
    const reloadedTools = createToolMemory(coordinator);
    reasoning.scheduleReasoningRestore();
    reloadedTools.scheduleRestore();
    await vi.advanceTimersByTimeAsync(2500);
    expect(selectedTool).toBeNull();
    expect(fixture.clicks).toEqual([]);
    expect(readRestoreChoice()).toBe("tools");
    reasoning.teardown();
    reloadedTools.teardown();
  });

  it("leaves reasoning controls outside the model picker on the generic path", async () => {
    const fixture = installYuanbaoSelector();
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    const toggle = installReasoningToggle({ "aria-pressed": "true" });

    reasoning.handleReasoningClick(press(toggle.button));
    await vi.advanceTimersByTimeAsync(0);

    expect(readReasoningRecord()).toMatchObject({
      mode: "toggle",
      label: "深度思考",
      on: true,
    });
    expect(readYuanbaoSelectionRecord()).toBeNull();
    expect(fixture.clicks).toEqual([]);
    window.removeEventListener("click", reasoning.handleReasoningClick, true);
    reasoning.clearReasoningRestoreTimer();
  });

  it("records model and mode without overwriting each other", async () => {
    const fixture = installYuanbaoSelector();
    const reasoning = createReasoning();
    window.addEventListener("click", reasoning.handleReasoningClick, true);

    press(fixture.trigger);
    fixture.selectMode("深度思考");
    await vi.advanceTimersByTimeAsync(1000);
    expect(readYuanbaoSelectionRecord()).toMatchObject({
      model: "Hy3",
      mode: "深度思考",
    });

    press(fixture.trigger);
    const main = fixture.mainMenu();
    expect(main).not.toBeNull();
    if (main) hover(yuanbaoRow(main, "选择模型"));
    const modelMenu = fixture.modelMenu();
    expect(modelMenu).not.toBeNull();
    if (modelMenu) press(yuanbaoRow(modelMenu, "DeepSeek"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(readYuanbaoSelectionRecord()).toMatchObject({
      model: "DeepSeek",
      mode: "深度思考",
    });

    fixture.selectMode("快速回答");
    await vi.advanceTimersByTimeAsync(1000);
    expect(readYuanbaoSelectionRecord()).toMatchObject({
      model: "DeepSeek",
      mode: "快速回答",
    });
    window.removeEventListener("click", reasoning.handleReasoningClick, true);
    reasoning.clearReasoningRestoreTimer();
  });

  it.each([
    ["Hy4 preview", "专家模式", "Hy3", "快速回答"],
    ["DeepSeek", "深度思考", "Hy3", "快速回答"],
    ["Hy3", "快速回答", "DeepSeek", "深度思考"],
  ])(
    "restores model %s before mode %s and closes the panel",
    async (model, mode, initialModel, initialMode) => {
    const fixture = installYuanbaoSelector(initialModel, initialMode);
    const coordinator = createRestoreCoordinator();
    writeYuanbaoSelectionRecord({ model, mode, ts: Date.now() });
    const reasoning = createReasoning(createEngineState(), coordinator);

    reasoning.applyReasoningMemory();
    expect(coordinator.activeOwner()).toBe("reasoning");
    await vi.advanceTimersByTimeAsync(1500);

    const selectedModel = fixture.clicks.findIndex((entry) => entry.startsWith("model:"));
    const selectedMode = fixture.clicks.findIndex((entry) => entry.startsWith("mode:"));
    expect(selectedModel).toBeGreaterThanOrEqual(0);
    if (selectedMode >= 0) expect(selectedMode).toBeGreaterThan(selectedModel);
    expect(fixture.label.textContent).toBe(mode);
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.mainMenu()).toBeNull();
    expect(fixture.modelMenu()).toBeNull();
    expect(coordinator.isPending("reasoning")).toBe(false);
    expect(coordinator.activeOwner()).toBeNull();
    reasoning.clearReasoningRestoreTimer();
    },
  );

  it("opens the model submenu from pointer movement alone", async () => {
    const fixture = installYuanbaoSelector("Hy3", "快速回答");
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "快速回答",
      ts: Date.now(),
    });
    const reasoning = createReasoning();

    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1500);

    expect(fixture.clicks).toContain("hover-model-row");
    expect(fixture.clicks).not.toContain("click-model-row");
    expect(fixture.clicks).toContain("model:DeepSeek");
    reasoning.clearReasoningRestoreTimer();
  });

  it("keeps the panel closed when a restore is requested again", async () => {
    const fixture = installYuanbaoSelector("Hy3", "快速回答");
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const reasoning = createReasoning();

    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1500);
    const settledClicks = fixture.clicks.length;
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");

    // Yuanbao pushes a history entry while it applies a model, and the SPA
    // history patch answers that with another restore request.
    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1500);

    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.mainMenu()).toBeNull();
    expect(fixture.modelMenu()).toBeNull();
    expect(fixture.clicks).toHaveLength(settledClicks);
    reasoning.clearReasoningRestoreTimer();
  });

  it("restores again after an in-place new chat resets the selector", async () => {
    const fixture = installYuanbaoSelector("Hy3", "快速回答");
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const reasoning = createReasoning();

    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1500);
    expect(fixture.label.textContent).toBe("深度思考");
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");

    // The site's own new-chat control resets the conversation in place: same
    // URL, same trigger element, but the switcher goes back to its default.
    reasoning.noteConversationBoundary();
    fixture.resetMode("快速回答");
    await vi.advanceTimersByTimeAsync(3000);

    expect(fixture.label.textContent).toBe("深度思考");
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.mainMenu()).toBeNull();
    expect(fixture.modelMenu()).toBeNull();
    reasoning.clearReasoningRestoreTimer();
  });

  it("does not reopen the picker when nothing drifted after a new chat", async () => {
    const fixture = installYuanbaoSelector("Hy3", "快速回答");
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const reasoning = createReasoning();

    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1500);
    const settledClicks = fixture.clicks.length;

    reasoning.noteConversationBoundary();
    await vi.advanceTimersByTimeAsync(3000);

    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.clicks).toHaveLength(settledClicks);
    reasoning.clearReasoningRestoreTimer();
  });

  it("checks the boundary after a settle delay instead of reacting in place", async () => {
    const fixture = installYuanbaoSelector("Hy3", "快速回答");
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const reasoning = createReasoning();

    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1500);
    const settledClicks = fixture.clicks.length;

    reasoning.noteConversationBoundary();
    fixture.resetMode("快速回答");
    // The reset is observed, but the check is booked for later: nothing is
    // read or pressed inside the site's mutation.
    expect(fixture.clicks).toHaveLength(settledClicks);

    await vi.advanceTimersByTimeAsync(3000);
    expect(fixture.label.textContent).toBe("深度思考");
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    reasoning.clearReasoningRestoreTimer();
  });

  it("migrates a legacy reasoning record into the selection record", async () => {
    const fixture = installYuanbaoSelector("Hy3", "快速回答");
    writeReasoningRecord({
      mode: "choice",
      key: "切换模型",
      controlLabel: "快速回答",
      option: "DeepSeek",
      ts: Date.now(),
    });
    const reasoning = createReasoning();

    reasoning.applyReasoningMemory();
    await vi.advanceTimersByTimeAsync(1500);

    expect(readYuanbaoSelectionRecord()).toMatchObject({
      model: "DeepSeek",
      mode: "快速回答",
    });
    expect(fixture.clicks).toContain("model:DeepSeek");
    reasoning.clearReasoningRestoreTimer();
  });

  it("stops an incompatible Hy4 and quick-answer pair without opening the menu", async () => {
    const fixture = installYuanbaoSelector();
    const coordinator = createRestoreCoordinator();
    writeYuanbaoSelectionRecord({
      model: "Hy4 preview",
      mode: "快速回答",
      ts: Date.now(),
    });
    const status = el("div", {});
    const reasoning = createReasoning(createEngineState(), coordinator);
    reasoning.attachStatusNode(status);

    reasoning.applyReasoningMemory();

    expect(fixture.clicks).toEqual([]);
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    expect(coordinator.isPending("reasoning")).toBe(false);
    expect(status.textContent).toContain("不兼容");
    reasoning.clearReasoningRestoreTimer();
  });

  it("keeps a saved tool waiting until Yuanbao reasoning restoration ends", async () => {
    const fixture = installYuanbaoSelector();
    installToolToolbar();
    writeToolRecord({
      key: "atomic-actions",
      controlLabel: "工具",
      applicationId: "AI_PAINTING",
      label: "AI生图",
      legacyLabels: ["AI生图"],
      ts: Date.now(),
    });
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const coordinator = createRestoreCoordinator();
    const reasoning = createReasoning(createEngineState(), coordinator);
    const toolMemory = createToolMemory(coordinator);

    reasoning.applyReasoningMemory();
    toolMemory.maybeRestore();
    expect(selectedTool).toBeNull();
    await vi.advanceTimersByTimeAsync(1500);
    expect(fixture.label.textContent).toBe("深度思考");
    expect(coordinator.isPending("reasoning")).toBe(false);

    toolMemory.maybeRestore();
    await vi.advanceTimersByTimeAsync(700);
    expect(selectedTool?.id).toBe("AI_PAINTING");
    reasoning.clearReasoningRestoreTimer();
    toolMemory.teardown();
  });

  it("keeps the latest manual reasoning choice after tool restoration has started", async () => {
    jsdom.reconfigure({ url: "https://yuanbao.tencent.com/chat/" });
    const fixture = installYuanbaoSelector();
    const toolbar = installToolToolbar();
    toolbar.painting.remove();
    writeToolRecord({
      key: "atomic-actions",
      controlLabel: "工具",
      applicationId: "AI_PAINTING",
      label: "AI生图",
      legacyLabels: ["AI生图"],
      ts: Date.now(),
    });
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const coordinator = createRestoreCoordinator();
    const reasoning = createReasoning(createEngineState(), coordinator);
    const toolMemory = createToolMemory(coordinator);

    toolMemory.maybeRestore();
    expect(coordinator.activeOwner()).toBe("tools");
    expect(toolbar.overflow.getAttribute("aria-expanded")).toBe("true");

    manualClick(fixture.trigger, reasoning.handleReasoningClick);
    expect(readRestoreChoice()).toBeNull();
    manualClick(yuanbaoRow(fixture.mainMenu()!, "快速回答"), reasoning.handleReasoningClick);
    expect(readRestoreChoice()).toBe("reasoning");
    expect(coordinator.activeOwner()).toBeNull();
    expect(toolbar.overflow.getAttribute("aria-expanded")).toBe("false");
    expect(toolbar.overflowMenu.isConnected).toBe(false);
    await vi.advanceTimersByTimeAsync(1500);

    expect(fixture.label.textContent).toBe("快速回答");
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    expect(toolbar.overflowPainting.isConnected).toBe(false);
    expect(coordinator.activeOwner()).toBeNull();
    reasoning.teardown();
    toolMemory.teardown();

    document.body.replaceChildren();
    const reloadedFixture = installYuanbaoSelector("Hy3", "深度思考");
    installToolToolbar();
    const reloadedCoordinator = createRestoreCoordinator();
    const reloadedReasoning = createReasoning(createEngineState(), reloadedCoordinator);
    const reloadedTools = createToolMemory(reloadedCoordinator);
    reloadedTools.scheduleRestore();
    reloadedReasoning.scheduleReasoningRestore();
    await vi.advanceTimersByTimeAsync(2500);
    expect(reloadedFixture.label.textContent).toBe("快速回答");
    expect(selectedTool).toBeNull();
    expect(readRestoreChoice()).toBe("reasoning");
    reloadedReasoning.teardown();
    reloadedTools.teardown();
  });

  it("cancels a pending reasoning restore when the user chooses a tool", async () => {
    jsdom.reconfigure({ url: "https://yuanbao.tencent.com/chat/" });
    const fixture = installYuanbaoSelector();
    const toolbar = installToolToolbar();
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const coordinator = createRestoreCoordinator();
    const reasoning = createReasoning(
      createEngineState(),
      coordinator,
      (control) => {
        control.click();
        return true;
      },
    );
    const toolMemory = createToolMemory(coordinator);

    reasoning.applyReasoningMemory();
    expect(coordinator.activeOwner()).toBe("reasoning");
    manualClick(toolbar.painting, toolMemory.handleToolClick);

    await vi.advanceTimersByTimeAsync(1500);

    expect(fixture.label.textContent).toBe("快速回答");
    expect(selectedTool?.id).toBe("AI_PAINTING");
    expect(readRestoreChoice()).toBe("tools");
    expect(fixture.trigger.getAttribute("aria-expanded")).toBe("false");
    expect(coordinator.isPending("reasoning")).toBe(false);
    expect(coordinator.activeOwner()).toBeNull();
    reasoning.teardown();
    toolMemory.teardown();

    document.body.replaceChildren();
    const reloadedFixture = installYuanbaoSelector();
    installToolToolbar();
    const reloadedCoordinator = createRestoreCoordinator();
    const reloadedReasoning = createReasoning(createEngineState(), reloadedCoordinator);
    const reloadedTools = createToolMemory(reloadedCoordinator);
    reloadedReasoning.scheduleReasoningRestore();
    reloadedTools.scheduleRestore();
    await vi.advanceTimersByTimeAsync(2500);
    expect(selectedTool?.id).toBe("AI_PAINTING");
    expect(reloadedFixture.label.textContent).toBe("快速回答");
    expect(reloadedFixture.clicks).toEqual([]);
    expect(readRestoreChoice()).toBe("tools");
    reloadedReasoning.teardown();
    reloadedTools.teardown();
  });

  it("stops waiting for a missing trigger and releases the restore lock", async () => {
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    const coordinator = createRestoreCoordinator();
    const status = el("div", {});
    const reasoning = createReasoning(createEngineState(), coordinator);
    reasoning.attachStatusNode(status);

    reasoning.scheduleReasoningRestore();
    expect(coordinator.isPending("reasoning")).toBe(true);
    expect(coordinator.activeOwner()).toBeNull();
    await vi.advanceTimersByTimeAsync(10_200);

    expect(coordinator.isPending("reasoning")).toBe(false);
    expect(coordinator.activeOwner()).toBeNull();
    expect(status.textContent).toContain("未找到模型菜单");
    reasoning.clearReasoningRestoreTimer();
  });

  it("clears both records and cancels an active restore from the status button", async () => {
    installYuanbaoSelector();
    writeYuanbaoSelectionRecord({
      model: "DeepSeek",
      mode: "深度思考",
      ts: Date.now(),
    });
    writeReasoningRecord({
      mode: "choice",
      option: "Hy3",
      ts: Date.now(),
    });
    const coordinator = createRestoreCoordinator();
    const status = el("div", {});
    const reasoning = createReasoning(createEngineState(), coordinator);
    reasoning.attachStatusNode(status);
    reasoning.scheduleReasoningRestore();
    reasoning.renderReasoningStatus();
    expect(coordinator.isPending("reasoning")).toBe(true);

    const clear = status.querySelector("button");
    expect(clear).not.toBeNull();
    if (clear) press(clear);
    await vi.advanceTimersByTimeAsync(10_500);

    expect(readYuanbaoSelectionRecord()).toBeNull();
    expect(readReasoningRecord()).toBeNull();
    expect(coordinator.isPending("reasoning")).toBe(false);
    expect(coordinator.activeOwner()).toBeNull();
    expect(status.textContent).toBe("推理记忆：未记录（在模型菜单里选择模型或模式即可）");
  });
});
