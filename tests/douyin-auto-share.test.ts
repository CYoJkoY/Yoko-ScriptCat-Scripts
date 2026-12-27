// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { autoShare } from "../scripts/douyin-four-actions/src/auto-share";
import { ensureShareSettings, readShareIds, showShareNotice } from "../scripts/douyin-four-actions/src/share-settings";
import { findSharePanel } from "../scripts/douyin-four-actions/src/share-panel";
import { findRecentContacts, resolveContactId } from "../scripts/douyin-four-actions/src/recent-share";

const KEY = "yoko-douyin-four-actions-share-ids";
let controller: AbortController;
let storage: Map<string, string>;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = "";
  controller = new AbortController();
  storage = new Map();
  Object.defineProperty(window, "localStorage", { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
});

afterEach(() => {
  controller.abort();
  document.querySelector("[data-yoko-four-actions-fallback]")?.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mockVisibleNotice(notice: HTMLElement): void {
  vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(new DOMRect(innerWidth - 356, 16, 340, 90));
  const original = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => document.getElementById("yoko-douyin-four-actions-settings"),
  });
  onTestFinished(() => {
    if (original) Object.defineProperty(document, "elementFromPoint", original);
    else Reflect.deleteProperty(document, "elementFromPoint");
  });
}

function fixture(ids = ["unique_88"], feedback = "分享成功") {
  const share = document.createElement("button");
  share.dataset["e2e"] = "video-player-share";
  document.body.append(share);
  const panel = document.createElement("div");
  panel.dataset["e2e"] = "video-share-container";
  const selections: string[] = [];
  const sends: HTMLButtonElement[] = [];
  for (const id of ids) {
    const contact = document.createElement("div");
    contact.dataset["douyinId"] = id;
    contact.innerHTML = `<img alt="${id}"><button data-e2e="share-friend-send">分享</button>`;
    const send = contact.querySelector<HTMLButtonElement>("button")!;
    sends.push(send);
    send.addEventListener("click", () => selections.push(id));
    panel.append(contact);
  }
  const sendClick = vi.fn((event?: Event) => {
    if (feedback) {
      const status = document.createElement("p");
      status.setAttribute("role", "status");
      status.textContent = feedback;
      document.body.append(status);
    }
  });
  sends.forEach((send) => send.addEventListener("click", sendClick));
  const close = document.createElement("button");
  close.setAttribute("aria-label", "关闭");
  close.addEventListener("click", () => panel.remove());
  panel.append(close);
  share.addEventListener("mouseover", () => document.body.append(panel));
  return { share, panel, send: sends[0], sendClick, selections };
}

function submitSettings(form: HTMLFormElement): void {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

describe("background native sharing", () => {
  it("shares one confirmation window across 100 visible recipients", async () => {
    const ids = Array.from({ length: 100 }, (_, index) => `friend_${index}`);
    const { share, selections, panel } = fixture(ids, "");
    const start = Date.now();
    const pending = autoShare(share, [...ids, ids[0]], controller.signal, () => true);
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe("submitted");
    expect(selections).toEqual(ids);
    expect(panel.isConnected).toBe(false);
    expect(Date.now() - start).toBe(1500);
  });

  it("does not let an old result hide a new operation", async () => {
    const notice = ensureShareSettings().querySelector<HTMLElement>(".notice")!;
    mockVisibleNotice(notice);
    showShareNotice("完成", undefined, 2000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(notice.classList.contains("visible")).toBe(false);
    showShareNotice("未确认", undefined, 8000);
    showShareNotice("正在分享", vi.fn());
    await vi.advanceTimersByTimeAsync(8000);
    expect(notice.classList.contains("visible")).toBe(true);
    expect(notice.querySelector('[role="status"]')?.textContent).toBe("正在分享");
  });

  it("reopens the single success drawer after dismissal and retracts 1500 ms after the latest success", async () => {
    const root = ensureShareSettings();
    const notice = root.querySelector<HTMLElement>(".notice")!;
    mockVisibleNotice(notice);
    showShareNotice("四连成功", undefined, 1500);
    root.querySelector<HTMLButtonElement>(".dismiss")!.click();
    expect(notice.getAttribute("aria-hidden")).toBe("true");
    await vi.advanceTimersByTimeAsync(500);
    showShareNotice("四连成功", undefined, 1500);
    await vi.advanceTimersByTimeAsync(1499);
    expect(root.querySelectorAll(".notice.visible:not([hidden])[aria-hidden='false']")).toHaveLength(1);
    expect(notice.querySelector('[role="status"]')?.textContent).toBe("四连成功");
    await vi.advanceTimersByTimeAsync(1);
    expect(notice.classList.contains("visible")).toBe(false);
    expect(notice.getAttribute("aria-hidden")).toBe("true");
  });

  it("shows a single retracting fallback drawer when the primary host cannot attach", async () => {
    const append = vi.spyOn(document.body, "append").mockImplementation((...nodes) => {
      if (nodes.some((node) => node instanceof HTMLElement && node.id === "yoko-douyin-four-actions-settings")) {
        throw new DOMException("Host attachment blocked", "NotSupportedError");
      }
      Element.prototype.append.apply(document.body, nodes);
    });
    const error = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(() => showShareNotice("四连成功", undefined, 1500)).not.toThrow();
    const notice = document.querySelector<HTMLElement>("[data-yoko-four-actions-fallback]")!;
    expect(notice.textContent).toBe("四连成功");
    expect(notice.style.position).toBe("fixed");
    expect(notice.hasAttribute("role")).toBe(false);
    expect(notice.hasAttribute("data-yoko-native-notice")).toBe(false);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("切换独立右上角提示。"), expect.any(DOMException));
    showShareNotice("四连成功", undefined, 1500);
    expect(document.querySelectorAll("[data-yoko-four-actions-fallback]")).toHaveLength(1);
    const latestNotice = document.querySelector<HTMLElement>("[data-yoko-four-actions-fallback]")!;
    expect(latestNotice).not.toBe(notice);
    await vi.advanceTimersByTimeAsync(1499);
    expect(latestNotice.style.transform).toBe("translateX(0)");
    await vi.advanceTimersByTimeAsync(1);
    expect(latestNotice.style.transform).toContain("translateX(calc(100% + 24px))");
    await vi.advanceTimersByTimeAsync(240);
    expect(document.querySelector("[data-yoko-four-actions-fallback]")).toBeNull();
    append.mockRestore();
  });

  it.each(["throws", "is canceled"])("falls back to the fixed drawer when opening a popover %s", async (mode) => {
    const root = ensureShareSettings();
    const notice = root.querySelector<HTMLElement>(".notice")!;
    notice.setAttribute("popover", "manual");
    const open = vi.fn(() => {
      if (mode === "throws") throw new DOMException("Popover blocked", "NotSupportedError");
    });
    notice.showPopover = open;
    vi.spyOn(notice, "matches").mockReturnValue(false);

    expect(() => showShareNotice("四连成功", undefined, 1500)).not.toThrow();
    expect(open).toHaveBeenCalledOnce();
    expect(notice.classList.contains("visible")).toBe(true);
    expect(notice.getAttribute("aria-hidden")).toBe("false");
    expect(notice.hasAttribute("popover")).toBe(false);
    expect(notice.querySelector('[role="status"]')?.textContent).toBe("四连成功");
    await vi.advanceTimersByTimeAsync(1500);
    expect(notice.classList.contains("visible")).toBe(false);
  });

  it("reuses one fixed drawer when the settings host cannot attach a shadow tree", async () => {
    vi.spyOn(Element.prototype, "attachShadow").mockImplementation(() => {
      throw new DOMException("Shadow DOM blocked", "NotSupportedError");
    });
    const root = ensureShareSettings();
    showShareNotice("四连成功", undefined, 1500);
    expect(ensureShareSettings()).toBe(root);
    expect(document.querySelectorAll(".notice.visible:not([popover])")).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1500);
    expect(root.querySelector(".notice.visible")).toBeNull();
  });

  it("recovers when the browser closes an accepted popover before the timeout", async () => {
    const root = ensureShareSettings();
    const notice = root.querySelector<HTMLElement>(".notice")!;
    notice.setAttribute("popover", "manual");
    let opened = false;
    notice.showPopover = () => { opened = true; };
    vi.spyOn(notice, "matches").mockImplementation(() => opened);
    showShareNotice("四连成功", undefined, 1500);
    expect(opened).toBe(true);
    opened = false;
    notice.dispatchEvent(new Event("toggle"));
    expect(notice.hasAttribute("popover")).toBe(false);
    expect(root.querySelectorAll(".notice.visible")).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1500);
    expect(root.querySelector(".notice.visible")).toBeNull();
  });

  it("restores a missing drawer during presentation, not after dismissal", async () => {
    showShareNotice("四连成功", undefined, 1500);
    document.getElementById("yoko-douyin-four-actions-settings")!.remove();
    await vi.advanceTimersByTimeAsync(350);
    const root = ensureShareSettings();
    expect(document.querySelector("[data-yoko-four-actions-fallback]")?.textContent).toBe("四连成功");
    expect(root.querySelector(".notice.visible")).toBeNull();
    root.querySelector<HTMLButtonElement>(".dismiss")!.click();
    await vi.advanceTimersByTimeAsync(1500);
    expect(root.querySelector(".notice.visible")).toBeNull();
  });

  it("falls back when the drawer is still offscreen after the entrance transition", async () => {
    const root = ensureShareSettings();
    const notice = root.querySelector<HTMLElement>(".notice")!;
    notice.style.transform = "translateX(120%)";
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(new DOMRect(innerWidth, 16, 340, 90));
    showShareNotice("四连成功", undefined, 1500);
    await vi.advanceTimersByTimeAsync(300);
    const fallback = document.querySelector<HTMLElement>("[data-yoko-four-actions-fallback]")!;
    expect(fallback.textContent).toBe("四连成功");
    expect(fallback.parentElement).toBe(document.documentElement);
    expect(fallback.style.position).toBe("fixed");
    expect(notice.getAttribute("aria-hidden")).toBe("true");
    await vi.advanceTimersByTimeAsync(1199);
    expect(fallback.style.opacity).toBe("1");
    await vi.advanceTimersByTimeAsync(1);
    expect(fallback.style.opacity).toBe("0");
    await vi.advanceTimersByTimeAsync(240);
    expect(fallback.isConnected).toBe(false);
    expect(notice.hasAttribute("style")).toBe(false);
    expect(root.querySelector(".notice.visible")).toBeNull();
  });

  it("places the fallback inside the fullscreen element and reports its installed version", async () => {
    const fullscreen = document.createElement("section");
    document.body.append(fullscreen);
    const original = Object.getOwnPropertyDescriptor(document, "fullscreenElement");
    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: fullscreen });
    onTestFinished(() => {
      if (original) Object.defineProperty(document, "fullscreenElement", original);
      else Reflect.deleteProperty(document, "fullscreenElement");
    });
    const root = ensureShareSettings();
    expect(root.querySelector(".script-version")?.textContent).toBe("Douyin Four Actions 1.7.10");
    showShareNotice("四连成功", undefined, 1500);
    await vi.advanceTimersByTimeAsync(300);
    const fallback = fullscreen.querySelector<HTMLElement>("[data-yoko-four-actions-fallback]");
    expect(fallback?.textContent).toBe("四连成功");
    expect(fallback?.hasAttribute("data-yoko-native-notice")).toBe(false);
    expect(fallback?.style.visibility).toBe("visible");
    expect(root.querySelector(".notice.visible")).toBeNull();
    await vi.advanceTimersByTimeAsync(1440);
    expect(fullscreen.querySelector("[data-yoko-four-actions-fallback]")).toBeNull();
  });

  it.each([
    ["分享成功", "sent"], ["发送失败", "failed"], ["收藏成功", "submitted"],
  ])("reads a hidden native %s receipt without an ARIA role", async (message, expected) => {
    ensureShareSettings();
    const { share, send } = fixture(["unique_88"], "");
    const toast = document.createElement("div");
    toast.className = "douyin-toast";
    toast.innerHTML = `<span>${message}</span>`;
    send!.addEventListener("click", () => window.setTimeout(() => document.body.append(toast), 50));
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.runAllTimersAsync();
    expect(toast.hasAttribute("data-yoko-native-notice")).toBe(true);
    expect((await pending).status).toBe(expected);
  });

  it("hides native action notices without showing another toast", async () => {
    const root = ensureShareSettings();
    const notice = root.querySelector<HTMLElement>(".notice")!;
    const native = document.createElement("div");
    native.setAttribute("role", "status");
    native.textContent = "收藏成功";
    document.body.append(native);
    await Promise.resolve();
    expect(native.hasAttribute("data-yoko-native-notice")).toBe(true);
    expect(notice.classList.contains("visible")).toBe(false);
    native.textContent = "分享成功";
    await Promise.resolve();
    await Promise.resolve();
    expect(notice.classList.contains("visible")).toBe(false);
  });

  it("hides the outer native toast through a page-level stylesheet", async () => {
    const root = ensureShareSettings();
    const notice = root.querySelector<HTMLElement>(".notice")!;
    const toast = document.createElement("div");
    toast.className = "douyin-toast";
    const content = document.createElement("span");
    content.textContent = "收藏成功";
    toast.append(content);
    document.body.append(toast);
    await Promise.resolve();
    expect(toast.hasAttribute("data-yoko-native-notice")).toBe(true);
    expect(document.getElementById("yoko-douyin-native-notice-style")?.textContent).toContain("[data-yoko-native-notice]");
    expect(notice.classList.contains("visible")).toBe(false);
  });

  it("installs a background rule for alternate native share dialogs", async () => {
    const { share } = fixture(["first_88"], "");
    const pending = autoShare(share, ["first_88"], controller.signal, () => true);
    const style = document.getElementById("yoko-douyin-background-share-style");
    expect(style?.textContent).toContain('html.yoko-douyin-background-share [role="dialog"]');
    controller.abort();
    await pending;
  });

  it.each(["分享成功", "分享失败"])("does not attribute delayed global %s to every friend", async (feedback) => {
    const ids = ["first_88", "second_99"];
    const { share, selections } = fixture(ids, "");
    const pending = autoShare(share, ids, controller.signal, () => true);
    expect(selections).toEqual(ids);
    const alert = document.createElement("p");
    alert.setAttribute("role", "alert");
    alert.textContent = feedback;
    document.body.append(alert);
    await vi.advanceTimersByTimeAsync(1500);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.recipients?.map((entry) => entry.status)).toEqual(["submitted", "submitted"]);
    if (feedback === "分享失败") expect(result.message).toContain("发送失败");
  });

  it.each([false, true])("rechecks a legacy selection after clicking the row, replaced: %s", async (replaced) => {
    const share = document.createElement("button");
    share.dataset["e2e"] = "video-player-share";
    const panel = document.createElement("div");
    panel.dataset["e2e"] = "video-share-container";
    panel.innerHTML = '<div role="option" data-douyin-id="friend_0" aria-selected="false"><img alt="好友"></div><button data-e2e="share-send">发送</button>';
    const row = panel.querySelector<HTMLElement>('[role="option"]')!;
    row.addEventListener("click", () => {
      row.setAttribute("aria-selected", "true");
      if (replaced) row.dataset["douyinId"] = "other_99";
    });
    const send = vi.fn(() => {
      const feedback = document.createElement("div");
      feedback.setAttribute("role", "status");
      feedback.textContent = "分享成功";
      document.body.append(feedback);
    });
    panel.querySelector("button")!.addEventListener("click", send);
    document.body.append(share);
    share.addEventListener("mouseover", () => document.body.append(panel));
    const pending = autoShare(share, ["friend_0"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect((await pending).status).toBe(replaced ? "failed" : "sent");
    expect(send).toHaveBeenCalledTimes(replaced ? 0 : 1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("finishes each account with a failure when the native panel never opens", async () => {
    const share = document.createElement("button");
    document.body.append(share);
    const pending = autoShare(share, ["friend_0", "friend_1"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(31_000);
    const result = await pending;
    expect(result.status).toBe("failed");
    expect(result.recipients?.map((recipient) => recipient.status)).toEqual(["failed", "failed"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not open a share panel without configured recipients", async () => {
    const { share, panel, sendClick } = fixture();
    const result = await autoShare(share, [], controller.signal, () => true);
    expect(result.status).toBe("skipped");
    expect(panel.isConnected).toBe(false);
    expect(sendClick).not.toHaveBeenCalled();
  });

  it("never clicks the share control to open the panel", async () => {
    const share = document.createElement("button");
    document.body.append(share);
    const click = vi.spyOn(share, "click");
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect((await pending).status).toBe("failed");
    expect(click).not.toHaveBeenCalled();
  });

  it("hides before opening, sends once, confirms feedback, closes and clears the timer", async () => {
    const { share, panel, send, sendClick } = fixture();
    let visibility = "";
    send.addEventListener("click", () => { visibility = getComputedStyle(panel).visibility; });
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(500);
    const result = await pending;
    expect(visibility).toBe("hidden");
    expect(result.status).toBe("sent");
    expect(sendClick).toHaveBeenCalledTimes(1);
    expect(panel.isConnected).toBe(false);
    expect(document.documentElement.classList.contains("yoko-douyin-background-share")).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sends to each configured account independently past the first six contacts", async () => {
    const ids = Array.from({ length: 8 }, (_, index) => `friend_${index}`);
    const { share, selections, sendClick } = fixture(ids);
    const pending = autoShare(share, [ids[0], ids[7]], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await pending).status).toBe("sent");
    expect(selections).toEqual([ids[0], ids[7]]);
    expect(sendClick).toHaveBeenCalledTimes(2);
  });

  it("continues after an account is missing and reports the partial result", async () => {
    const { share, panel, selections, sendClick } = fixture();
    const pending = autoShare(share, ["unique_88", "missing_99"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(16_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("missing_99");
    expect(selections).toEqual(["unique_88"]);
    expect(sendClick).toHaveBeenCalledTimes(1);
    expect(panel.isConnected).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits for a disabled send control to become enabled", async () => {
    const { share, send, sendClick } = fixture();
    send.disabled = true;
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    expect(sendClick).not.toHaveBeenCalled();
    send.disabled = false;
    await vi.advanceTimersByTimeAsync(250);
    expect((await pending).status).toBe("sent");
    expect(sendClick).toHaveBeenCalledTimes(1);
  });

  it.each([["分享成功", "sent"], ["发送失败", "failed"], ["收藏成功", "submitted"]])(
    "checks a %s toast removed before click returns", async (message, expected) => {
      const { share, send, sendClick } = fixture(["unique_88"], "");
      send.addEventListener("click", () => {
        const toast = document.createElement("div");
        toast.className = "douyin-toast";
        toast.textContent = message;
        document.body.append(toast);
        toast.remove();
      });
      const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
      await vi.advanceTimersByTimeAsync(1500);
      expect((await pending).status).toBe(expected);
      expect(sendClick).toHaveBeenCalledOnce();
    },
  );

  it.each([40, 670])("captures a short-lived receipt arriving at %i ms without sending twice", async (delay) => {
    ensureShareSettings();
    const { share, sendClick } = fixture(["unique_88"], "");
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(delay);
    const toast = document.createElement("div");
    toast.className = "douyin-toast";
    toast.textContent = "分享成功";
    document.body.append(toast);
    await vi.advanceTimersByTimeAsync(60);
    toast.remove();
    await vi.advanceTimersByTimeAsync(200);
    expect((await pending).status).toBe("sent");
    expect(sendClick).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps an early failure even if a success toast follows", async () => {
    const { share } = fixture(["unique_88"], "");
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    const toast = document.createElement("div");
    toast.setAttribute("role", "alert");
    toast.textContent = "分享失败";
    document.body.append(toast);
    await vi.advanceTimersByTimeAsync(60);
    toast.textContent = "分享成功";
    await vi.advanceTimersByTimeAsync(200);
    expect((await pending).status).toBe("failed");
  });

  it("waits for both recipient labels rather than a global success", async () => {
    const ids = ["first_88", "second_99"];
    const { share, panel, selections } = fixture(ids, "");
    const pending = autoShare(share, ids, controller.signal, () => true);
    const buttons = panel.querySelectorAll("button");
    buttons[0]!.textContent = "已分享";
    await vi.advanceTimersByTimeAsync(550);
    expect(panel.isConnected).toBe(true);
    buttons[1]!.textContent = "已发送";
    await vi.advanceTimersByTimeAsync(200);
    expect((await pending).status).toBe("sent");
    expect(selections).toEqual(ids);
  });

  it("reports submitted instead of success when the native site does not acknowledge sending", async () => {
    const { share, sendClick } = fixture(["unique_88"], "");
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(1500);
    expect((await pending).status).toBe("submitted");
    expect(sendClick).toHaveBeenCalledTimes(1);
  });

  it("reports a native sending failure without retrying", async () => {
    const { share, sendClick } = fixture(["unique_88"], "发送失败");
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(500);
    expect((await pending).status).toBe("failed");
    expect(sendClick).toHaveBeenCalledTimes(1);
  });

  it("ignores success messages that predate the transaction", async () => {
    const oldStatus = document.createElement("p");
    oldStatus.setAttribute("role", "status");
    oldStatus.textContent = "分享成功";
    document.body.append(oldStatus);
    const { share } = fixture(["unique_88"], "");
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await pending).status).toBe("submitted");
  });

  it("cancels before sending and ignores a later enabled control", async () => {
    const { share, send, sendClick, panel } = fixture();
    send.disabled = true;
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    controller.abort();
    expect((await pending).status).toBe("cancelled");
    document.body.append(panel);
    send.disabled = false;
    await vi.advanceTimersByTimeAsync(9000);
    expect(sendClick).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels when the active video changes while waiting", async () => {
    const { share, send, sendClick } = fixture();
    send.disabled = true;
    let current = true;
    const pending = autoShare(share, ["unique_88"], controller.signal, () => current);
    current = false;
    send.disabled = false;
    await vi.advanceTimersByTimeAsync(250);
    expect((await pending).status).toBe("cancelled");
    expect(sendClick).not.toHaveBeenCalled();
  });

  it("cancels on browser navigation", async () => {
    const { share, send, sendClick } = fixture();
    send.disabled = true;
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect((await pending).status).toBe("cancelled");
    expect(sendClick).not.toHaveBeenCalled();
  });

  it("leaves an existing manual share panel alone", async () => {
    const { share, panel, sendClick } = fixture();
    document.body.append(panel);
    expect((await autoShare(share, ["unique_88"], controller.signal, () => true)).status).toBe("failed");
    expect(panel.hasAttribute("data-yoko-background-share")).toBe(false);
    expect(panel.isConnected).toBe(true);
    expect(sendClick).not.toHaveBeenCalled();
  });

  it("restores manual access when the native share control is used after a failed close", async () => {
    const { share, panel, send } = fixture();
    panel.querySelector('[aria-label="关闭"]')!.remove();
    send.disabled = true;
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    controller.abort();
    await pending;
    expect(getComputedStyle(panel).visibility).toBe("hidden");
    share.click();
    expect(panel.hasAttribute("data-yoko-background-share")).toBe(false);
    expect(getComputedStyle(panel).visibility).not.toBe("hidden");
  });

  it("cleans up if opening the native panel throws", async () => {
    const { share } = fixture();
    vi.spyOn(share, "dispatchEvent").mockImplementation((event) => {
      if (event.type === "mouseover") throw new Error("unavailable");
      return true;
    });
    expect((await autoShare(share, ["unique_88"], controller.signal, () => true)).status).toBe("failed");
    expect(document.documentElement.classList.contains("yoko-douyin-background-share")).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("independent share settings", () => {
  it("has one persistent entry without a video bar and restores the previous configuration", () => {
    storage.set(KEY, "unique_88,friend_99");
    const root = ensureShareSettings();
    expect(ensureShareSettings()).toBe(root);
    root.querySelector<HTMLButtonElement>(".launcher")!.click();
    expect([...root.querySelectorAll<HTMLInputElement>("input")].map((input) => input.value)).toEqual(["unique_88", "friend_99"]);
    expect(root.querySelector(".launcher")!.textContent?.trim()).toBe("");
    expect(root.querySelector(".launcher svg")).not.toBeNull();
    expect(root.querySelector(".launcher")!.getAttribute("aria-label")).toBe("四连设置");
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(false);
    expect(document.querySelector('[data-e2e="video-share-container"]')).toBeNull();
  });

  it("saves normalized IDs and can disable automatic sharing by saving an empty value", () => {
    const root = ensureShareSettings();
    const launcher = root.querySelector<HTMLButtonElement>(".launcher")!;
    launcher.click();
    const input = root.querySelector<HTMLInputElement>("input")!;
    input.value = "@Unique_88";
    root.querySelector<HTMLButtonElement>(".add-id")!.click();
    root.querySelectorAll<HTMLInputElement>("input")[1].value = "friend_99";
    root.querySelector<HTMLButtonElement>(".add-id")!.click();
    root.querySelectorAll<HTMLInputElement>("input")[2].value = "unique_88";
    submitSettings(root.querySelector<HTMLFormElement>("form")!);
    expect(readShareIds()).toEqual(["unique_88", "friend_99"]);
    expect(storage.get(KEY)).toBe("unique_88\nfriend_99");
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(true);
    launcher.click();
    for (const field of root.querySelectorAll<HTMLInputElement>("input")) field.value = "";
    submitSettings(root.querySelector<HTMLFormElement>("form")!);
    expect(readShareIds()).toEqual([]);
  });

  it("keeps unsaved edits out of storage when cancelled", () => {
    storage.set(KEY, "unique_88");
    const root = ensureShareSettings();
    root.querySelector<HTMLButtonElement>(".launcher")!.click();
    root.querySelector<HTMLInputElement>("input")!.value = "different_99";
    root.querySelector<HTMLButtonElement>(".cancel-settings")!.click();
    expect(readShareIds()).toEqual(["unique_88"]);
  });

  it("removes individual accounts and always leaves an editable row", () => {
    storage.set(KEY, "first_88,second_99");
    const root = ensureShareSettings();
    root.querySelector<HTMLButtonElement>(".launcher")!.click();
    root.querySelector<HTMLButtonElement>(".remove-id")!.click();
    expect(root.querySelector<HTMLInputElement>("input")!.value).toBe("second_99");
    submitSettings(root.querySelector<HTMLFormElement>("form")!);
    expect(readShareIds()).toEqual(["second_99"]);
    root.querySelector<HTMLButtonElement>(".launcher")!.click();
    root.querySelector<HTMLButtonElement>(".remove-id")!.click();
    expect(root.querySelectorAll("input")).toHaveLength(1);
    expect(root.querySelector<HTMLInputElement>("input")!.value).toBe("");
  });

  it("rejects invalid IDs rather than silently losing recipients", () => {
    storage.set(KEY, "unique_88");
    const root = ensureShareSettings();
    root.querySelector<HTMLButtonElement>(".launcher")!.click();
    root.querySelector<HTMLInputElement>("input")!.value = "friend_99, invalid!";
    submitSettings(root.querySelector<HTMLFormElement>("form")!);
    expect(readShareIds()).toEqual(["unique_88"]);
    expect(root.querySelector(".feedback")!.textContent).toContain("请检查");
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(false);
  });

  it("reports storage errors and keeps the dialog open", () => {
    const root = ensureShareSettings();
    root.querySelector<HTMLButtonElement>(".launcher")!.click();
    root.querySelector<HTMLInputElement>("input")!.value = "unique_88";
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => { throw new Error("denied"); });
    root.querySelector<HTMLFormElement>("form")!.requestSubmit();
    expect(root.querySelector(".feedback")!.textContent).toContain("保存失败");
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(false);
  });

  it("contains keyboard focus, blocks page shortcuts and returns focus on Escape", () => {
    const root = ensureShareSettings();
    const launcher = root.querySelector<HTMLButtonElement>(".launcher")!;
    launcher.focus();
    launcher.click();
    const input = root.querySelector<HTMLInputElement>("input")!;
    const pageKey = vi.fn();
    document.addEventListener("keydown", pageKey);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true, composed: true }));
    expect(pageKey).not.toHaveBeenCalled();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
    expect(root).toBeInstanceOf(ShadowRoot);
    expect((root as ShadowRoot).activeElement).toBe(root.querySelector(".primary"));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(true);
    expect((root as ShadowRoot).activeElement).toBe(launcher);
    document.removeEventListener("keydown", pageKey);
  });
});

describe("current native share layout", () => {
  function windowedPanel(accounts: string[], refreshAfterSend = false) {
    const { share, panel } = floatingPanel([]);
    const viewport = document.createElement("div");
    viewport.style.overflowY = "auto";
    Object.defineProperties(viewport, {
      clientHeight: { value: 200 },
      scrollHeight: { value: Math.ceil(accounts.length / 4) * 200 },
    });
    panel.append(viewport);
    const sent: string[] = [];
    const render = (): void => {
      const start = Math.floor(viewport.scrollTop / 200) * 4;
      viewport.replaceChildren();
      for (const id of accounts.slice(start, start + 4)) {
        const row = document.createElement("div");
        row.dataset["douyinId"] = id;
        row.innerHTML = '<a><img alt="同名好友"></a><button>分享</button>';
        Object.defineProperty(row, "__reactProps$fixture", { configurable: true, value: { user: { sec_uid: `sec_${id}`, unique_id: id } } });
        const send = row.querySelector("button")!;
        if (sent.includes(id)) send.textContent = "已分享";
        send.addEventListener("click", () => {
          sent.push(id);
          send.textContent = "已分享";
          if (refreshAfterSend) render();
        });
        viewport.append(row);
      }
    };
    viewport.addEventListener("scroll", render);
    render();
    return { share, panel, viewport, sent };
  }

  it.each([false, true])("shares past four rendered friends, including when rows refresh: %s", async (refresh) => {
    const accounts = Array.from({ length: 12 }, (_, index) => `friend_${index}`);
    const ids = [...accounts.slice(0, 4), ...accounts.slice(4, 10).reverse()];
    const { share, sent } = windowedPanel(accounts, refresh);
    const pending = autoShare(share, ids, controller.signal, () => true);
    for (let elapsed = 0; elapsed < 10_000; elapsed += 1000) await vi.advanceTimersByTimeAsync(1000);
    const result = await pending;
    expect(result.status, result.message).toBe("sent");
    expect(sent).toEqual([...ids.slice(0, 4), ...ids.slice(6), ...ids.slice(4, 6)]);
    expect(result.recipients?.map((entry) => entry.douyinId)).toEqual(ids);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sends available accounts while traversing the list and reports a missing account independently", async () => {
    const accounts = Array.from({ length: 9 }, (_, index) => `friend_${index}`);
    const { share, sent } = windowedPanel(accounts);
    const pending = autoShare(share, [...accounts, "missing_99"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(60_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("missing_99");
    expect(sent).toEqual(accounts);
    expect(result.recipients?.at(-1)).toMatchObject({ douyinId: "missing_99", status: "failed" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects conflicting profile identities across separate rendered windows", async () => {
    const ids = Array.from({ length: 9 }, (_, index) => `friend_${index}`);
    const { share, viewport, sent } = windowedPanel(ids);
    viewport.addEventListener("scroll", () => {
      const fifth = viewport.querySelector('[data-douyin-id="friend_4"]');
      if (fifth) Object.defineProperty(fifth, "__reactProps$fixture", {
        value: { user: { sec_uid: "sec_friend_0", unique_id: "friend_4" } },
      });
    });
    const pending = autoShare(share, ids, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(60_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(sent).toEqual(ids.filter((id) => id !== "friend_4"));
    expect(result.recipients?.[4]).toMatchObject({ douyinId: "friend_4", status: "failed" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cleans up when cancelled during list traversal and preserves earlier sends", async () => {
    const ids = Array.from({ length: 9 }, (_, index) => `friend_${index}`);
    const { share, viewport, sent } = windowedPanel(ids);
    viewport.addEventListener("scroll", () => controller.abort());
    const pending = autoShare(share, ids, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect((await pending).status).toBe("submitted");
    expect(sent).toEqual(ids.slice(0, 4));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels while seeking the fifth recipient and never sends later", async () => {
    const ids = Array.from({ length: 9 }, (_, index) => `friend_${index}`);
    const { share, viewport, sent } = windowedPanel(ids);
    viewport.addEventListener("scroll", () => {
      if (sent.length === 4) controller.abort();
    });
    const pending = autoShare(share, ids, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(10_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("4/9");
    expect(sent).toEqual(ids.slice(0, 4));
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["wrong account", "duplicate"])("rejects a %s fifth recipient after scrolling", async (scenario) => {
    const ids = Array.from({ length: 9 }, (_, index) => `friend_${index}`);
    const { share, viewport, sent } = windowedPanel(ids);
    viewport.addEventListener("scroll", () => {
      if (sent.length !== 4) return;
      const fifth = viewport.querySelector<HTMLElement>('[data-douyin-id="friend_4"]');
      if (!fifth) return;
      if (scenario === "wrong account") fifth.dataset["douyinId"] = "different_99";
      else viewport.append(fifth.cloneNode(true));
    });
    const pending = autoShare(share, ids, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(60_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("friend_4");
    expect(result.message).toContain("8/9");
    expect(sent).toEqual(ids.filter((id) => id !== "friend_4"));
    expect(vi.getTimerCount()).toBe(0);
  });

  function floatingPanel(accounts = ["first_88", "second_99"]) {
    const share = document.createElement("button");
    share.dataset["e2e"] = "video-player-share";
    const shell = document.createElement("div");
    shell.dataset["e2e"] = "video-share-container";
    document.body.append(share, shell);
    const panel = document.createElement("div");
    panel.innerHTML = "<div><span>分享给朋友</span></div>";
    vi.spyOn(panel, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, width: 300, height: 309, top: 0, left: 0, right: 300, bottom: 309, toJSON: () => ({}) });
    const sends = accounts.map((id, index) => {
      const row = document.createElement("div");
      row.innerHTML = `<a href="/user/sec_${index}"><img alt="同名好友"><span>同名好友</span></a><button>分享</button>`;
      Object.defineProperty(row, "__reactProps$fixture", { configurable: true, value: { user: { sec_uid: `sec_${index}`, unique_id: id } } });
      const send = vi.fn(() => {
        row.querySelector("button")!.textContent = "已分享";
      });
      row.querySelector("button")!.addEventListener("click", send);
      panel.append(row);
      return send;
    });
    share.addEventListener("mouseover", () => document.body.append(panel));
    return { share, panel, sends };
  }

  it("opens by hover, ignores the empty legacy shell and sends to separate same-name accounts once", async () => {
    const { share, panel, sends } = floatingPanel();
    const click = vi.spyOn(share, "click");
    const pending = autoShare(share, ["first_88", "second_99"], controller.signal, () => true);
    expect(findSharePanel()).toBe(panel);
    await vi.advanceTimersByTimeAsync(1000);
    const result = await pending;
    expect(result.status).toBe("sent");
    expect(sends.map((send) => send.mock.calls.length)).toEqual([1, 1]);
    expect(click).not.toHaveBeenCalled();
    expect(getComputedStyle(panel).visibility).toBe("hidden");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves only the configured account and matches the panel sec_uid before sending", async () => {
    const { share, panel, sends } = floatingPanel(["first_88"]);
    Object.defineProperty(panel.children[1], "__reactProps$fixture", { configurable: true, value: {} });
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      status_code: 0, user_list: [{ user_info: { sec_uid: "sec_0", unique_id: "first_88", nickname: "同名好友" } }],
    }), { status: 200 }));
    const pending = autoShare(share, ["first_88"], controller.signal, () => true);
    for (let step = 0; step < 5; step++) await vi.advanceTimersByTimeAsync(500);
    const result = await pending;
    expect(result.status).toBe("sent");
    expect(sends[0]).toHaveBeenCalledTimes(1);
    const url = new URL(String(request.mock.calls[0][0]));
    expect(url.origin).toBe(location.origin);
    expect(url.pathname).toBe("/aweme/v1/web/discover/search/");
    expect(url.searchParams.get("keyword")).toBe("first_88");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("never treats a nickname @handle or an internal data-userid as a Douyin ID", () => {
    const panel = document.createElement("div");
    panel.innerHTML = '<button data-userid="12345"><img alt="@first_88"><span>@first_88</span></button>';
    const contact = findRecentContacts(panel)[0];
    expect(contact.douyinId).toBeNull();
    expect(contact.secUid).toBeNull();
  });

  it("does not borrow another row's React identity from the parent list", () => {
    const panel = document.createElement("div");
    panel.innerHTML = '<button><img alt="好友"></button>';
    const outside = { stateNode: panel, memoizedProps: { user: { unique_id: "wrong_88", sec_uid: "wrong_sec" } } };
    Object.defineProperty(panel.firstElementChild!, "__reactFiber$fixture", { value: { stateNode: panel.firstElementChild, memoizedProps: {}, return: outside } });
    expect(findRecentContacts(panel)[0].douyinId).toBeNull();
  });

  it("reads a row-local React user prop without relying on its component prop name", () => {
    const panel = document.createElement("div");
    panel.innerHTML = '<button><img alt="好友"></button>';
    Object.defineProperty(panel.firstElementChild!, "__reactFiber$fixture", { value: {
      stateNode: panel.firstElementChild,
      memoizedProps: { recipientDetail: { sec_uid: "sec_88", unique_id: "friend_88" } },
    } });
    expect(findRecentContacts(panel)[0].douyinId).toBe("friend_88");
  });

  it("reports a missing account after sending only the other configured friend", async () => {
    const { share, sends } = floatingPanel();
    const pending = autoShare(share, ["first_88", "missing_99"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(20_000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("missing_99");
    expect(sends.map((send) => send.mock.calls.length)).toEqual([1, 0]);
  });

  it("reports submitted when only one of two per-friend sends is acknowledged", async () => {
    const { share, panel, sends } = floatingPanel();
    const second = panel.children[2].querySelector("button")!;
    second.replaceWith(second.cloneNode(true));
    const pending = autoShare(share, ["first_88", "second_99"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(3000);
    await vi.advanceTimersByTimeAsync(8000);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("2/2");
    expect(sends[0]).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("terminates if the next recipient remains disabled after a partial send", async () => {
    const { share, panel, sends } = floatingPanel();
    panel.children[2].querySelector("button")!.disabled = true;
    const pending = autoShare(share, ["first_88", "second_99"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(46_000);
    expect(vi.getTimerCount()).toBe(0);
    const result = await pending;
    expect(result.status).toBe("submitted");
    expect(result.message).toContain("1/2");
    expect(sends[0]).toHaveBeenCalledTimes(1);
    expect(sends[1]).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not send to a replaced legacy selection while waiting for send to enable", async () => {
    const { share, panel, send, sendClick } = fixture();
    send.disabled = true;
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(0);
    panel.querySelector<HTMLElement>("[data-douyin-id]")!.dataset["douyinId"] = "someone_else";
    send.disabled = false;
    await vi.advanceTimersByTimeAsync(16_000);
    expect((await pending).status).toBe("failed");
    expect(sendClick).not.toHaveBeenCalled();
  });

  it("does not send when the profile response belongs to a different account", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      status_code: 0, user: { sec_uid: "someone_else", unique_id: "first_88" },
    }), { status: 200 }));
    const contact = {
      key: "sec_0", douyinId: null, nickname: "", secUid: "sec_0",
      element: document.createElement("div"), sendButton: null, userId: null,
    };
    expect(await resolveContactId(contact, controller.signal)).toBeNull();
  });

  it.each(["restored", "wrong account", "duplicate", "cancelled"])(
    "handles a %s fourth recipient after three confirmed sends and a list refresh",
    async (scenario) => {
      const ids = ["first_88", "second_99", "third_10", "fourth_11"];
      const { share, panel, sends } = floatingPanel([...ids, "other_12"]);
      const fourth = panel.children[4];
      const refreshed = fourth.cloneNode(true) as HTMLElement;
      const refreshedButton = refreshed.querySelector("button")!;
      const refreshedSend = vi.fn(() => { refreshedButton.textContent = "已分享"; });
      refreshedButton.addEventListener("click", refreshedSend);
      Object.defineProperty(refreshed, "__reactProps$fixture", { value: { user: {
        sec_uid: "sec_3", unique_id: scenario === "wrong account" ? "different_11" : "fourth_11",
      } } });
      sends[2].mockImplementation(() => {
        panel.children[3].querySelector("button")!.textContent = "已分享";
        fourth.remove();
        window.setTimeout(() => {
          panel.prepend(refreshed);
          if (scenario === "duplicate") panel.append(refreshed.cloneNode(true));
        }, 400);
      });

      const pending = autoShare(share, ids, controller.signal, () => true);
      await vi.advanceTimersByTimeAsync(350);
      expect(sends.map((send) => send.mock.calls.length)).toEqual([1, 1, 1, 0, 0]);
      expect(refreshedSend).not.toHaveBeenCalled();
      if (scenario === "cancelled") controller.abort();
      await vi.advanceTimersByTimeAsync(scenario === "cancelled" ? 8000 : 46_000);
      const result = await pending;

      expect(sends.map((send) => send.mock.calls.length)).toEqual([1, 1, 1, 0, 0]);
      expect(refreshedSend).toHaveBeenCalledTimes(scenario === "restored" ? 1 : 0);
      expect(result.status, result.message).toBe(scenario === "restored" ? "sent" : "submitted");
      if (scenario !== "restored") expect(result.message).toContain("3/4");
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("aborts an account lookup when cancelled and cannot send after it resolves", async () => {
    const { share, panel, sends } = floatingPanel(["first_88"]);
    Object.defineProperty(panel.children[1], "__reactProps$fixture", { configurable: true, value: {} });
    let finishLookup!: (response: Response) => void;
    const request = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise((resolve) => { finishLookup = resolve; }));
    const pending = autoShare(share, ["first_88"], controller.signal, () => true);
    controller.abort();
    expect((await pending).status).toBe("cancelled");
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    finishLookup(new Response(JSON.stringify({ status_code: 0, user: { sec_uid: "sec_0", unique_id: "first_88" } })));
    await vi.advanceTimersByTimeAsync(9000);
    expect(sends[0]).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps waiting for a slow list refresh instead of giving up after eight seconds", async () => {
    const ids = ["first_88", "second_99", "third_10", "fourth_11"];
    const { share, panel, sends } = floatingPanel(ids);
    const fourth = panel.children[4];
    const refreshed = fourth.cloneNode(true) as HTMLElement;
    const refreshedButton = refreshed.querySelector("button")!;
    const refreshedSend = vi.fn(() => { refreshedButton.textContent = "已分享"; });
    refreshedButton.addEventListener("click", refreshedSend);
    Object.defineProperty(refreshed, "__reactProps$fixture", { value: { user: { sec_uid: "sec_3", unique_id: "fourth_11" } } });
    sends[2].mockImplementation(() => {
      fourth.remove();
      window.setTimeout(() => panel.prepend(refreshed), 12_000);
    });

    const pending = autoShare(share, ids, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(13_000);
    const result = await pending;

    expect(refreshedSend).toHaveBeenCalledTimes(1);
    expect(result.status, result.message).toBe("submitted");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reopens a closed native panel after the third share and finishes the remaining accounts once", async () => {
    const ids = ["first_88", "second_99", "third_10", "fourth_11", "fifth_12"];
    const { share, panel, sends } = floatingPanel(ids);
    const opened = vi.fn();
    share.addEventListener("mouseover", opened);
    const fourth = panel.children[4].querySelector("button")!;
    sends[2].mockImplementation(() => {
      panel.children[3].querySelector("button")!.textContent = "已分享";
      panel.remove();
    });
    const pending = autoShare(share, ids, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(46_000);
    expect((await pending).status).toBe("sent");
    expect(opened).toHaveBeenCalledTimes(2);
    expect(sends.map((send) => send.mock.calls.length)).toEqual([1, 1, 1, 1, 1]);
    expect(fourth.textContent).toBe("已分享");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("retries a temporarily closed panel after the fourth send without repeating previous sends", async () => {
    const ids = Array.from({ length: 9 }, (_, index) => `friend_${index}`);
    const { share, panel, sends } = floatingPanel(ids);
    let closed = false;
    let retries = 0;
    share.addEventListener("mouseover", () => {
      if (closed && ++retries < 3) panel.remove();
    });
    sends[3].mockImplementation(() => {
      panel.children[4].querySelector("button")!.textContent = "已分享";
      closed = true;
      panel.remove();
    });
    const pending = autoShare(share, ids, controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(10_000);
    const result = await pending;
    expect(result.status, result.message).toBe("sent");
    expect(retries).toBe(3);
    expect(sends.map((send) => send.mock.calls.length)).toEqual(ids.map(() => 1));
    expect(vi.getTimerCount()).toBe(0);
  });
});
