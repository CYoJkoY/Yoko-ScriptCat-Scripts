// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PLATFORMS,
  type PlatformDefinition,
} from "../scripts/ai-chat-turbo-engine/src/config";
import type { ComposerUtils } from "../scripts/ai-chat-turbo-engine/src/core/composer";
import {
  createSendInterceptUtils,
  type SendInterceptUtils,
} from "../scripts/ai-chat-turbo-engine/src/core/send";
import {
  createEngineState,
  type EngineState,
} from "../scripts/ai-chat-turbo-engine/src/state";

type KeyInit = KeyboardEventInit & { keyCode?: number };

interface FixtureOptions {
  platform?: PlatformDefinition;
  input?: HTMLElement;
  hasFiles?: boolean;
  hasConversionOffer?: boolean;
  virtualFileEnabled?: boolean;
  preparedParts?: readonly string[];
  refused?: boolean;
}

interface SendFixture {
  input: HTMLElement;
  composer: ComposerUtils;
  state: EngineState;
  utils: SendInterceptUtils;
  fuseAndSubmit: ReturnType<typeof vi.fn<(input: HTMLElement) => boolean>>;
  writeNextPart: ReturnType<typeof vi.fn<(input: HTMLElement, text: string, index: number) => boolean>>;
  finishSendSequence: ReturnType<typeof vi.fn>;
  resumeObservers: ReturnType<typeof vi.fn<() => void>>;
  dismissConversionOffer: ReturnType<typeof vi.fn<() => void>>;
  clickSendButton(): MouseEvent;
  isSubmitting: () => boolean;
  press(init?: KeyInit, target?: EventTarget): KeyboardEvent;
  type(init: InputEventInit, target?: EventTarget): InputEvent;
  startComposition(): void;
  endComposition(): void;
}

function createComposer(
  input: HTMLElement,
  sendButton: HTMLElement,
): {
  composer: ComposerUtils;
  findSendControl: ReturnType<typeof vi.fn>;
  triggerSendButton: ReturnType<typeof vi.fn>;
} {
  const findSendControl = vi.fn(() => sendButton);
  const triggerSendButton = vi.fn(() => true);
  const composer: ComposerUtils = {
    getChatInput: () => input,
    findSendControl,
    triggerSendButton,
    fallbackKeyboardSubmit: () => true,
    isSendLikeButton: () => true,
    getInputContainer: () => null,
    getComposerVisualBounds: () => ({
      top: 0,
      left: 0,
      right: 0,
      width: 0,
    }),
    insertTextAtomic: () => {},
    isStopControl: () => false,
  };
  return { composer, findSendControl, triggerSendButton };
}

function createFixture(options: FixtureOptions = {}): SendFixture {
  const platform = options.platform ?? PLATFORMS.yuanbao;

  const input = options.input ?? document.createElement("textarea");
  if (!(options.input instanceof HTMLElement) && input instanceof HTMLTextAreaElement) {
    input.value = "hello";
  }
  if (!input.isConnected) document.body.append(input);

  const sendButton = document.createElement("button");
  sendButton.type = "button";
  document.body.append(sendButton);

  const { composer, findSendControl, triggerSendButton } = createComposer(
    input,
    sendButton,
  );

  const state = createEngineState();
  state.virtualFileEnabled = options.virtualFileEnabled ?? true;

  let submitting = false;
  const fuseAndSubmit = vi.fn<(input: HTMLElement) => boolean>(() => true);
  const resumeObservers = vi.fn<() => void>();
  const dismissConversionOffer = vi.fn<() => void>();
  const writeNextPart = vi.fn<
    (input: HTMLElement, text: string, index: number) => boolean
  >(() => true);
  const finishSendSequence = vi.fn();
  let sentCountValue = 0;

  const utils = createSendInterceptUtils({
    currentPlatform: platform,
    composer,
    state,
    isEngineDormant: () => false,
    prepareSend: (inputElement) => {
      fuseAndSubmit(inputElement);
      if (options.refused) {
        return { kind: "refused", notice: "too long" } as const;
      }
      const parts = options.preparedParts;
      if (parts && parts.length > 0) {
        return { kind: "ready", parts } as const;
      }
      return { kind: "plain" } as const;
    },
    writeNextPart,
    sentCount: () => sentCountValue,
    waitForPartSent: (_token, _timeoutMs, done) => {
      const timer = setTimeout(() => {
        sentCountValue++;
        done(true);
      }, 100);
      return () => clearTimeout(timer);
    },
    finishSendSequence,
    resumeObservers,
    hasActiveFiles: () => options.hasFiles === true,
    hasConversionOffer: () => options.hasConversionOffer === true,
    dismissConversionOffer,
    isSubmitting: () => submitting,
    setSubmitting: (value: boolean) => {
      submitting = value;
    },
  });
  utils.bindCompositionTracking(window);

  function clickSendButton(): MouseEvent {
    const event = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    const handler = (received: Event): void => {
      utils.handleSendIntercept(received as MouseEvent);
    };
    sendButton.addEventListener("click", handler);
    sendButton.dispatchEvent(event);
    sendButton.removeEventListener("click", handler);
    return event;
  }

  function press(init: KeyInit = {}, target: EventTarget = input): KeyboardEvent {
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
      ...init,
    });
    if (typeof init.keyCode === "number") {
      Object.defineProperty(event, "keyCode", { get: () => init.keyCode });
    }
    const handler = (received: Event): void => {
      utils.handleSendIntercept(received as KeyboardEvent);
    };
    target.addEventListener("keydown", handler);
    target.dispatchEvent(event);
    target.removeEventListener("keydown", handler);
    return event;
  }

  function type(
    init: InputEventInit,
    target: EventTarget = input,
  ): InputEvent {
    const event = new InputEvent("beforeinput", {
      bubbles: true,
      cancelable: true,
      ...init,
    });
    const handler = (received: Event): void => {
      utils.handleSendIntercept(received as InputEvent);
    };
    target.addEventListener("beforeinput", handler);
    target.dispatchEvent(event);
    target.removeEventListener("beforeinput", handler);
    return event;
  }

  function fireComposition(type: string): void {
    document.dispatchEvent(new CompositionEvent(type, { bubbles: true }));
  }

  return {
    input,
    composer,
    state,
    utils,
    fuseAndSubmit,
    writeNextPart,
    finishSendSequence,
    resumeObservers,
    dismissConversionOffer,
    clickSendButton,
    isSubmitting: () => submitting,
    press,
    type,
    startComposition: () => fireComposition("compositionstart"),
    endComposition: () => fireComposition("compositionend"),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("send intercept", () => {
  it("sends on a plain Enter where the platform opts in", () => {
    const fixture = createFixture();

    const event = fixture.press({ key: "Enter" });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
    expect(fixture.isSubmitting()).toBe(true);

    vi.advanceTimersByTime(50);
    expect(fixture.composer.findSendControl).toHaveBeenCalledWith(
      fixture.input,
    );
    expect(fixture.composer.triggerSendButton).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(300);
    expect(fixture.isSubmitting()).toBe(false);
    expect(fixture.resumeObservers).toHaveBeenCalledTimes(1);
  });

  it("sends from a contenteditable composer", () => {
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    editor.textContent = "元宝，帮我看下这段代码";
    const fixture = createFixture({ input: editor });

    const event = fixture.press({ key: "Enter" });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(editor);
    vi.advanceTimersByTime(50);
    expect(fixture.composer.triggerSendButton).toHaveBeenCalledTimes(1);
  });

  it("keeps Shift+Enter for a soft newline", () => {
    const fixture = createFixture();

    const event = fixture.press({ key: "Enter", shiftKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
    expect(fixture.composer.findSendControl).not.toHaveBeenCalled();
    expect(fixture.isSubmitting()).toBe(false);
  });

  /**
   * The site turns Shift+Enter into a paragraph break through `beforeinput`,
   * which carries no modifiers. Treating that break as a send cancels an edit
   * the editor already committed, and every following character then lands
   * twice in Yuanbao's Quill composer.
   */
  it("keeps the paragraph break that follows Shift+Enter a soft newline", () => {
    const fixture = createFixture();

    expect(fixture.press({ key: "Enter", shiftKey: true }).defaultPrevented)
      .toBe(false);

    const beforeinput = fixture.type({ inputType: "insertParagraph" });

    expect(beforeinput.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
    expect(fixture.isSubmitting()).toBe(false);
  });

  it("sends a bare paragraph break once the soft-enter window passed", () => {
    const fixture = createFixture();
    fixture.press({ key: "Enter", shiftKey: true });
    vi.advanceTimersByTime(400);

    const beforeinput = fixture.type({ inputType: "insertParagraph" });

    expect(beforeinput.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
  });

  it("leaves modified Enter and other keys to the site", () => {
    const fixture = createFixture();

    for (const init of [
      { key: "Enter", ctrlKey: true },
      { key: "Enter", metaKey: true },
      { key: "Enter", altKey: true },
      { key: "a", code: "KeyA" },
    ] satisfies KeyInit[]) {
      const event = fixture.press(init);
      expect(event.defaultPrevented, JSON.stringify(init)).toBe(false);
    }
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("never swallows the Enter that confirms an input-method candidate", () => {
    const fixture = createFixture();

    expect(fixture.press({ key: "Enter", isComposing: true }).defaultPrevented)
      .toBe(false);

    fixture.startComposition();
    expect(fixture.press({ key: "Enter", keyCode: 229 }).defaultPrevented)
      .toBe(false);
    // The composition is still settling right after `compositionend`.
    fixture.endComposition();
    expect(fixture.press({ key: "Enter", keyCode: 229 }).defaultPrevented)
      .toBe(false);

    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("sends on the keyCode 229 Enter that Windows reports after a commit", () => {
    const fixture = createFixture();
    fixture.startComposition();
    fixture.endComposition();
    vi.advanceTimersByTime(40);

    const event = fixture.press({ key: "Enter", keyCode: 229 });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
    vi.advanceTimersByTime(50);
    expect(fixture.composer.triggerSendButton).toHaveBeenCalledTimes(1);
  });

  it("sends when the IME reports the key as Process", () => {
    const fixture = createFixture();

    const event = fixture.press({ key: "Process", code: "Enter", keyCode: 229 });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
  });

  it("resolves the composer from the event instead of the first selector hit", () => {
    const stale = document.createElement("div");
    stale.contentEditable = "true";
    stale.textContent = "旧草稿";
    document.body.append(stale);
    const fixture = createFixture({ input: stale });

    // Yuanbao keeps the send control six levels above the editor, so the
    // focused panel owns a declared control even though it is no <button>.
    const root = document.createElement("div");
    const control = document.createElement("div");
    control.id = "yuanbao-send-btn";
    control.setAttribute("aria-label", "发送");
    root.append(control);
    const focused = document.createElement("div");
    focused.className = "ql-editor";
    focused.contentEditable = "true";
    focused.textContent = "元宝，帮我看看这段代码";
    let panel = root;
    for (let level = 0; level < 6; level++) {
      const wrapper = document.createElement("div");
      panel.append(wrapper);
      panel = wrapper;
    }
    panel.append(focused);
    document.body.append(root);

    const event = fixture.press({ key: "Enter" }, focused);

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(focused);
  });

  it("leaves a stray editable without a declared send control alone", () => {
    const fixture = createFixture();

    const panel = document.createElement("div");
    const control = document.createElement("div");
    control.id = "yuanbao-send-btn";
    control.setAttribute("aria-label", "发送");
    panel.append(control);
    document.body.append(panel);

    // A search box elsewhere on the page owns no send control, so Enter must
    // not fall through to the document-wide first match.
    const search = document.createElement("input");
    search.type = "text";
    search.value = "会话搜索";
    document.body.append(search);

    const event = fixture.press({ key: "Enter" }, search);

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("blocks a paragraph break that bypassed the keydown handler", () => {
    const fixture = createFixture();

    const event = fixture.type({ inputType: "insertParagraph" });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
  });

  it("keeps a soft line break and a composing paragraph break", () => {
    const fixture = createFixture();

    expect(
      fixture.type({ inputType: "insertLineBreak" }).defaultPrevented,
    ).toBe(false);

    fixture.startComposition();
    expect(fixture.type({ inputType: "insertParagraph" }).defaultPrevented)
      .toBe(false);

    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("keeps the site's Enter on an empty composer", () => {
    const fixture = createFixture();
    (fixture.input as HTMLTextAreaElement).value = "   \n";

    const event = fixture.press({ key: "Enter" });

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("sends a paragraph break over an empty composer when files wait", () => {
    const fixture = createFixture({ hasFiles: true });
    (fixture.input as HTMLTextAreaElement).value = "";

    const event = fixture.type({ inputType: "insertParagraph" });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
    vi.advanceTimersByTime(50);
    expect(fixture.composer.triggerSendButton).toHaveBeenCalledTimes(1);
  });

  it("keeps a paragraph break over an empty composer without files", () => {
    const fixture = createFixture();
    (fixture.input as HTMLTextAreaElement).value = "";

    const event = fixture.type({ inputType: "insertParagraph" });

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("treats a contenteditable holding only a <br> as empty", () => {
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    editor.append(document.createElement("br"));
    const fixture = createFixture({ input: editor });

    const event = fixture.press({ key: "Enter" });

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("leaves Enter alone on platforms that do not opt in", () => {
    const fixture = createFixture({ platform: PLATFORMS.chatgpt });

    const event = fixture.press({ key: "Enter" });

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("still fuses pending files on a platform without the Enter opt-in", () => {
    const fixture = createFixture({
      platform: PLATFORMS.chatgpt,
      hasFiles: true,
    });
    (fixture.input as HTMLTextAreaElement).value = "";

    const event = fixture.press({ key: "Enter" });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
    vi.advanceTimersByTime(50);
    expect(fixture.composer.triggerSendButton).toHaveBeenCalledTimes(1);
  });

  it("keeps the legacy combined Enter for pending files", () => {
    const fixture = createFixture({
      platform: PLATFORMS.chatgpt,
      hasFiles: true,
    });
    (fixture.input as HTMLTextAreaElement).value = "";

    const event = fixture.press({ key: "Enter", ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.fuseAndSubmit).toHaveBeenCalledWith(fixture.input);
  });

  it("ignores Enter that lands outside the composer", () => {
    const fixture = createFixture();
    const elsewhere = document.createElement("div");
    document.body.append(elsewhere);

    const event = fixture.press({ key: "Enter" }, elsewhere);

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
  });

  it("keeps the consuming Enter from bubbling but lets Shift+Enter through", () => {
    const consumed = createFixture();
    let consumedSeen = false;
    const onConsumed = (): void => {
      consumedSeen = true;
    };
    window.addEventListener("keydown", onConsumed);
    consumed.press({ key: "Enter" });
    window.removeEventListener("keydown", onConsumed);
    expect(consumedSeen).toBe(false);

    const soft = createFixture();
    let softSeen = false;
    const onSoft = (): void => {
      softSeen = true;
    };
    window.addEventListener("keydown", onSoft);
    soft.press({ key: "Enter", shiftKey: true });
    window.removeEventListener("keydown", onSoft);
    expect(softSeen).toBe(true);
  });

  it("retires a prompt-only conversion offer on a send click", () => {
    const fixture = createFixture({
      platform: PLATFORMS.chatgpt,
      hasConversionOffer: true,
    });

    const event = fixture.clickSendButton();

    expect(fixture.dismissConversionOffer).toHaveBeenCalledTimes(1);
    // The click must reach the site: the offer never owned the send.
    expect(event.defaultPrevented).toBe(false);
    expect(fixture.fuseAndSubmit).not.toHaveBeenCalled();
    expect(fixture.composer.triggerSendButton).not.toHaveBeenCalled();
    expect(fixture.isSubmitting()).toBe(false);
  });

  it("leaves unrelated clicks alone when only the offer is showing", () => {
    const fixture = createFixture({
      platform: PLATFORMS.chatgpt,
      hasConversionOffer: true,
    });
    // Not a send-like control, so the offer must stay put.
    const elsewhere = document.createElement("div");
    document.body.append(elsewhere);

    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    const handler = (received: Event): void => {
      fixture.utils.handleSendIntercept(received as MouseEvent);
    };
    elsewhere.addEventListener("click", handler);
    elsewhere.dispatchEvent(event);
    elsewhere.removeEventListener("click", handler);

    expect(fixture.dismissConversionOffer).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("sends oversized content as consecutive parts", () => {
    const fixture = createFixture({
      hasFiles: true,
      preparedParts: ["part one", "part two"],
    });

    fixture.press({ key: "Enter" });
    vi.advanceTimersByTime(5000);

    expect(fixture.writeNextPart).toHaveBeenCalledWith(
      fixture.input,
      "part two",
      1,
    );
    expect(fixture.finishSendSequence).toHaveBeenCalledWith(2, 2);
    // One resume at sequence start, one after the follow-up part is written,
    // and one from the final cleanup: each part keeps the observers live so
    // the tracker can see its user turn.
    expect(fixture.resumeObservers).toHaveBeenCalledTimes(3);
    expect(fixture.isSubmitting()).toBe(false);
  });

  it("does not send when the payload is refused", () => {
    const fixture = createFixture({ hasFiles: true, refused: true });

    const event = fixture.press({ key: "Enter" });
    vi.advanceTimersByTime(500);

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.composer.triggerSendButton).not.toHaveBeenCalled();
    expect(fixture.finishSendSequence).not.toHaveBeenCalled();
    expect(fixture.isSubmitting()).toBe(false);
  });

  it("stops a part sequence when the composer is no longer owned", () => {
    const fixture = createFixture({
      hasFiles: true,
      preparedParts: ["part one", "part two"],
    });
    // The virtual-file layer clears its sequence on navigation, so the next
    // write is a no-op; the loop must not click send on the new page.
    fixture.writeNextPart.mockReturnValue(false);

    fixture.press({ key: "Enter" });
    vi.advanceTimersByTime(5000);

    expect(fixture.writeNextPart).toHaveBeenCalledTimes(1);
    expect(fixture.composer.triggerSendButton).toHaveBeenCalledTimes(1);
    expect(fixture.finishSendSequence).toHaveBeenCalledWith(1, 2);
    // Sequence-start resume and the final cleanup resume only.
    expect(fixture.resumeObservers).toHaveBeenCalledTimes(2);
    expect(fixture.isSubmitting()).toBe(false);
  });
});
