// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MESSAGE_OVERHEAD_TOKENS,
  canSettleMessage,
  countMessageTokens,
  countTextTokens,
  createIncrementalTokenCounter,
  messageMark,
} from "../scripts/ai-chat-turbo-engine/src/core/message-tokens";
import {
  TOKEN_LEDGER_MAX_CONVERSATIONS,
  TOKEN_LEDGER_MAX_MESSAGES,
  forgetMessageMark,
  loadTokenLedger,
  pruneTokenLedger,
  recordMessageTokens,
  saveTokenLedger,
  sumConversationTokens,
  type TokenLedger,
} from "../scripts/ai-chat-turbo-engine/src/storage/token-ledger";
import { formatTokenCount } from "../scripts/ai-chat-turbo-engine/src/ui/hud";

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

beforeEach(() => {
  installMemoryStorage();
});

afterEach(() => {
  window.localStorage.clear();
});

describe("tokenizer", () => {
  it("returns zero for empty text", () => {
    expect(countTextTokens("")).toBe(0);
  });

  it("counts ASCII with the real BPE table", () => {
    expect(countTextTokens("hello world")).toBe(2);
    expect(countTextTokens("hello")).toBe(1);
  });

  it("counts Chinese with the same table", () => {
    expect(countTextTokens("你好世界")).toBe(5);
  });

  it("adds the chat format overhead per message", () => {
    expect(countMessageTokens("你好")).toBe(
      countTextTokens("你好") + MESSAGE_OVERHEAD_TOKENS,
    );
  });

  it("is deterministic for the same input", () => {
    const text = "fn main() { println!(\"hi\"); } 中文 mixed";
    expect(countTextTokens(text)).toBe(countTextTokens(text));
  });

  it("counts a growing answer incrementally exactly like the whole text", () => {
    const counter = createIncrementalTokenCounter();
    const full = "这是一段会持续增长的回答。\n```ts\nconst answer = 42;\n```\n";
    let text = "";
    for (const slice of full.match(/[\s\S]{1,7}/g) ?? []) {
      text += slice;
      expect(counter.update(text)).toBe(countTextTokens(text));
    }
  });

  it("never settles the trailing message of a chat by time alone", () => {
    expect(
      canSettleMessage({ followedByAnotherMessage: false, stillOnPage: true }),
    ).toBe(false);
    expect(
      canSettleMessage({ followedByAnotherMessage: true, stillOnPage: true }),
    ).toBe(true);
    expect(
      canSettleMessage({ followedByAnotherMessage: false, stillOnPage: false }),
    ).toBe(true);
  });
});

describe("message marks", () => {
  it("ignores whitespace differences from a re-render", () => {
    expect(messageMark("user", "hello   world\n")).toBe(
      messageMark("user", "hello world"),
    );
  });

  it("separates the same text by role", () => {
    expect(messageMark("user", "same")).not.toBe(
      messageMark("assistant", "same"),
    );
  });

  it("changes when a streaming answer grows", () => {
    expect(messageMark("assistant", "部分")).not.toBe(
      messageMark("assistant", "部分回答"),
    );
  });
});

describe("token ledger", () => {
  const scope = "chat.example.com/c/1";

  it("counts a message once even when the same mark is recorded twice", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "u:1",
      { input: 10, output: 0, settled: true },
      1,
    );
    const totals = recordMessageTokens(
      ledger,
      scope,
      "u:1",
      { input: 10, output: 0, settled: true },
      2,
    );
    expect(totals).toEqual({ inputTokens: 10, outputTokens: 0, totalTokens: 10 });
  });

  it("never replaces a settled entry", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "a:1",
      { input: 0, output: 50, settled: true },
      1,
    );
    recordMessageTokens(
      ledger,
      scope,
      "a:1",
      { input: 0, output: 500, settled: false },
      2,
    );
    expect(sumConversationTokens(ledger[scope]).outputTokens).toBe(50);
  });

  it("replaces an unsettled entry while an answer streams", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "a:1",
      { input: 0, output: 20, settled: false },
      1,
    );
    recordMessageTokens(
      ledger,
      scope,
      "a:1",
      { input: 0, output: 40, settled: false },
      2,
    );
    expect(sumConversationTokens(ledger[scope]).outputTokens).toBe(40);
  });

  it("forgets a provisional mark without touching settled ones", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "u:1",
      { input: 10, output: 0, settled: true },
      1,
    );
    recordMessageTokens(
      ledger,
      scope,
      "a:1",
      { input: 0, output: 30, settled: false },
      2,
    );
    forgetMessageMark(ledger, scope, "a:1");
    expect(sumConversationTokens(ledger[scope])).toEqual({
      inputTokens: 10,
      outputTokens: 0,
      totalTokens: 10,
    });
  });

  it("keeps a settled mark even when its element left the page", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "u:1",
      { input: 10, output: 0, settled: true },
      1,
    );
    // Navigation drops provisional marks; a settled one is already history
    // that the page can no longer re-measure, so it must survive.
    forgetMessageMark(ledger, scope, "u:1");
    expect(sumConversationTokens(ledger[scope])).toEqual({
      inputTokens: 10,
      outputTokens: 0,
      totalTokens: 10,
    });
  });

  it("restores totals after leaving and re-entering the conversation", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "u:1",
      { input: 12, output: 0, settled: true },
      1,
    );
    recordMessageTokens(
      ledger,
      scope,
      "a:1",
      { input: 0, output: 34, settled: true },
      2,
    );
    saveTokenLedger(ledger);

    const reopened = loadTokenLedger();
    expect(sumConversationTokens(reopened[scope])).toEqual({
      inputTokens: 12,
      outputTokens: 34,
      totalTokens: 46,
    });
  });

  it("keeps conversations isolated from each other", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "u:1",
      { input: 7, output: 0, settled: true },
      1,
    );
    recordMessageTokens(
      ledger,
      "chat.example.com/c/2",
      "u:1",
      { input: 9, output: 0, settled: true },
      2,
    );
    expect(sumConversationTokens(ledger[scope]).inputTokens).toBe(7);
    expect(
      sumConversationTokens(ledger["chat.example.com/c/2"]).inputTokens,
    ).toBe(9);
  });

  it("drops the least recently used conversations beyond the cap", () => {
    const ledger: TokenLedger = {};
    for (let index = 0; index <= TOKEN_LEDGER_MAX_CONVERSATIONS; index++) {
      recordMessageTokens(
        ledger,
        "scope-" + index,
        "u:1",
        { input: 1, output: 0, settled: true },
        index,
      );
    }
    pruneTokenLedger(ledger);
    expect(Object.keys(ledger)).toHaveLength(TOKEN_LEDGER_MAX_CONVERSATIONS);
    expect(ledger["scope-0"]).toBeUndefined();
  });

  it("caps the marks kept per conversation", () => {
    const ledger: TokenLedger = {};
    for (let index = 0; index < TOKEN_LEDGER_MAX_MESSAGES + 5; index++) {
      recordMessageTokens(
        ledger,
        scope,
        "m-" + index,
        { input: 1, output: 0, settled: true },
        index,
      );
    }
    expect(Object.keys(ledger[scope].entries)).toHaveLength(
      TOKEN_LEDGER_MAX_MESSAGES,
    );
    expect(ledger[scope].entries["m-0"]).toBeUndefined();
    expect(
      ledger[scope].entries["m-" + (TOKEN_LEDGER_MAX_MESSAGES + 4)],
    ).toBeDefined();
  });

  it("caps only final messages and keeps the accumulated total", () => {
    const ledger: TokenLedger = {};
    for (let index = 0; index < TOKEN_LEDGER_MAX_MESSAGES; index++) {
      recordMessageTokens(
        ledger,
        scope,
        "m-" + index,
        { input: 1, output: 0, settled: true },
        index,
      );
    }
    // A long answer rewrites its provisional mark many times.
    for (let slice = 0; slice < 50; slice++) {
      recordMessageTokens(
        ledger,
        scope,
        "streaming",
        { input: 0, output: slice, settled: false },
        10_000 + slice,
      );
    }
    recordMessageTokens(
      ledger,
      scope,
      "m-final",
      { input: 1, output: 0, settled: true },
      20_000,
    );
    expect(ledger[scope].entries["streaming"]).toBeDefined();
    expect(ledger[scope].entries["m-0"]).toBeUndefined();
    expect(sumConversationTokens(ledger[scope]).inputTokens).toBe(
      TOKEN_LEDGER_MAX_MESSAGES,
    );
  });

  it("keeps a settled total when an answer is still streaming on exit", () => {
    const ledger: TokenLedger = {};
    recordMessageTokens(
      ledger,
      scope,
      "u:1",
      { input: 20, output: 0, settled: true },
      1,
    );
    recordMessageTokens(
      ledger,
      scope,
      "a:1",
      { input: 0, output: 80, settled: false },
      2,
    );
    forgetMessageMark(ledger, scope, "a:1");
    saveTokenLedger(ledger);
    expect(sumConversationTokens(loadTokenLedger()[scope])).toEqual({
      inputTokens: 20,
      outputTokens: 0,
      totalTokens: 20,
    });
  });

  it("ignores malformed stored payloads", () => {
    window.localStorage.setItem("ai_turbo_token_ledger", "{not json");
    expect(loadTokenLedger()).toEqual({});
  });
});

describe("token count formatting", () => {
  it("keeps small counts exact and compacts large ones", () => {
    expect(formatTokenCount(0)).toBe("0");
    expect(formatTokenCount(1234)).toBe("1234");
    expect(formatTokenCount(12_345)).toBe("12.3k");
    expect(formatTokenCount(2_500_000)).toBe("2.5M");
  });

  it("clamps invalid input", () => {
    expect(formatTokenCount(-5)).toBe("0");
    expect(formatTokenCount(Number.NaN)).toBe("0");
  });
});
