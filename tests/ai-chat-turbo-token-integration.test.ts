// @vitest-environment jsdom
/// <reference types="vitest/jsdom" />
/// <reference path="../scripts/ai-chat-turbo-engine/src/build-constants.d.ts" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STORAGE_KEY_TOKEN_LEDGER,
  TOKEN_COUNT_START_DELAY,
} from "../scripts/ai-chat-turbo-engine/src/config";
import { HUD_ID } from "../scripts/ai-chat-turbo-engine/src/config";

/*
 * Drives the real engine against a ChatGPT-shaped transcript and checks the
 * cumulative ledger end to end: a message is counted once, a reopened chat
 * restores its totals instead of counting the same messages again, and a
 * growing answer replaces its provisional count.
 */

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

function transcript(): Element {
  const list = document.createElement("ol");
  list.setAttribute("data-conversation-transcript", "");
  return list;
}

function message(
  role: "user" | "assistant",
  text: string,
  messageId: string,
): Element {
  const item = document.createElement("li");
  item.setAttribute("data-message-role", role);
  if (messageId) item.setAttribute("data-message-id", messageId);
  const body = document.createElement("div");
  body.textContent = text;
  item.append(body);
  return item;
}

function hudShadowRoot(): ShadowRoot {
  const hud = document.getElementById(HUD_ID);
  const shadow = hud?.shadowRoot;
  if (!shadow) throw new Error("HUD shadow root is not mounted");
  return shadow;
}

function statusValue(label: string): string {
  const items = Array.from(
    hudShadowRoot().querySelectorAll(".status-item"),
  );
  for (const item of items) {
    if (item.querySelector(".status-label")?.textContent === label) {
      return item.querySelector(".status-value")?.textContent ?? "";
    }
  }
  return "";
}

async function pump(frames: number): Promise<void> {
  for (let index = 0; index < frames; index++) {
    await vi.advanceTimersByTimeAsync(500);
  }
}

/*
 * `initializeEngine` keeps page-lifetime singletons (engine active flag,
 * patched history), so each case loads a fresh module instance instead of
 * inheriting the previous case's page.
 */
async function bootEngine(): Promise<void> {
  vi.resetModules();
  await import("../scripts/ai-chat-turbo-engine/src/lifecycle").then(
    ({ initializeEngine }) => initializeEngine(),
  );
}

/*
 * Navigate the way the engine sees a chat switch: replace the path and emit
 * the history event its patched `pushState` would emit after the site changes
 * routes. Everything in the page (HUD, observer, ledger) stays alive, which is
 * exactly the "leave the chat, come back" case.
 */
async function openChat(path: string): Promise<void> {
  window.history.pushState({}, "", path);
  await pump(2);
}

function ledgerTotals(scope = window.location.host + window.location.pathname + window.location.search): {
  input: number;
  output: number;
} {
  const raw = window.localStorage.getItem(STORAGE_KEY_TOKEN_LEDGER);
  const ledger = raw
    ? (JSON.parse(raw) as Record<string, unknown>)[scope]
    : undefined;
  let input = 0;
  let output = 0;
  const entries =
    (ledger as { entries?: Record<string, { inputTokens?: number; outputTokens?: number }> } | undefined)
      ?.entries ?? {};
  for (const entry of Object.values(entries)) {
    input += entry.inputTokens ?? 0;
    output += entry.outputTokens ?? 0;
  }
  return { input, output };
}

beforeEach(() => {
  vi.useFakeTimers();
  installMemoryStorage();
  jsdom.reconfigure({ url: "https://chatgpt.com/" });
  document.body.innerHTML = "";
  // jsdom has no layout: every element would report zero client rects and
  // the engine would treat the transcript as hidden.
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue({
    length: 1,
    item: () => null,
    [Symbol.iterator]: function* () {},
  } as unknown as DOMRectList);
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("cumulative token ledger in the engine", () => {
  /*
   * Each case boots the whole engine, and a fresh module instance rebuilds the
   * ~1 MB BPE vocabulary. Under the full parallel suite that exceeds the 5 s
   * default, so these integration cases get an explicit budget.
   */
  const integrationTimeout = 20000;

  it("shows the restored ledger before deferring the first token count", async () => {
    window.localStorage.setItem(
      STORAGE_KEY_TOKEN_LEDGER,
      JSON.stringify({
        "chatgpt.com/c/deferred-count": {
          entries: {
            "id:earlier-user": {
              inputTokens: 123,
              outputTokens: 0,
              settled: true,
              ts: 1,
            },
            "id:earlier-answer": {
              inputTokens: 0,
              outputTokens: 456,
              settled: true,
              ts: 2,
            },
          },
          order: ["id:earlier-user", "id:earlier-answer"],
          ts: 2,
        },
      }),
    );
    window.history.replaceState({}, "", "/c/deferred-count");
    const list = transcript();
    list.append(message("user", "new prompt", "new-user"));
    document.body.append(list);

    await bootEngine();
    expect(statusValue("输入 token")).toBe("123");
    expect(statusValue("输出 token")).toBe("456");
    // 579 of the 300,000 default limit rounds down to 0%, which still proves
    // the restored ledger reached the HUD before the deferred first count.
    expect(hudShadowRoot().querySelector(".usage-detail")?.textContent).toBe(
      "579 / 300,000 tokens",
    );
    expect(hudShadowRoot().querySelector(".turbo-count")?.textContent).toBe(
      "0%",
    );

    await vi.advanceTimersByTimeAsync(TOKEN_COUNT_START_DELAY - 100);
    expect(statusValue("输入 token")).toBe("123");
    await vi.advanceTimersByTimeAsync(300);
    expect(Number(statusValue("输入 token"))).toBeGreaterThan(123);
  }, integrationTimeout);

  it("counts a chat once and restores it when the chat is reopened", async () => {
    window.history.replaceState({}, "", "/c/example-chat");
    const list = transcript();
    list.append(
      message("user", "hello world", ""),
      message("assistant", "你好世界", ""),
    );
    document.body.append(list);

    await bootEngine();
    await pump(12);
    const firstInput = statusValue("输入 token");
    const firstOutput = statusValue("输出 token");
    expect(Number(firstInput)).toBeGreaterThan(0);
    expect(Number(firstOutput)).toBeGreaterThan(0);

    // Leave the chat: a real route change swaps the transcript too.
    document.body.innerHTML = "";
    await openChat("/c/other-chat");
    /*
     * The answer is the trailing message, so it may still be streaming and is
     * never settled by a timer. Leaving keeps the settled user message and
     * drops the provisional answer, which is re-measured when the chat comes
     * back instead of being trusted as final.
     */
    expect(ledgerTotals("chatgpt.com/c/example-chat")).toEqual({
      input: Number(firstInput),
      output: Number(firstOutput),
    });
    expect(statusValue("输入 token")).toBe("0");

    // Reopening the chat mounts the same messages again.
    const reopened = transcript();
    reopened.append(
      message("user", "hello world", ""),
      message("assistant", "你好世界", ""),
    );
    document.body.append(reopened);
    await openChat("/c/example-chat");
    await pump(12);

    // Re-measured from the same markup, so the numbers match exactly.
    expect(statusValue("输入 token")).toBe(firstInput);
    expect(statusValue("输出 token")).toBe(firstOutput);
    const totals = ledgerTotals();
    // The reopened answer is provisional again: counted once, not twice.
    expect(totals.input).toBe(Number(firstInput));
    expect(totals.output).toBe(Number(firstOutput));
  }, integrationTimeout);

  it("restores persisted totals on a fresh page load", async () => {
    // A previous visit left this ledger behind in localStorage.
    window.localStorage.setItem(
      STORAGE_KEY_TOKEN_LEDGER,
      JSON.stringify({
        "chatgpt.com/c/restored-chat": {
          entries: {
            "id:earlier-user": {
              inputTokens: 123,
              outputTokens: 0,
              settled: true,
              ts: 1,
            },
            "id:earlier-answer": {
              inputTokens: 0,
              outputTokens: 456,
              settled: true,
              ts: 2,
            },
          },
          order: ["id:earlier-user", "id:earlier-answer"],
          ts: 2,
        },
      }),
    );
    window.history.replaceState({}, "", "/c/restored-chat");
    document.body.append(transcript());

    await bootEngine();
    await pump(12);

    expect(statusValue("输入 token")).toBe("123");
    expect(statusValue("输出 token")).toBe("456");
  }, integrationTimeout);

  it("replaces a provisional count while an answer grows", async () => {
    window.history.replaceState({}, "", "/c/growing-answer");
    const list = transcript();
    const answer = message("assistant", "第一段", "");
    list.append(message("user", "你好", ""), answer);
    document.body.append(list);

    await bootEngine();
    await pump(12);
    const before = Number(statusValue("输出 token"));
    answer.querySelector("div")!.textContent = "第一段，然后继续输出更多内容。";
    await pump(12);
    expect(Number(statusValue("输出 token"))).toBeGreaterThan(before);
    const grown = statusValue("输出 token");
    answer.replaceWith(message("assistant", "第一段，然后继续输出更多内容。", ""));
    await pump(12);
    expect(statusValue("输出 token")).toBe(grown);
    expect(ledgerTotals().output).toBe(Number(grown));
  }, integrationTimeout);

  it("keeps totals when virtual scrolling removes and remounts duplicate DOM nodes", async () => {
    window.history.replaceState({}, "", "/c/virtual-history");
    const list = transcript();
    list.append(message("user", "hello world", "u1"), message("assistant", "你好世界", "a1"));
    document.body.append(list);
    await bootEngine();
    await pump(12);
    const before = ledgerTotals();
    list.prepend(message("user", "hello world", "u1"));
    await pump(12);
    expect(ledgerTotals()).toEqual(before);
    list.replaceChildren();
    await pump(12);
    expect(ledgerTotals()).toEqual(before);
    list.append(message("user", "hello world", "u1"), message("assistant", "你好世界", "a1"));
    await pump(12);
    expect(ledgerTotals()).toEqual(before);
    expect(Number(statusValue("输出 token"))).toBe(before.output);
  }, integrationTimeout);
});
