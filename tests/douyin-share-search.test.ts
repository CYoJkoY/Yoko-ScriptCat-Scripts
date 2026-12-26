// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { autoShare } from "../scripts/douyin-four-actions/src/auto-share";
import { lookupShareAccount, resolveShareAccount } from "../scripts/douyin-four-actions/src/share-search";

let controller: AbortController;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = "";
  controller = new AbortController();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const id = new URL(String(input)).searchParams.get("keyword") ?? "";
    return new Response(JSON.stringify({ status_code: 0, user_list: [{ user_info: {
      unique_id: id, sec_uid: `sec_${id}`, uid: `uid_${id}`, nickname: `nick_${id}`,
    } }] }));
  }));
});

afterEach(() => {
  controller.abort();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function searchablePanel(accounts = Array.from({ length: 8 }, (_, index) => `friend_${index}`)) {
  const share = document.createElement("button");
  share.dataset["e2e"] = "video-player-share";
  document.body.append(share);
  const panel = document.createElement("div");
  panel.dataset["e2e"] = "video-share-container";
  panel.innerHTML = '<span>分享给朋友</span><input placeholder="搜索"><div class="results"></div>';
  const results = panel.querySelector<HTMLElement>(".results")!;
  const sent: string[] = [];
  const searched: string[] = [];
  const openedProfile = vi.fn();
  const onSend = vi.fn();
  let searchDelay = 100;
  let renderResult = (query: string): string[] => accounts.includes(query) ? [query] : [];
  let exposeId = true;
  const render = (ids: string[]): void => {
    results.replaceChildren();
    for (const id of ids) {
      const row = document.createElement("div");
      row.innerHTML = `<a href="/user/sec_${id}"><img alt="好友头像"></a><span>好友昵称</span><button data-userid="uid_${id}">分享</button>`;
      row.querySelector("a")!.setAttribute("href", `/user/sec_${id}`);
      row.querySelector("a")!.addEventListener("click", (event) => { event.preventDefault(); openedProfile(); });
      Object.defineProperty(row, "__reactProps$fixture", { configurable: true, value: { user: {
        sec_uid: `sec_${id}`, ...(exposeId ? { unique_id: id } : {}),
      } } });
      const send = row.querySelector("button")!;
      if (sent.includes(id)) send.textContent = "捎句话";
      send.addEventListener("click", () => {
        sent.push(id);
        render(ids);
        onSend(id);
      });
      results.append(row);
    }
  };
  const bindInput = (input: HTMLInputElement): void => {
    input.addEventListener("input", () => {
      const query = input.value;
      searched.push(query);
      const match = query.startsWith("nick_") ? query.slice(5) : query;
      window.setTimeout(() => render(renderResult(match)), searchDelay);
    });
  };
  bindInput(panel.querySelector("input")!);
  render(["unrelated_0", "unrelated_1", "unrelated_2"]);
  share.addEventListener("mouseover", () => document.body.append(panel));
  return {
    share, panel, results, sent, searched, openedProfile, onSend, accounts, render,
    replaceInput(): void {
      const input = document.createElement("input");
      input.placeholder = "搜索";
      panel.querySelector("input")!.replaceWith(input);
      bindInput(input);
    },
    setSearchDelay(value: number): void { searchDelay = value; },
    setResults(value: (query: string) => string[]): void { renderResult = value; },
    hideIds(): void { exposeId = false; render(["unrelated_0", "unrelated_1", "unrelated_2"]); },
  };
}

describe("native recipient search", () => {
  it.each([0, 1])("reports an explicitly blocked lookup even with status code %s and matching user data", async (statusCode) => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      status_code: statusCode, status_msg: "blocked", user_list: [{ user_info: {
        unique_id: "Vicky94677", sec_uid: "sec_vicky94677", uid: "uid_vicky94677", nickname: "好友",
      } }],
    })));
    expect(await lookupShareAccount("vicky94677", controller.signal)).toEqual({ status: "blocked" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    { payload: { status_code: 0, user_list: [] }, status: "empty" },
    { payload: { status_code: 1 }, status: "unavailable" },
    { payload: { status_code: 0, user_list: [
      { user_info: { unique_id: "Vicky94677", sec_uid: "sec_a", nickname: "A" } },
      { user_info: { unique_id: "Vicky94677", sec_uid: "sec_b", nickname: "B" } },
    ] }, status: "ambiguous" },
  ])("distinguishes $status from a blocked account search", async ({ payload, status }) => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify(payload)));
    expect(await lookupShareAccount("vicky94677", controller.signal)).toEqual({ status });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports verification blocking without sending to an unverified UID-only row, then continues to the next account", async () => {
    const page = searchablePanel(["vicky94677", "friend_1"]);
    page.hideIds();
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const id = new URL(String(input)).searchParams.get("keyword");
      return new Response(JSON.stringify(id === "vicky94677"
        ? { status_code: 0, status_msg: "blocked" }
        : { status_code: 0, user_list: [{ user_info: {
          unique_id: id, sec_uid: `sec_${id}`, uid: `uid_${id}`, nickname: `nick_${id}`,
        } }] }));
    });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(14_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.recipients).toEqual([
      { douyinId: "vicky94677", status: "failed", reason: expect.stringContaining("账号搜索被抖音拦截") },
      { douyinId: "friend_1", status: "sent" },
    ]);
    expect(result.message).toContain("完成页面验证后重试");
    expect(page.sent).toEqual(["friend_1"]);
    expect(page.openedProfile).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears a stale nickname filter and verifies Vicky94677 by UID in the full list", async () => {
    const page = searchablePanel(["vicky94677"]);
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ status_code: 0, user_list: [{ user_info: {
      unique_id: "Vicky94677", sec_uid: "sec_vicky94677", uid: "uid_vicky94677", nickname: "过期昵称",
    } }] })));
    page.setResults((query) => query === "" ? ["vicky94677"] : []);
    const hideProfiles = (): void => {
      for (const row of page.results.children) {
        Object.defineProperty(row, "__reactProps$fixture", { configurable: true, value: {} });
        row.querySelector("a")!.removeAttribute("href");
      }
    };
    const observer = new MutationObserver(hideProfiles);
    observer.observe(page.results, { childList: true });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(6000);
    controller.abort();
    const result = await pending;
    observer.disconnect();
    expect(result.status, result.message).toBe("sent");
    expect(page.sent).toEqual(["vicky94677"]);
    expect(page.searched).toEqual(["过期昵称", ""]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(page.openedProfile).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("traverses the full virtualized list even when the panel has a search input", async () => {
    const page = searchablePanel(["vicky94677"]);
    page.results.style.overflowY = "auto";
    Object.defineProperties(page.results, {
      clientHeight: { value: 200 },
      scrollHeight: { value: 800 },
    });
    page.setResults((query) => query === "" ? ["unrelated_0"] : []);
    page.results.addEventListener("scroll", () => {
      page.render(page.results.scrollTop >= 320 ? ["vicky94677"] : ["unrelated_0"]);
    });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(6000);
    controller.abort();
    const result = await pending;
    expect(result.status, result.message).toBe("sent");
    expect(page.sent).toEqual(["vicky94677"]);
    expect(page.searched).toEqual(["nick_vicky94677", ""]);
    expect(page.results.scrollTop).toBeGreaterThanOrEqual(320);
    expect(page.openedProfile).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives nickname filtering its own wait after a slow account lookup", async () => {
    const page = searchablePanel(["vicky94677"]);
    page.setSearchDelay(1500);
    vi.mocked(fetch).mockImplementation(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 1200));
      return new Response(JSON.stringify({ status_code: 0, user_list: [{ user_info: {
        unique_id: "Vicky94677", sec_uid: "sec_vicky94677", uid: "uid_vicky94677", nickname: "nick_vicky94677",
      } }] }));
    });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(6000);
    controller.abort();
    const result = await pending;
    expect(result.status, result.message).toBe("sent");
    expect(page.sent).toEqual(["vicky94677"]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never substitutes a same-name account when falling back to the full list", async () => {
    const page = searchablePanel(["vicky94677"]);
    page.setResults((query) => query === "" ? ["different_99"] : []);
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(11_000);
    const result = await pending;
    expect(result.status).toBe("failed");
    expect(page.searched).toEqual(["nick_vicky94677", ""]);
    expect(page.sent).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(page.openedProfile).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sends eight UID-only same-name rows without filtering or fetching unrelated profiles", async () => {
    const page = searchablePanel();
    page.hideIds();
    page.render(page.accounts);
    const hideProfiles = (): void => {
      for (const row of page.results.children) {
        Object.defineProperty(row, "__reactProps$fixture", { configurable: true, value: {} });
        row.querySelector("a")!.removeAttribute("href");
      }
    };
    hideProfiles();
    page.onSend.mockImplementation(hideProfiles);
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(2500);
    const result = await pending;
    expect(result.status).toBe("sent");
    expect(page.sent).toEqual(page.accounts);
    expect(page.searched).toEqual([]);
    expect(vi.mocked(fetch).mock.calls).toHaveLength(8);
    expect(result.recipients?.map((recipient) => recipient.status)).toEqual(Array(8).fill("sent"));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not use a nickname alone as proof of a configured account", async () => {
    const page = searchablePanel(["friend_0"]);
    page.hideIds();
    page.panel.querySelector("input")!.remove();
    for (const row of page.results.children) {
      Object.defineProperty(row, "__reactProps$fixture", { configurable: true, value: {} });
      row.querySelector("a")!.removeAttribute("href");
    }
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      status_code: 0, user_list: [{ user_info: {
        unique_id: "friend_0", sec_uid: "expected_sec", nickname: "好友昵称",
      } }],
    })));
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect((await pending).status).toBe("failed");
    expect(page.sent).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("limits concurrent lookups without delaying visible friends", async () => {
    const page = searchablePanel();
    page.render(["friend_7"]);
    const requests = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    expect(requests).toHaveBeenCalledTimes(6);
    expect(page.sent).toEqual(["friend_7"]);
    controller.abort();
    expect((await pending).status).toBe("submitted");
    expect(requests.mock.calls.every(([, options]) => options?.signal?.aborted)).toBe(true);
  });

  it("continues to a later panel identity when an earlier account lookup never settles", async () => {
    const page = searchablePanel(["friend_0", "friend_1"]);
    page.render(["friend_1"]);
    page.setResults(() => ["friend_1"]);
    const request = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(11_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(page.sent).toEqual(["friend_1"]);
    expect(result.recipients).toEqual([
      { douyinId: "friend_0", status: "failed", reason: expect.any(String) },
      { douyinId: "friend_1", status: "sent" },
    ]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not request account lookup when the caller has already cancelled", async () => {
    controller.abort();
    expect(await resolveShareAccount("friend_0", controller.signal)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("bounds an account response body that never finishes", async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: true, json: () => new Promise(() => {}) } as unknown as Response);
    const pending = resolveShareAccount("friend_0", controller.signal);
    await vi.advanceTimersByTimeAsync(5100);
    expect(await pending).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("searches exact configured IDs past the three recent contacts, without opening profiles or fetching unrelated users", async () => {
    const page = searchablePanel();
    const request = vi.spyOn(globalThis, "fetch");
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(20_000);
    const result = await pending;
    expect(result.status, result.message).toBe("sent");
    expect(page.sent).toEqual(page.accounts);
    expect(new Set(page.searched)).toEqual(new Set(page.accounts.map((id) => `nick_${id}`)));
    expect(request.mock.calls.map(([input]) => new URL(String(input)).searchParams.get("keyword"))).toEqual(page.accounts);
    expect(page.openedProfile).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reapplies the target query after the third send closes the panel and the fourth replaces the input", async () => {
    const page = searchablePanel();
    page.onSend.mockImplementation(() => {
      if (page.sent.length === 3) { page.panel.remove(); page.replaceInput(); }
      if (page.sent.length === 4) page.replaceInput();
    });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(20_000);
    const result = await pending;
    expect(result.status, result.message).toBe("submitted");
    expect(page.sent).toEqual(page.accounts);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves a configured Douyin ID to the exact account and nickname", async () => {
    const resolved = await resolveShareAccount("friend_0", controller.signal);
    expect(resolved).toEqual({
      douyinId: "friend_0", secUid: "sec_friend_0", userId: "uid_friend_0", nickname: "nick_friend_0",
    });
    expect(new URL(String(vi.mocked(fetch).mock.calls[0][0])).pathname).toBe("/aweme/v1/web/discover/search/");
  });

  it("does not resolve a fuzzy or ambiguous user search to an account", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status_code: 0, user_list: [
      { user_info: { unique_id: "friend_0", sec_uid: "sec_a", nickname: "A" } },
      { user_info: { unique_id: "friend_0", sec_uid: "sec_b", nickname: "B" } },
    ] })));
    expect(await resolveShareAccount("friend_0", controller.signal)).toBeNull();
  });

  it("deduplicates search entries for the same exact account", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status_code: 0, user_list: [
      { user_info: { unique_id: "Vicky94677", sec_uid: "sec_vicky", nickname: "旧昵称" } },
      { user_info: { unique_id: "Vicky94677", sec_uid: "sec_vicky", uid: "1234567890123456789", nickname: "新昵称" } },
    ] })));
    expect(await resolveShareAccount("vicky94677", controller.signal)).toEqual({
      douyinId: "vicky94677", secUid: "sec_vicky", userId: "1234567890123456789", nickname: "新昵称",
    });
  });

  it("rejects conflicting UIDs even when duplicate search entries share a sec_uid", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status_code: 0, user_list: [
      { user_info: { unique_id: "Vicky94677", sec_uid: "sec_vicky", uid: "123", nickname: "好友" } },
      { user_info: { unique_id: "Vicky94677", sec_uid: "sec_vicky", uid: "456", nickname: "好友" } },
    ] })));
    expect(await resolveShareAccount("vicky94677", controller.signal)).toBeNull();
  });

  it("does not use a rounded numeric UID as an exact identity", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('{"status_code":0,"user_list":[{"user_info":{"unique_id":"Vicky94677","sec_uid":"sec_vicky","uid":1234567890123456789,"nickname":"好友"}}]}'));
    expect(await resolveShareAccount("vicky94677", controller.signal)).toEqual({
      douyinId: "vicky94677", secUid: "sec_vicky", userId: null, nickname: "好友",
    });
  });

  it("continues with later recipients when one search result is unavailable", async () => {
    const page = searchablePanel();
    page.setResults((query) => query === "friend_3" ? [] : [query]);
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(60_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("friend_3");
    expect(page.sent).toEqual(page.accounts.filter((id) => id !== "friend_3"));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("matches a panel row by its own user ID without relying on panel search", async () => {
    const page = searchablePanel(["friend_0"]);
    page.hideIds();
    page.render(["friend_0"]);
    page.panel.querySelector("input")!.remove();
    const request = vi.spyOn(globalThis, "fetch");
    const pending = autoShare(page.share, ["friend_0"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(3000);
    const result = await pending;
    expect(result.status).toBe("sent");
    expect(page.sent).toEqual(["friend_0"]);
    expect(page.searched).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits for delayed search results and never sends a stale result for another query", async () => {
    const page = searchablePanel();
    page.setSearchDelay(1200);
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(35_000);
    expect((await pending).status).toBe("sent");
    expect(page.sent).toEqual(page.accounts);
  });

  it("stops after three sends when cancelled and ignores subsequent search results", async () => {
    const page = searchablePanel();
    page.onSend.mockImplementation(() => { if (page.sent.length === 3) controller.abort(); });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(20_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("3/8");
    expect(page.sent).toEqual(page.accounts.slice(0, 3));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves only the configured account when the panel has no search field", async () => {
    const page = searchablePanel();
    page.hideIds();
    page.panel.querySelector("input")!.remove();
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
    const pending = autoShare(page.share, ["friend_0"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect((await pending).status).toBe("failed");
    expect(request).toHaveBeenCalledTimes(1);
    expect(new URL(String(request.mock.calls[0][0])).searchParams.get("keyword")).toBe("friend_0");
    expect(page.sent).toEqual([]);
  });

  it("uses the native input setter without marking a React-controlled value as already handled", async () => {
    const page = searchablePanel(["friend_0"]);
    const input = page.panel.querySelector("input")!;
    const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    const trackedSetter = vi.fn((value: string) => native.set!.call(input, value));
    Object.defineProperty(input, "value", { get: () => native.get!.call(input), set: trackedSetter });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await pending).status).toBe("sent");
    expect(trackedSetter).not.toHaveBeenCalled();
    expect(page.searched).toEqual(["nick_friend_0"]);
  });

  it("does not repeat the account lookup across identity checks", async () => {
    const page = searchablePanel(["friend_0", "friend_1"]);
    const request = vi.spyOn(globalThis, "fetch");
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(10_000);
    const result = await pending;
    expect(result.status).toBe("sent");
    expect(request).toHaveBeenCalledTimes(2);
    expect(page.sent).toEqual(["friend_0", "friend_1"]);
  });

  it("does not send another message to a row that already says 捎句话", async () => {
    const page = searchablePanel(["friend_0", "friend_1"]);
    page.sent.push("friend_0");
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await pending).status).toBe("sent");
    expect(page.sent).toEqual(["friend_0", "friend_1"]);
    expect(page.onSend).toHaveBeenCalledTimes(1);
  });

  it("continues after the fourth search stops matching", async () => {
    const page = searchablePanel();
    page.onSend.mockImplementation(() => {
      if (page.sent.length === 3) page.setResults((query) => query === "friend_3" ? ["different_99"] : [query]);
    });
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(60_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("friend_3");
    expect(result.message).toContain("7/8");
    expect(page.sent).toEqual(page.accounts.filter((id) => id !== "friend_3"));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels outstanding profile requests from a searched target", async () => {
    const page = searchablePanel(["friend_0"]);
    page.hideIds();
    let resolveRequest!: (response: Response) => void;
    const request = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise((resolve) => { resolveRequest = resolve; }));
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(750);
    expect(request).toHaveBeenCalledTimes(1);
    controller.abort();
    expect((await pending).status).toBe("cancelled");
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    resolveRequest(new Response(JSON.stringify({ status_code: 0, user: { sec_uid: "sec_friend_0", unique_id: "friend_0" } })));
    await vi.advanceTimersByTimeAsync(5000);
    expect(page.sent).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves the configured account before waiting for a slow native search", async () => {
    const page = searchablePanel(["friend_0"]);
    page.hideIds();
    page.setSearchDelay(1500);
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      status_code: 0, user_list: [{ user_info: {
        sec_uid: "sec_friend_0", unique_id: "friend_0", nickname: "nick_friend_0",
      } }],
    })));
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(1250);
    expect(request).toHaveBeenCalledTimes(1);
    expect(new URL(String(request.mock.calls[0][0])).searchParams.get("keyword")).toBe("friend_0");
    await vi.advanceTimersByTimeAsync(2000);
    expect((await pending).status).toBe("sent");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does not extend the deadline indefinitely when the native input keeps being replaced", async () => {
    const page = searchablePanel(["missing_99"]);
    page.setResults(() => []);
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    for (let attempt = 0; attempt < 5; attempt++) {
      await vi.advanceTimersByTimeAsync(8000);
      page.replaceInput();
    }
    await vi.advanceTimersByTimeAsync(6000);
    expect((await pending).status).toBe("failed");
    expect(page.sent).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("can verify an exact existing row when filtering keeps the same DOM nodes", async () => {
    const page = searchablePanel(["friend_0"]);
    page.render(["friend_0"]);
    const input = document.createElement("input");
    input.placeholder = "搜索";
    page.panel.querySelector("input")!.replaceWith(input);
    const pending = autoShare(page.share, page.accounts, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await pending).status).toBe("sent");
    expect(page.sent).toEqual(["friend_0"]);
  });
});
