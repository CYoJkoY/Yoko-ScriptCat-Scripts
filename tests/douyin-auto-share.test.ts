// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { autoShare } from "../scripts/douyin-four-actions/src/auto-share";
import { ensureShareSettings, readShareIds } from "../scripts/douyin-four-actions/src/share-settings";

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
});

afterEach(() => {
  controller.abort();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function fixture(ids = ["unique_88"], feedback = "分享成功") {
  const share = document.createElement("button");
  share.dataset["e2e"] = "video-player-share";
  document.body.append(share);
  const panel = document.createElement("div");
  panel.dataset["e2e"] = "video-share-container";
  const selections: string[] = [];
  for (const id of ids) {
    const contact = document.createElement("button");
    contact.dataset["douyinId"] = id;
    contact.innerHTML = `<img alt="${id}">`;
    contact.addEventListener("click", () => selections.push(id));
    panel.append(contact);
  }
  const send = document.createElement("button");
  send.dataset["e2e"] = "share-friend-send";
  const sendClick = vi.fn(() => {
    if (feedback) {
      const status = document.createElement("p");
      status.setAttribute("role", "status");
      status.textContent = feedback;
      document.body.append(status);
    }
  });
  send.addEventListener("click", sendClick);
  const close = document.createElement("button");
  close.setAttribute("aria-label", "关闭");
  close.addEventListener("click", () => panel.remove());
  panel.append(send, close);
  share.addEventListener("click", () => document.body.append(panel));
  return { share, panel, send, sendClick, selections };
}

function submitSettings(form: HTMLFormElement): void {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

describe("background native sharing", () => {
  it("does not open a share panel without configured recipients", async () => {
    const { share, panel, sendClick } = fixture();
    const result = await autoShare(share, [], controller.signal, () => true);
    expect(result.status).toBe("skipped");
    expect(panel.isConnected).toBe(false);
    expect(sendClick).not.toHaveBeenCalled();
  });

  it("hides before opening, sends once, confirms feedback, closes and clears the timer", async () => {
    const { share, panel, send, sendClick } = fixture();
    let visibility = "";
    send.addEventListener("click", () => { visibility = getComputedStyle(panel).visibility; });
    const result = await autoShare(share, ["unique_88"], controller.signal, () => true);
    expect(visibility).toBe("hidden");
    expect(result.status).toBe("sent");
    expect(sendClick).toHaveBeenCalledTimes(1);
    expect(panel.isConnected).toBe(false);
    expect(document.documentElement.classList.contains("yoko-douyin-background-share")).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("requires every configured account and searches past the first six contacts", async () => {
    const ids = Array.from({ length: 8 }, (_, index) => `friend_${index}`);
    const { share, selections, sendClick } = fixture(ids);
    expect((await autoShare(share, [ids[0], ids[7]], controller.signal, () => true)).status).toBe("sent");
    expect(selections).toEqual([ids[0], ids[7]]);
    expect(sendClick).toHaveBeenCalledTimes(1);
  });

  it("does not partially send when an account is missing and cleans up on timeout", async () => {
    const { share, panel, selections, sendClick } = fixture();
    const pending = autoShare(share, ["unique_88", "missing_99"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(8000);
    expect((await pending).status).toBe("failed");
    expect(selections).toEqual([]);
    expect(sendClick).not.toHaveBeenCalled();
    expect(panel.isConnected).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits for a disabled send control to become enabled", async () => {
    const { share, send, sendClick } = fixture();
    send.disabled = true;
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    expect(sendClick).not.toHaveBeenCalled();
    send.disabled = false;
    await vi.advanceTimersByTimeAsync(0);
    expect((await pending).status).toBe("sent");
    expect(sendClick).toHaveBeenCalledTimes(1);
  });

  it("reports submitted instead of success when the native site does not acknowledge sending", async () => {
    const { share, sendClick } = fixture(["unique_88"], "");
    const pending = autoShare(share, ["unique_88"], controller.signal, () => true);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await pending).status).toBe("submitted");
    expect(sendClick).toHaveBeenCalledTimes(1);
  });

  it("reports a native sending failure without retrying", async () => {
    const { share, sendClick } = fixture(["unique_88"], "发送失败");
    expect((await autoShare(share, ["unique_88"], controller.signal, () => true)).status).toBe("failed");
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
    await vi.advanceTimersByTimeAsync(0);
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
    vi.spyOn(share, "click").mockImplementation(() => { throw new Error("unavailable"); });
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
    expect(root.querySelector<HTMLInputElement>("input")!.value).toBe("unique_88, friend_99");
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(false);
    expect(document.querySelector('[data-e2e="video-share-container"]')).toBeNull();
  });

  it("saves normalized IDs and can disable automatic sharing by saving an empty value", () => {
    const root = ensureShareSettings();
    const launcher = root.querySelector<HTMLButtonElement>(".launcher")!;
    launcher.click();
    const input = root.querySelector<HTMLInputElement>("input")!;
    input.value = "@Unique_88，friend_99 unique_88";
    submitSettings(root.querySelector<HTMLFormElement>("form")!);
    expect(readShareIds()).toEqual(["unique_88", "friend_99"]);
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(true);
    launcher.click();
    input.value = "";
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
    expect(root.activeElement).toBe(root.querySelector(".primary"));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(root.querySelector<HTMLElement>(".overlay")!.hidden).toBe(true);
    expect(root.activeElement).toBe(launcher);
    document.removeEventListener("keydown", pageKey);
  });
});
