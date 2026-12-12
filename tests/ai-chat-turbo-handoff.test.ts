// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLATFORMS } from "../scripts/ai-chat-turbo-engine/src/config";
import { setEngineActive } from "../scripts/ai-chat-turbo-engine/src/core/auth";
import type { ComposerUtils } from "../scripts/ai-chat-turbo-engine/src/core/composer";
import { createHandoffUtils } from "../scripts/ai-chat-turbo-engine/src/core/handoff";
import type { TurnRecord } from "../scripts/ai-chat-turbo-engine/src/core/turns";
import type { SendInterceptUtils } from "../scripts/ai-chat-turbo-engine/src/core/send";

const handoffText = [
  "[META]",
  "version: 1",
  "[TASK]",
  "objective: test",
  "[DECISIONS]",
  "confirmed: none",
  "[PROGRESS]",
  "done: none",
  "[ROLE]",
  "persona: assistant",
  "[CONTEXT]",
  "tools: none",
  "[OPEN_ISSUES]",
  "questions: none",
  "[KEY_ENTITIES]",
  "projects: none",
  "[HANDOFF_NOTES]",
  "none",
].join("\n");

function createFixture() {
  const composerRoot = document.createElement("div");
  composerRoot.className = "composer";
  const input = document.createElement("textarea");
  const sendControl = document.createElement("button");
  sendControl.setAttribute("aria-label", "Send");
  composerRoot.append(input, sendControl);
  document.body.append(composerRoot);
  sendControl.getClientRects = () => [new DOMRect(0, 0, 20, 20)] as unknown as DOMRectList;

  let currentTurns: Element[] = [];
  const composer: ComposerUtils = {
    getChatInput: () => input,
    findSendControl: () => sendControl,
    triggerSendButton: () => true,
    fallbackKeyboardSubmit: () => true,
    isSendLikeButton: () => true,
    getInputContainer: () => composerRoot,
    getComposerVisualBounds: () => ({ top: 0, left: 0, right: 0, width: 0 }),
    insertTextAtomic: (element, text) => {
      if (element instanceof HTMLTextAreaElement) element.value = text;
    },
    isStopControl: (control) =>
      control instanceof HTMLElement && control.getAttribute("aria-label") === "Stop",
  };
  const sendIntercept = {
    sendWithRetry: vi.fn((_element: HTMLElement, onComplete: (sent: boolean) => void) =>
      onComplete(true)),
  } as unknown as SendInterceptUtils;
  const clickNewChat = vi.fn();
  const newChat = document.createElement("button");
  newChat.textContent = "New chat";
  newChat.getClientRects = () => [new DOMRect(0, 0, 20, 20)] as unknown as DOMRectList;
  newChat.addEventListener("click", clickNewChat);
  document.body.append(newChat);

  const utils = createHandoffUtils({
    currentPlatform: PLATFORMS.chatgpt,
    composer,
    sendIntercept,
    turns: {
      getTurns: () => currentTurns,
      extractTurnText: (element: unknown) =>
        element instanceof Element ? element.textContent || "" : "",
      getTurnRole: (element: unknown) =>
        element instanceof Element &&
        element.getAttribute("data-message-author-role") === "user"
          ? "user"
          : "assistant",
    },
    isSubmitting: () => false,
    setSubmitting: vi.fn(),
  });

  function publishAssistantText(text: string): Element {
    const turn = document.createElement("div");
    turn.setAttribute("data-message-author-role", "assistant");
    turn.textContent = text;
    document.body.append(turn);
    currentTurns = [turn];
    const record: TurnRecord = { id: 1, element: turn, text };
    utils.notifyConversationChanged([record]);
    return turn;
  }

  return { clickNewChat, composerRoot, input, publishAssistantText, sendControl, utils };
}

describe("one-click handoff completion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setEngineActive(true);
    sessionStorage.clear();
    vi.spyOn(window, "alert").mockImplementation(() => {});
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    setEngineActive(false);
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("proceeds as soon as the indexed answer contains a complete package", async () => {
    const fixture = createFixture();
    fixture.utils.startOneClickHandoff();
    fixture.publishAssistantText(`${handoffText}\n[END]`);
    await vi.advanceTimersByTimeAsync(200);

    expect(fixture.clickNewChat).toHaveBeenCalledOnce();
  });

  it("uses the stop-to-send transition when the package omits [END]", async () => {
    const fixture = createFixture();
    fixture.utils.startOneClickHandoff();
    const stopControl = document.createElement("button");
    stopControl.textContent = "Stop";
    stopControl.setAttribute("aria-label", "Stop");
    stopControl.getClientRects = () => [new DOMRect(0, 0, 20, 20)] as unknown as DOMRectList;
    fixture.composerRoot.replaceChild(stopControl, fixture.sendControl);
    await Promise.resolve();

    fixture.publishAssistantText(handoffText);
    await vi.advanceTimersByTimeAsync(200);
    expect(fixture.clickNewChat).not.toHaveBeenCalled();

    stopControl.setAttribute("aria-label", "Send");
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(200);

    expect(fixture.clickNewChat).toHaveBeenCalledOnce();
  });
});
