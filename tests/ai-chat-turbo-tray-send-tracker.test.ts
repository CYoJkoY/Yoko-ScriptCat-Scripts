// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTraySendTracker,
  type TraySendTrackerDeps,
} from "../scripts/ai-chat-turbo-engine/src/core/tray-send-tracker";

type TurnKind = "user" | "assistant";

function makeTurn(kind: TurnKind): Element {
  const turn = document.createElement("div");
  turn.setAttribute("data-role", kind);
  return turn;
}

function createTracker(overrides: Partial<TraySendTrackerDeps> = {}): {
  tracker: ReturnType<typeof createTraySendTracker>;
  onMessageSent: ReturnType<typeof vi.fn>;
} {
  const onMessageSent = vi.fn();
  const tracker = createTraySendTracker({
    isUserTurn: (turn) => turn.getAttribute("data-role") === "user",
    isTrayVisible: () => true,
    onMessageSent,
    ...overrides,
  });
  return { tracker, onMessageSent };
}

describe("tray send tracker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  it("records a baseline on the first pass without firing", () => {
    const { tracker, onMessageSent } = createTracker();

    tracker.observe([makeTurn("user"), makeTurn("assistant")]);

    expect(onMessageSent).not.toHaveBeenCalled();
  });

  it("retires the tray when a user turn is appended", () => {
    const { tracker, onMessageSent } = createTracker();
    const first = makeTurn("user");
    const reply = makeTurn("assistant");
    tracker.observe([first, reply]);

    tracker.observe([first, reply, makeTurn("user")]);

    expect(onMessageSent).toHaveBeenCalledTimes(1);
  });

  it("does not fire when older history is prepended above the anchor", () => {
    const { tracker, onMessageSent } = createTracker();
    const first = makeTurn("user");
    const reply = makeTurn("assistant");
    tracker.observe([first, reply]);

    // Scrolling up lazily prepends an older user/assistant pair.
    tracker.observe([makeTurn("user"), makeTurn("assistant"), first, reply]);

    expect(onMessageSent).not.toHaveBeenCalled();
  });

  it("does not fire when only an assistant turn is appended", () => {
    const { tracker, onMessageSent } = createTracker();
    const first = makeTurn("user");
    tracker.observe([first]);

    tracker.observe([first, makeTurn("assistant")]);

    expect(onMessageSent).not.toHaveBeenCalled();
  });

  it("fires when the transcript is rebuilt with an extra user turn", () => {
    const { tracker, onMessageSent } = createTracker();
    tracker.observe([makeTurn("user")]);

    // The host tears the list down and remounts it, losing the anchor, while
    // adding the just-sent turn.
    tracker.observe([makeTurn("user"), makeTurn("user")]);

    expect(onMessageSent).toHaveBeenCalledTimes(1);
  });

  it("stays silent when a rebuilt transcript keeps the same user count", () => {
    const { tracker, onMessageSent } = createTracker();
    tracker.observe([makeTurn("user"), makeTurn("assistant")]);

    // Anchor is gone but no new user turn proves a send.
    tracker.observe([makeTurn("user"), makeTurn("assistant")]);

    expect(onMessageSent).not.toHaveBeenCalled();
  });

  it("skips retirement when the tray is already gone", () => {
    const { tracker, onMessageSent } = createTracker({
      isTrayVisible: () => false,
    });
    const first = makeTurn("user");
    tracker.observe([first]);

    tracker.observe([first, makeTurn("user")]);

    expect(onMessageSent).not.toHaveBeenCalled();
  });

  it("forgets the baseline after reset", () => {
    const { tracker, onMessageSent } = createTracker();
    tracker.observe([makeTurn("user")]);
    tracker.reset();

    // The first pass after a reset is a baseline again, not a send.
    tracker.observe([makeTurn("user"), makeTurn("user")]);

    expect(onMessageSent).not.toHaveBeenCalled();
  });

  it("still fires on a later send after a reset baseline", () => {
    const { tracker, onMessageSent } = createTracker();
    tracker.observe([makeTurn("user")]);
    tracker.reset();
    const baseline = makeTurn("user");
    tracker.observe([baseline]);

    tracker.observe([baseline, makeTurn("user")]);

    expect(onMessageSent).toHaveBeenCalledTimes(1);
  });

  it("counts a send even when the tray is already gone", () => {
    const { tracker } = createTracker({ isTrayVisible: () => false });
    const first = makeTurn("user");
    tracker.observe([first]);
    tracker.observe([first, makeTurn("user")]);

    expect(tracker.sentCount()).toBe(1);
  });

  it("resolves a waiter once a newer send is confirmed", () => {
    const { tracker } = createTracker();
    const first = makeTurn("user");
    tracker.observe([first]);
    const done = vi.fn();

    tracker.waitForSendAfter(0, 1000, done);
    tracker.observe([first, makeTurn("user")]);
    vi.advanceTimersByTime(150);

    expect(done).toHaveBeenCalledWith(true);
  });

  it("fails a waiter that times out", () => {
    const { tracker } = createTracker();
    const done = vi.fn();

    tracker.waitForSendAfter(0, 500, done);
    vi.advanceTimersByTime(600);

    expect(done).toHaveBeenCalledWith(false);
  });
});
