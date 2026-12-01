// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLATFORMS } from "../scripts/ai-chat-turbo-engine/src/config";
import { createEngineState } from "../scripts/ai-chat-turbo-engine/src/state";
import {
  createCodeBlockUtils,
  type CodeBlockUtils,
  type ElementFactory,
} from "../scripts/ai-chat-turbo-engine/src/ui/code-blocks";
import { TEXT_PREVIEW_MODAL_ID } from "../scripts/ai-chat-turbo-engine/src/ui/text-preview";

function createTestElement<Tag extends keyof HTMLElementTagNameMap = "div">(
  tag: Tag,
  attrs: Readonly<Record<string, string | EventListener>> = {},
  children: readonly (string | Node)[] = [],
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === "function") node.addEventListener(key, value);
    else if (key === "className") node.className = value;
    else if (key === "style") node.style.cssText = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}

const el: ElementFactory = createTestElement;

function filterOutNested(elements: readonly Element[]): Element[] {
  return elements.filter(
    (element) =>
      !elements.some(
        (other) => other !== element && other.contains(element),
      ),
  );
}

function createCodeBlocks(): CodeBlockUtils {
  const state = createEngineState();
  // The fold only runs while code collapsing is enabled; it is the default
  // user setting, and the scan is a no-op without it.
  state.collapseCode = true;

  return createCodeBlockUtils({
    currentPlatform: PLATFORMS.yuanbao,
    state,
    el,
    withSelfMutation: (task) => task(),
    filterOutNested,
    isGeminiThoughtElement: () => false,
    requestUpdate: vi.fn(),
  });
}

/** The engine-owned dialog the 查看 action opens for a pasted file. */
function mountTextPreviewModal(body: string): HTMLElement {
  const backdrop = createTestElement("div", {
    id: TEXT_PREVIEW_MODAL_ID,
    className: "ai-turbo-modal-backdrop ai-turbo-text-preview",
  });
  const pre = createTestElement("pre", {
    className: "ai-turbo-text-preview-body",
    tabindex: "0",
  });
  pre.textContent = body;
  // A file long enough that the fold would clamp it, the way a pasted file is.
  stubCodeMeasurements(pre);
  backdrop.append(pre);
  document.body.append(backdrop);
  return pre;
}

/** Folding measures a block before it decides; jsdom reports zero sizes. */
function stubCodeMeasurements(pre: HTMLElement): void {
  for (const property of ["scrollHeight", "offsetHeight", "clientHeight"] as const) {
    Object.defineProperty(pre, property, { configurable: true, value: 420 });
  }
}

/** One site answer carrying a fenced code block, the ordinary fold target. */function mountSiteTurn(): { turn: HTMLElement; pre: HTMLElement } {
  const turn = createTestElement("div", {
    className: "agent-chat__list__item--ai",
  });
  const pre = createTestElement("pre");
  const code = createTestElement("code");
  code.textContent = Array.from({ length: 40 }, (_, index) => `line ${index}`).join(
    "\n",
  );
  pre.append(code);
  turn.append(pre);
  document.body.append(turn);
  return { turn, pre };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("code folding targets", () => {
  it("folds a site code block but never the engine's own text preview", () => {
    // The dialog renders the pasted file inside a `pre`, and the scan looks
    // for `pre` anywhere in the document. Folding it clamps the dialog body to
    // the preview height, so a long file can no longer be scrolled.
    const previewPre = mountTextPreviewModal(
      Array.from({ length: 60 }, (_, index) => `row ${index}`).join("\n"),
    );
    const site = mountSiteTurn();
    stubCodeMeasurements(site.pre);
    const codeBlocks = createCodeBlocks();

    codeBlocks.requestCodeScan();
    codeBlocks.flushCodeBlockScan();

    expect(site.pre.classList.contains("ai-turbo-code-target")).toBe(true);
    expect(site.turn.querySelector(".ai-turbo-code-bar")).not.toBeNull();

    expect(previewPre.classList.contains("ai-turbo-code-target")).toBe(false);
    expect(previewPre.style.maxHeight).toBe("");
    expect(
      document.getElementById(TEXT_PREVIEW_MODAL_ID)?.querySelector(
        ".ai-turbo-code-bar",
      ),
    ).toBeNull();
  });

  it("never marks or bars the preview body during a turn scan", () => {
    const previewPre = mountTextPreviewModal(
      Array.from({ length: 60 }, (_, index) => `row ${index}`).join("\n"),
    );
    const site = mountSiteTurn();
    stubCodeMeasurements(site.pre);
    const codeBlocks = createCodeBlocks();

    codeBlocks.requestCodeScanForTurn(site.turn);
    codeBlocks.flushCodeBlockScan();

    expect(previewPre.classList.contains("ai-turbo-code-target")).toBe(false);
    expect(previewPre.style.maxHeight).toBe("");
    expect(
      document.getElementById(TEXT_PREVIEW_MODAL_ID)?.querySelector(
        ".ai-turbo-code-bar",
      ),
    ).toBeNull();
  });
});
