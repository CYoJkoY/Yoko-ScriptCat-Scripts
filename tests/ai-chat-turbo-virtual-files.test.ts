// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VIRTUAL_FILE_THRESHOLD, PLATFORMS } from "../scripts/ai-chat-turbo-engine/src/config";
import type { PlatformDefinition } from "../scripts/ai-chat-turbo-engine/src/config";
import type { ComposerUtils } from "../scripts/ai-chat-turbo-engine/src/core/composer";
import { createEngineState } from "../scripts/ai-chat-turbo-engine/src/state";
import type { ElementFactory } from "../scripts/ai-chat-turbo-engine/src/ui/code-blocks";
import {
  createVirtualFileUtils,
  type VirtualFileUtils,
} from "../scripts/ai-chat-turbo-engine/src/ui/virtual-files";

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
    node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}

const el: ElementFactory = createTestElement;

const LONG_TEXT = "虚拟文件往返测试。".repeat(200);

interface VirtualFileFixture {
  files: VirtualFileUtils;
  textarea: HTMLTextAreaElement;
  /** Replaces the mounted composer, the way a route change does. */
  swapComposer: () => HTMLTextAreaElement;
}

function createFixture(
  options: { platform?: PlatformDefinition } = {},
): VirtualFileFixture {
  const container = document.createElement("div");
  container.className = "composer";
  let current = document.createElement("textarea");
  container.append(current);
  document.body.append(container);

  const composer: ComposerUtils = {
    getChatInput: () => current,
    findSendControl: () => null,
    triggerSendButton: () => false,
    fallbackKeyboardSubmit: () => false,
    isSendLikeButton: () => false,
    getInputContainer: () => container,
    getComposerVisualBounds: () => {
      const rect = current.getBoundingClientRect();
      return { top: rect.top, left: rect.left, right: rect.right, width: rect.width };
    },
    insertTextAtomic: (input, text) => {
      if (input instanceof HTMLTextAreaElement) input.value = text;
    },
    isStopControl: () => false,
  };

  const state = createEngineState();
  state.virtualFileEnabled = true;
  const files = createVirtualFileUtils({
    el,
    withSelfMutation: (task) => task(),
    composer,
    state,
    currentPlatform: options.platform ?? PLATFORMS.chatgpt,
    isEngineDormant: () => false,
    composerTextLimit: 50000,
    updateHudDashboard: vi.fn(),
    suspendObservers: vi.fn(),
  });

  // Mirror the document-start capture listeners the engine installs.
  container.addEventListener(
    "paste",
    (event) => {
      files.handlePasteIntercept(event as ClipboardEvent);
    },
    true,
  );
  container.addEventListener(
    "beforeinput",
    (event) => {
      if (event instanceof InputEvent) files.handleBeforeInputPaste(event);
    },
    true,
  );

  const swapComposer = (): HTMLTextAreaElement => {
    const next = document.createElement("textarea");
    container.replaceChildren(next);
    current = next;
    return next;
  };

  return {
    files,
    get textarea() {
      return current;
    },
    swapComposer,
  };
}

function tray(): HTMLElement | null {
  return document.getElementById("ai-turbo-vf-tray");
}

/** A `beforeinput` paste the way Chrome delivers it: text on dataTransfer. */
function beforeInputPaste(
  text: string,
  options: { inputType?: string; target?: EventTarget } = {},
): InputEvent {
  const event = new InputEvent("beforeinput", {
    bubbles: true,
    cancelable: true,
    inputType: options.inputType ?? "insertFromPaste",
  });
  Object.defineProperty(event, "dataTransfer", {
    value: {
      getData: (type: string): string => (type === "text/plain" ? text : ""),
    },
  });
  (options.target ?? fixture.textarea).dispatchEvent(event);
  return event;
}

let fixture: VirtualFileFixture;

beforeEach(() => {
  document.body.replaceChildren();
  fixture = createFixture();
});

afterEach(() => {
  vi.unstubAllGlobals();
  fixture.files.stopTracking();
  document.body.replaceChildren();
});

describe("virtual file tray conversion", () => {
  it("ignores a short typed message", () => {
    fixture.textarea.value = "short";
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).toBeNull();
  });

  it("offers conversion once the composer crosses the threshold", () => {
    expect(LONG_TEXT.length).toBeGreaterThan(VIRTUAL_FILE_THRESHOLD);
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);

    expect(tray()).not.toBeNull();
    expect(tray()?.textContent).toContain("文本转文件");
    expect(document.querySelector(".ai-turbo-vf-pill")).toBeNull();
  });

  it("moves long composer text into a file and can return it unchanged", () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);

    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-convert-composer")
      ?.click();

    expect(fixture.files.activeFileCount()).toBe(1);
    expect(fixture.textarea.value).toBe("");
    expect(
      document.querySelector(".ai-turbo-vf-name")?.textContent,
    ).toContain("composer_text_");

    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-action-convert")
      ?.click();

    expect(fixture.files.activeFileCount()).toBe(0);
    expect(fixture.textarea.value).toBe(LONG_TEXT.trim());
    expect(document.querySelector(".ai-turbo-vf-pill")).toBeNull();
  });

  it("leaves no conversion prompt behind after returning a file to text", () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-convert-composer")
      ?.click();
    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-action-convert")
      ?.click();

    expect(tray()).toBeNull();

    // The host echoes the programmatic insertion with its own input event.
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).toBeNull();
  });

  it("offers conversion again once the restored text changes", () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-convert-composer")
      ?.click();
    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-action-convert")
      ?.click();
    expect(tray()).toBeNull();

    fixture.textarea.value = `${LONG_TEXT}继续写`;
    fixture.files.handleComposerInput(fixture.textarea);

    expect(tray()).not.toBeNull();
    expect(tray()?.textContent).toContain("文本转文件");
  });

  it("keeps a dismissed conversion prompt closed until the text changes", () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);

    const dismiss = document.querySelector<HTMLButtonElement>(
      ".ai-turbo-vf-dismiss-conversion",
    );
    expect(dismiss).not.toBeNull();
    dismiss?.click();
    expect(tray()).toBeNull();

    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).toBeNull();

    fixture.textarea.value = `${LONG_TEXT}再改一次`;
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).not.toBeNull();
  });

  it("clears the tray when the pending files are sent", () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-convert-composer")
      ?.click();
    expect(tray()).not.toBeNull();

    expect(fixture.files.fuseAndSubmit(fixture.textarea).kind).toBe("ready");
    // The files stay parked until the transcript confirms the send.
    expect(fixture.files.activeFileCount()).toBe(1);
    expect(tray()).not.toBeNull();

    fixture.files.handleMessageSent();
    expect(fixture.files.activeFileCount()).toBe(0);
    expect(tray()).toBeNull();

    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).toBeNull();
  });

  it("keeps the tray while an oversized send is split into parts", () => {
    fixture.textarea.value = "x".repeat(50001);
    fixture.files.handleComposerInput(fixture.textarea);
    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-convert-composer")
      ?.click();

    const prepared = fixture.files.fuseAndSubmit(fixture.textarea);

    expect(prepared.kind).toBe("ready");
    if (prepared.kind !== "ready") throw new Error("unreachable");
    expect(prepared.parts.length).toBeGreaterThan(1);
    expect(prepared.parts[0].length).toBeLessThanOrEqual(50000);
    expect(prepared.parts[1]).toContain("【第 2/");
    expect(tray()).not.toBeNull();
    expect(tray()?.textContent).toContain("分段发送中");
  });

  it("keeps the unsent remainder as a file when a sequence fails", () => {
    fixture.textarea.value = "y".repeat(50001);
    fixture.files.handleComposerInput(fixture.textarea);
    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-convert-composer")
      ?.click();

    const prepared = fixture.files.fuseAndSubmit(fixture.textarea);
    if (prepared.kind !== "ready") throw new Error("expected a split send");

    fixture.files.finishSendSequence(1, prepared.parts.length);

    expect(fixture.files.activeFileCount()).toBe(1);
    expect(tray()).not.toBeNull();
    expect(tray()?.textContent).toContain("已发送 1/");
  });

  it("removes the whole tray when a conversion prompt is dismissed", () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    expect(document.querySelector(".ai-turbo-vf-list")).toBeNull();

    document
      .querySelector<HTMLButtonElement>(".ai-turbo-vf-dismiss-conversion")
      ?.click();

    expect(tray()).toBeNull();
    expect(fixture.files.isTrayDirty()).toBe(false);
  });

  it("positions a prompt-only tray instead of leaving it hidden", async () => {
    // jsdom never lays out nodes, so the tray needs a composer with a box.
    fixture.textarea.getBoundingClientRect = () =>
      ({ top: 500, left: 40, width: 720, height: 120 }) as DOMRect;

    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(tray()?.classList.contains("is-positioned")).toBe(true);
    expect(document.querySelector(".ai-turbo-vf-list")).toBeNull();
  });

  it("avoids native attachment previews when the composer lifts upward", async () => {
    fixture.textarea.getBoundingClientRect = () =>
      ({ top: 500, left: 40, width: 720, height: 120 }) as DOMRect;

    const composer = fixture.textarea.closest(".composer");
    if (!(composer instanceof HTMLElement)) throw new Error("missing composer");
    composer.getBoundingClientRect = () =>
      ({ top: 360, left: 40, width: 720, height: 260 }) as DOMRect;

    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(tray()?.style.bottom).toBe("424px");
    expect(tray()?.style.maxHeight).toBe("326px");
  });

  it("drops a prompt-only tray when a route swap leaves an empty composer", async () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).not.toBeNull();

    fixture.textarea.value = "";
    await new Promise((resolve) => setTimeout(resolve, 160));

    expect(tray()).toBeNull();
  });

  it("drops a prompt-only tray when a send clears the composer silently", async () => {
    // A painted composer keeps the cached node usable, which is exactly the
    // path a send takes: the host empties the box without any input event.
    fixture.textarea.getBoundingClientRect = () =>
      ({ top: 500, left: 40, width: 720, height: 120 }) as DOMRect;
    fixture.textarea.getClientRects = () =>
      [fixture.textarea.getBoundingClientRect()] as unknown as DOMRectList;

    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).not.toBeNull();

    fixture.textarea.value = "";
    await new Promise((resolve) => setTimeout(resolve, 160));

    expect(tray()).toBeNull();
    expect(fixture.files.isTrayDirty()).toBe(false);
  });

  it("keeps the conversion offer while the long text stays put", async () => {
    fixture.textarea.getBoundingClientRect = () =>
      ({ top: 500, left: 40, width: 720, height: 120 }) as DOMRect;
    fixture.textarea.getClientRects = () =>
      [fixture.textarea.getBoundingClientRect()] as unknown as DOMRectList;

    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    await new Promise((resolve) => setTimeout(resolve, 160));

    expect(tray()).not.toBeNull();
  });

  it("drops the tray when the host swaps in a fresh empty composer", async () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).not.toBeNull();

    const next = fixture.swapComposer();
    await new Promise((resolve) => setTimeout(resolve, 160));

    expect(next.value).toBe("");
    expect(tray()).toBeNull();
    expect(fixture.files.isTrayDirty()).toBe(false);
  });

  it("removes the tray again when the composer text becomes short", () => {
    fixture.textarea.value = LONG_TEXT;
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).not.toBeNull();

    fixture.textarea.value = "短";
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).toBeNull();
  });
});

describe("virtual file paste takeover", () => {
  it("takes a long paste out of the beforeinput command", () => {
    expect(LONG_TEXT.length).toBeGreaterThan(VIRTUAL_FILE_THRESHOLD);

    const event = beforeInputPaste(LONG_TEXT);

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.files.activeFileCount()).toBe(1);
    expect(
      document.querySelector(".ai-turbo-vf-name")?.textContent,
    ).toContain("pasted_text_");
  });

  it("keeps a short paste with the site", () => {
    const event = beforeInputPaste("短文本");

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.files.activeFileCount()).toBe(0);
    expect(tray()).toBeNull();
  });

  it("ignores pastes that are not text insertions", () => {
    const event = beforeInputPaste(LONG_TEXT, { inputType: "insertText" });

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.files.activeFileCount()).toBe(0);
  });

  it("ignores pastes outside the composer", () => {
    const field = document.createElement("input");
    document.body.append(field);

    const event = beforeInputPaste(LONG_TEXT, { target: field });

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.files.activeFileCount()).toBe(0);
  });

  it("ignores a paste while the engine is dormant", () => {
    const container = document.createElement("div");
    const textarea = document.createElement("textarea");
    container.append(textarea);
    document.body.append(container);

    const dormant = createVirtualFileUtils({
      el,
      withSelfMutation: (task) => task(),
      currentPlatform: PLATFORMS.chatgpt,
      composer: {
        getChatInput: () => textarea,
        findSendControl: () => null,
        triggerSendButton: () => false,
        fallbackKeyboardSubmit: () => false,
        isSendLikeButton: () => false,
        getInputContainer: () => container,
        getComposerVisualBounds: () => ({
          top: 0,
          left: 0,
          right: 0,
          width: 0,
        }),
        insertTextAtomic: () => {},
        isStopControl: () => false,
      },
      state: (() => {
        const state = createEngineState();
        state.virtualFileEnabled = true;
        return state;
      })(),
      isEngineDormant: () => true,
      composerTextLimit: 50000,
      updateHudDashboard: vi.fn(),
      suspendObservers: vi.fn(),
    });

    const event = new InputEvent("beforeinput", {
      bubbles: true,
      cancelable: true,
      inputType: "insertFromPaste",
    });
    Object.defineProperty(event, "dataTransfer", {
      value: { getData: () => LONG_TEXT },
    });
    textarea.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(dormant.activeFileCount()).toBe(0);
    dormant.stopTracking();
  });
});

describe("virtual file tray retirement", () => {
  function parkLongPaste(): void {
    beforeInputPaste(LONG_TEXT);
    expect(fixture.files.activeFileCount()).toBe(1);
    expect(document.querySelector(".ai-turbo-vf-pill")).not.toBeNull();
  }

  it("drops pending files and the tray once the message is sent", () => {
    parkLongPaste();

    fixture.files.handleMessageSent();

    expect(fixture.files.activeFileCount()).toBe(0);
    expect(tray()).toBeNull();
    expect(fixture.files.isTrayDirty()).toBe(false);
  });

  it("does not re-offer conversion for the text a host left behind", () => {
    parkLongPaste();
    // The host echoes the submitted body back into an empty composer.
    fixture.textarea.value = LONG_TEXT;

    fixture.files.handleMessageSent();
    fixture.files.handleComposerInput(fixture.textarea);

    expect(tray()).toBeNull();
  });

  it("offers conversion again after the composer text changes", () => {
    parkLongPaste();
    fixture.files.handleMessageSent();

    fixture.textarea.value = `${LONG_TEXT}继续追问`;
    fixture.files.handleComposerInput(fixture.textarea);

    expect(tray()).not.toBeNull();
    expect(tray()?.textContent).toContain("文本转文件");
  });

  it("clears the tray without leaving a conversion offer behind", () => {
    parkLongPaste();

    fixture.files.clearFiles();

    expect(fixture.files.activeFileCount()).toBe(0);
    expect(tray()).toBeNull();
    // A host input event over the same text must not bring the offer back.
    fixture.files.handleComposerInput(fixture.textarea);
    expect(tray()).toBeNull();
  });
});

describe("plain-text paste", () => {
  /** A `paste` the way Chrome delivers it: both clipboard flavours. */
  function pasteEvent(
    target: EventTarget,
    flavours: Readonly<Record<string, string>>,
  ): ClipboardEvent {
    // jsdom ships no ClipboardEvent constructor, so the event is built from a
    // plain Event and given the clipboard payload the handler reads.
    const event = new Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: { getData: (type: string): string => flavours[type] ?? "" },
    });
    target.dispatchEvent(event);
    return event;
  }

  const PAGE_COPY = {
    "text/plain": "引用的文字",
    "text/html": "<blockquote>引用的文字</blockquote>",
  };

  it("drops the HTML flavour a page copy carries", () => {
    // Yuanbao's Quill reads the HTML flavour, so a copy out of an answer came
    // back as a 引用 block. The composer must only ever see the plain text.
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    const editor = fixture.textarea;
    editor.value = "前缀后缀";
    editor.setSelectionRange(2, 2);

    const event = pasteEvent(editor, PAGE_COPY);

    expect(event.defaultPrevented).toBe(true);
    expect(editor.value).toBe("前缀引用的文字后缀");
  });

  it("takes a paste that already reached the editor as a beforeinput command", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    editor.textContent = "已有";
    // Inside the composer subtree, so the fixture's capture listener sees the
    // command exactly where the engine's document-start listener would.
    fixture.textarea.parentElement?.append(editor);

    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    selection?.removeAllRanges();
    selection?.addRange(range);

    const event = beforeInputPaste("粘贴的文本", {
      target: editor,
      inputType: "insertFromPasteAsQuotation",
    });

    expect(event.defaultPrevented).toBe(true);
    expect(editor.textContent).toBe("已有粘贴的文本");
    expect(editor.querySelector("blockquote")).toBeNull();
  });

  it("keeps the pasted text when the caret sits in a sibling block", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    const first = document.createElement("p");
    first.textContent = "";
    const second = document.createElement("p");
    second.textContent = "第二段";
    editor.append(first, second);
    fixture.textarea.parentElement?.append(editor);

    // A host re-render can leave the selection in a block other than the one
    // the paste targets. The text must still land instead of vanishing.
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(first);
    range.collapse(false);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const event = pasteEvent(first, { "text/plain": "粘贴" });

    expect(event.defaultPrevented).toBe(true);
    expect(editor.textContent).toBe("粘贴第二段");
  });

  it("leaves the paste alone on a platform that did not opt in", () => {
    const editor = fixture.textarea;
    editor.value = "";

    const event = pasteEvent(editor, PAGE_COPY);

    expect(event.defaultPrevented).toBe(false);
    expect(editor.value).toBe("");
  });

  it("still turns an over-threshold paste into a virtual file", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });

    const event = pasteEvent(fixture.textarea, {
      "text/plain": LONG_TEXT,
      "text/html": `<p>${LONG_TEXT}</p>`,
    });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.files.activeFileCount()).toBe(1);
    expect(fixture.textarea.value).toBe("");
  });
});

describe("image paste", () => {
  interface ClipboardPayload {
    files?: readonly File[];
    types?: readonly string[];
    html?: string;
  }

  /**
   * A `paste` carrying an image, the way the browser delivers it: the file
   * sits on `files`/`items`, and `text/plain` is empty or a URL that belongs
   * to the image rather than to the user's message.
   */
  function imagePasteEvent(
    target: EventTarget,
    payload: ClipboardPayload = {},
  ): ClipboardEvent {
    const file = new File([new Uint8Array([137, 80, 78, 71])], "shot.png", {
      type: "image/png",
    });
    const files = payload.files ?? [file];
    const event = new Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: {
        files,
        types: payload.types ?? ["Files", "image/png"],
        items: files.map((entry) => ({ kind: "file", type: entry.type })),
        getData: (type: string): string =>
          type === "text/html" ? (payload.html ?? "") : "",
      },
    });
    target.dispatchEvent(event);
    return event;
  }

  function installDataTransfer(): void {
    class TestDataTransfer {
      private readonly entries: File[] = [];
      readonly items = {
        add: (file: File): DataTransferItem => {
          this.entries.push(file);
          return {} as DataTransferItem;
        },
      };
      get types(): readonly string[] {
        return this.entries.length > 0 ? ["Files"] : [];
      }
      get files(): FileList {
        return this.entries as unknown as FileList;
      }
    }
    vi.stubGlobal("DataTransfer", TestDataTransfer);
  }

  it("bridges Yuanbao file pastes to the existing drop upload flow", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    installDataTransfer();
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    fixture.textarea.parentElement?.append(editor);
    const attachments = [
      new File(["image"], "shot.png", { type: "image/png" }),
      new File(["video"], "clip.mp4", { type: "video/mp4" }),
      new File(["document"], "notes.txt", { type: "text/plain" }),
    ];
    const drops: Event[] = [];
    editor.addEventListener("drop", (event) => {
      drops.push(event);
    });

    const paste = imagePasteEvent(editor, { files: attachments });

    expect(paste.defaultPrevented).toBe(true);
    expect(drops).toHaveLength(1);
    const drop = drops[0] as Event & { dataTransfer: DataTransfer };
    expect(drop.dataTransfer.files).toEqual(attachments);
    expect(drop.bubbles).toBe(true);
    expect(fixture.files.activeFileCount()).toBe(0);
  });

  it("keeps file pastes native on platforms without the Yuanbao bridge", () => {
    installDataTransfer();
    let dropCount = 0;
    fixture.textarea.addEventListener("drop", () => dropCount++);

    const paste = imagePasteEvent(fixture.textarea);

    expect(paste.defaultPrevented).toBe(false);
    expect(dropCount).toBe(0);
  });

  it("bridges an image-only paste into Yuanbao's upload flow", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    installDataTransfer();
    let dropCount = 0;
    fixture.textarea.addEventListener("drop", () => dropCount++);

    const event = imagePasteEvent(fixture.textarea);

    expect(event.defaultPrevented).toBe(true);
    expect(dropCount).toBe(1);
    expect(fixture.files.activeFileCount()).toBe(0);
    expect(tray()).toBeNull();
  });

  it("uses an in-editor drop point when the caret has no visible rectangle", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    installDataTransfer();
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    fixture.textarea.parentElement?.append(editor);
    vi.spyOn(editor, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 120, 240, 60),
    );
    const range = {
      startContainer: editor,
      getBoundingClientRect: () => new DOMRect(0, 0, 0, 0),
    } as unknown as Range;
    vi.spyOn(window, "getSelection").mockReturnValue({
      rangeCount: 1,
      getRangeAt: () => range,
    } as unknown as Selection);
    const uploadedFiles: File[] = [];
    window.addEventListener(
      "drop",
      (event) => {
        const drop = event as Event & {
          clientX: number;
          clientY: number;
          dataTransfer: DataTransfer;
        };
        const rect = editor.getBoundingClientRect();
        if (
          drop.clientX >= rect.left &&
          drop.clientX <= rect.right &&
          drop.clientY >= rect.top &&
          drop.clientY <= rect.bottom &&
          drop.dataTransfer.types.includes("Files")
        ) {
          uploadedFiles.push(...Array.from(drop.dataTransfer.files));
        }
      },
      { capture: true, once: true },
    );
    const drops: Array<Event & { clientX: number; clientY: number }> = [];
    editor.addEventListener("drop", (event) => {
      drops.push(event as Event & { clientX: number; clientY: number });
    });

    const paste = imagePasteEvent(editor);

    expect(paste.defaultPrevented).toBe(true);
    expect(drops).toHaveLength(1);
    expect(drops[0].clientX).toBe(220);
    expect(drops[0].clientY).toBe(150);
    expect(uploadedFiles).toHaveLength(1);
  });

  it("leaves an image paste alone when the clipboard also carries text", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    installDataTransfer();
    const editor = fixture.textarea;
    editor.value = "前缀";

    const event = new Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: {
        files: [
          new File([new Uint8Array([137, 80, 78, 71])], "shot.png", {
            type: "image/png",
          }),
        ],
        types: ["Files", "text/plain", "text/html"],
        getData: (type: string): string =>
          type === "text/html"
            ? '<img src="https://example.com/shot.png">'
            : "https://example.com/shot.png",
      },
    });
    editor.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(editor.value).toBe("前缀");
    expect(fixture.files.activeFileCount()).toBe(0);
  });

  it("keeps an image paste out of the beforeinput takeover", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });

    const event = new InputEvent("beforeinput", {
      bubbles: true,
      cancelable: true,
      inputType: "insertFromPaste",
    });
    Object.defineProperty(event, "dataTransfer", {
      value: {
        files: [
          new File([new Uint8Array([137, 80, 78, 71])], "shot.png", {
            type: "image/png",
          }),
        ],
        types: ["Files", "image/png"],
        getData: (): string => "",
      },
    });
    fixture.textarea.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.files.activeFileCount()).toBe(0);
    expect(tray()).toBeNull();
  });

  it("bridges an attachment instead of converting accompanying long text", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    installDataTransfer();
    let dropCount = 0;
    fixture.textarea.addEventListener("drop", () => dropCount++);

    const event = new Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: {
        files: [
          new File([new Uint8Array([137, 80, 78, 71])], "shot.png", {
            type: "image/png",
          }),
        ],
        types: ["Files", "text/plain"],
        getData: (type: string): string => (type === "text/plain" ? LONG_TEXT : ""),
      },
    });
    fixture.textarea.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(dropCount).toBe(1);
    expect(fixture.files.activeFileCount()).toBe(0);
  });

  it("preserves native paste if the browser cannot construct a DataTransfer", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });
    vi.stubGlobal("DataTransfer", undefined);

    const event = imagePasteEvent(fixture.textarea);

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.files.activeFileCount()).toBe(0);
  });

  it("recognises a file that only shows up as a clipboard item", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });

    const event = new Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: {
        files: [],
        types: ["text/plain"],
        items: [{ kind: "file", type: "image/png" }],
        getData: (type: string): string =>
          type === "text/plain" ? "https://example.com/shot.png" : "",
      },
    });
    fixture.textarea.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.files.activeFileCount()).toBe(0);
  });

  it("recognises a file that only shows up in the clipboard types", () => {
    fixture = createFixture({ platform: PLATFORMS.yuanbao });

    const event = new Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: {
        files: [],
        types: ["Files", "text/plain"],
        items: [],
        getData: (type: string): string =>
          type === "text/plain" ? "https://example.com/shot.png" : "",
      },
    });
    fixture.textarea.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.files.activeFileCount()).toBe(0);
  });
});
