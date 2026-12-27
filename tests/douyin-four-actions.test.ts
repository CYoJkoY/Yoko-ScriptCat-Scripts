// @vitest-environment jsdom

import { describe, expect, it, onTestFinished, vi } from "vitest";
import { formatCount, parseCount } from "../scripts/douyin-four-actions/src/count";
import { findActions, installFor, isSameVideo } from "../scripts/douyin-four-actions/src/index";
import { findRecentContacts } from "../scripts/douyin-four-actions/src/recent-share";
import * as sharing from "../scripts/douyin-four-actions/src/auto-share";

describe("Douyin action count parsing", () => {
  it.each([
    ["1.2万", 12_000],
    ["3亿", 300_000_000],
    ["2.5千", 2_500],
    ["1,234", 1_234],
    ["0", 0],
  ])("parses %s", (input, expected) => {
    expect(parseCount(input)).toBe(expected);
  });

  it("returns null when no count is present", () => {
    expect(parseCount("分享")).toBeNull();
  });

  it.each([
    [4236, "4236"],
    [129_000, "12.9万"],
    [753_000, "75.3万"],
    [100_000, "10万"],
    [150_000_000, "1.5亿"],
  ])("formats %d like Douyin's compact count: %s", (input, expected) => {
    expect(formatCount(input)).toBe(expected);
  });
});

describe("recent share friends", () => {
  it("preserves same-name contacts in display order and skips the overflow control", () => {
    document.body.innerHTML = `
      <div data-e2e="video-share-container" class="share-list">
        <button><img alt="小明"><span>小明</span></button>
        <button>更多</button>
        <button><img alt="小红"><span>小红</span></button>
        <button><img alt="小明"><span>小明</span></button>
      </div>
    `;
    const contacts = findRecentContacts(document, 6);
    expect(contacts.map((contact) => contact.key)).toEqual(["小明", "小红", "小明"]);
  });

  it("identifies a contact by its explicit Douyin ID", () => {
    document.body.innerHTML = `
      <div data-e2e="video-share-container">
        <button data-douyin-id="unique_88"><img alt="小明"><span>小明</span></button>
      </div>
    `;
    expect(findRecentContacts(document)[0]?.douyinId).toBe("unique_88");
  });

  it("does not mistake unrelated page avatars for share recipients", () => {
    document.body.innerHTML = `
      <button><img alt="作者"></button>
      <div data-e2e="video-share-container"><button>复制链接</button></div>
    `;
    expect(findRecentContacts(document, 6)).toEqual([]);
  });
});

describe("Douyin action bar integration", () => {
  it.each(["data-aweme-id", "data-video-id", "data-item-id", "src"])("resets a reused profile video when %s changes", (attribute) => {
    document.body.innerHTML = `<div data-e2e="sliderVideo"><video></video><div><div><div data-e2e="video-player-digg">9</div></div></div></div>`;
    const root = document.querySelector<HTMLElement>('[data-e2e="sliderVideo"]')!;
    const target = attribute === "src" ? root.querySelector("video")! : root;
    target.setAttribute(attribute, "first");
    const actions = findActions(document)!;
    installFor(actions);
    const button = document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!;
    button.classList.add("yoko-douyin-four-actions--active");
    target.setAttribute(attribute, "second");
    installFor(actions);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
  });

  it("clears the previous video's active state when the action bar is reused", () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div class="bar">
        <div tabindex="0"><div data-e2e="video-player-digg">9</div></div>
      </div></div>
      <div data-e2e="feed-active-video"></div>
    `;
    const firstActions = findActions(document)!;
    installFor(firstActions);
    const button = document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!;
    button.classList.add("yoko-douyin-four-actions--active");
    const nextVideo = document.querySelectorAll<HTMLElement>("[data-e2e='feed-active-video']")[1]!;
    nextVideo.append(firstActions.like.parentElement!.parentElement!);
    installFor(firstActions);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
    expect(button.classList.contains("yoko-douyin-four-actions--partial")).toBe(false);
  });

  it("keeps the share transaction on the same active video when its like control rerenders", () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div class="bar">
        <div class="like-wrapper"><div data-e2e="video-player-digg">9</div></div>
      </div></div>
    `;
    const originalLike = document.querySelector<HTMLElement>('[data-e2e="video-player-digg"]')!;
    const originalVideo = originalLike.closest('[data-e2e="feed-active-video"]');
    const replacement = document.createElement("div");
    replacement.dataset["e2e"] = "video-player-digg";
    originalLike.replaceWith(replacement);
    expect(originalLike.isConnected).toBe(false);
    expect(isSameVideo(replacement, originalVideo)).toBe(true);
  });

  it("cancels the share transaction when the active video container changes", () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div data-e2e="video-player-digg"></div></div>
      <div data-e2e="feed-active-video"><div data-e2e="video-player-digg"></div></div>
    `;
    const [originalLike, nextLike] = document.querySelectorAll<HTMLElement>('[data-e2e="video-player-digg"]');
    expect(isSameVideo(nextLike, originalLike.closest('[data-e2e="feed-active-video"]'))).toBe(false);
    expect(isSameVideo(undefined, originalLike.closest('[data-e2e="feed-active-video"]'))).toBe(false);
  });

  it("detects the desktop action controls even without a recommend control", () => {
    document.body.innerHTML = `
      <div class="D0ZulesG">
        <div class="avatar"></div>
        <div tabindex="0"><div data-e2e="video-player-digg">2.4万</div></div>
        <div tabindex="0"><div data-e2e="feed-comment-icon">800</div></div>
        <div data-e2e="video-player-collect">1200</div>
        <div><div data-e2e="video-player-share">400</div></div>
      </div>
    `;

    const actions = findActions(document);
    expect(actions?.like.dataset["e2e"]).toBe("video-player-digg");
    expect(actions?.favorite?.dataset["e2e"]).toBe("video-player-collect");
    expect(actions?.share?.dataset["e2e"]).toBe("video-player-share");
    expect(actions?.recommend).toBeUndefined();
  });

  it("inserts the button as a visible sibling directly above the like wrapper", () => {
    document.body.innerHTML = `
      <div class="D0ZulesG">
        <div class="avatar"></div>
        <div class="like-wrapper" tabindex="0"><div data-e2e="video-player-digg">2.4万</div></div>
        <div tabindex="0"><div data-e2e="feed-comment-icon">800</div></div>
        <div data-e2e="video-player-collect">1200</div>
        <div><div data-e2e="video-player-share">400</div></div>
      </div>
    `;

    const actions = findActions(document);
    expect(actions).not.toBeNull();
    installFor(actions!);

    const button = document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions");
    const likeWrapper = document.querySelector(".like-wrapper");
    expect(button?.parentElement).toBe(likeWrapper?.parentElement);
    expect(button?.nextElementSibling).toBe(likeWrapper);
    expect(likeWrapper?.contains(button)).toBe(false);
    expect(button?.querySelector(".yoko-douyin-four-actions__count")?.textContent).toBe("400");
    expect(button?.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 28 28");
    expect(button?.querySelector("svg path")?.getAttribute("d")).not.toContain("M12 21");
  });

  it.each(["like", "favorite", "share"])("uses %s when it has the smallest of the three displayed counts", (minimum) => {
    const count = (action: string): string => action === minimum ? "1.2万" : "2.4万";
    document.body.innerHTML = `
      <div data-e2e="feed-active-video">
        <button aria-label="推荐：0"></button>
        <div class="bar">
          <div tabindex="0"><div data-e2e="video-player-digg">${count("like")}</div></div>
          <div data-e2e="video-player-collect"><span class="action-count">${count("favorite")}</span></div>
          <div data-e2e="video-player-share"><svg></svg><span>${count("share")}</span></div>
          <div data-e2e="feed-comment-icon">2</div>
        </div>
      </div>
    `;
    installFor(findActions(document)!);
    expect(document.querySelector(".yoko-douyin-four-actions__count")?.textContent).toBe("1.2万");
  });

  it("ignores a missing or changing recommendation count", async () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div class="bar">
        <div><div data-e2e="video-player-digg">900</div></div>
        <div><button data-e2e="video-player-recommend">推荐</button><span title="快捷键 2">P</span></div>
        <div data-e2e="video-player-collect">1200</div>
        <div><div data-e2e="video-player-share"></div><span>400</span></div>
      </div></div>
    `;
    installFor(findActions(document)!);
    const count = document.querySelector(".yoko-douyin-four-actions__count")!;
    expect(count.textContent).toBe("400");
    const recommend = document.querySelector('[data-e2e="video-player-recommend"]')!;
    recommend.setAttribute("aria-label", "推荐 0");
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(count.textContent).toBe("400");
    recommend.setAttribute("aria-label", "推荐 99亿");
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(count.textContent).toBe("400");
  });

  it("distinguishes a missing share count from zero and updates after native rerenders", async () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div class="bar">
        <div><div data-e2e="video-player-digg"><span>129,000</span></div></div>
        <div data-e2e="video-player-collect"><span class="action-count"><span>15.1万</span></span></div>
        <div><div data-e2e="video-player-share"><svg></svg></div><span class="share-count"></span></div>
      </div></div>
    `;
    installFor(findActions(document)!);
    const count = document.querySelector(".yoko-douyin-four-actions__count")!;
    const nativeShareCount = document.querySelector(".share-count")!;
    expect(count.textContent).toBe("—");
    for (const [native, expected] of [["0", "0"], ["12.9万", "12.9万"], ["4,236", "4236"]]) {
      nativeShareCount.textContent = native;
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      expect(count.textContent).toBe(expected);
    }
  });

  it("uses the active video's bar instead of a stale hidden bar", () => {
    document.body.innerHTML = `
      <div aria-hidden="true"><div class="old-bar"><div tabindex="0"><div data-e2e="video-player-digg">9</div></div></div></div>
      <div data-e2e="feed-active-video"><div class="current-bar">
        <div tabindex="0"><div data-e2e="video-player-digg">2</div></div>
        <div data-e2e="video-player-collect">2</div><div data-e2e="video-player-share">2</div>
      </div></div>
    `;
    expect(findActions(document)?.like.textContent).toBe("2");
  });

  it("reinstalls the control when navigation replaces the video action bar", async () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div class="old-bar">
        <div tabindex="0"><div data-e2e="video-player-digg">2</div></div>
        <div data-e2e="video-player-collect">2</div><div data-e2e="video-player-share">2</div>
      </div></div>
    `;
    installFor(findActions(document)!);
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div class="new-bar">
        <div tabindex="0"><div data-e2e="video-player-digg">3</div></div>
        <div data-e2e="video-player-collect">3</div><div data-e2e="video-player-share">3</div>
      </div></div>
    `;
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(document.querySelector(".new-bar .yoko-douyin-four-actions")).not.toBeNull();
  });

  it("dispatches Douyin's P recommend shortcut when the four-action button is clicked", () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video">
        <div class="bar">
          <div tabindex="0"><div data-e2e="video-player-digg">9</div></div>
          <div data-e2e="video-player-collect">9</div><div data-e2e="video-player-share">9</div>
        </div>
      </div>
    `;
    const keys: string[] = [];
    document.addEventListener("keydown", (event) => keys.push((event as KeyboardEvent).key));
    const actions = findActions(document)!;
    expect(actions.recommend).toBeUndefined();
    installFor(actions);
    document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!.click();
    expect(keys).toEqual(["p"]);
  });

  it("does not click a recommend control that is already recommended", () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video">
        <div class="bar"><div tabindex="0"><div data-e2e="video-player-digg">9</div></div></div>
        <div data-e2e="video-player-recommend" data-e2e-state="video-player-is-recommended">已推荐</div>
      </div>
    `;
    const clicks: string[] = [];
    document.querySelector('[data-e2e="video-player-recommend"]')!
      .addEventListener("click", () => clicks.push("recommend"));
    installFor(findActions(document)!);
    document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!.click();
    expect(clicks).toEqual([]);
  });

  it("ignores related-content text that only looks like a recommend action", () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video">
        <div class="bar"><div tabindex="0"><div data-e2e="video-player-digg">9</div></div></div>
        <a href="/search?q=1"><div>相关推荐</div></a>
      </div>
    `;
    expect(findActions(document)?.recommend).toBeUndefined();
  });

  it("keeps the button partial and does not open sharing when no recipients are configured", async () => {
    document.body.innerHTML = `
      <div data-e2e="feed-active-video">
        <div class="bar">
          <div tabindex="0"><div data-e2e="video-player-digg">9</div></div>
          <div data-e2e="video-player-collect">9</div><div data-e2e="video-player-share">9</div>
        </div>
      </div>
    `;
    installFor(findActions(document)!);
    const button = document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!;
    const shareClick = vi.fn();
    document.querySelector('[data-e2e="video-player-share"]')!.addEventListener("click", shareClick);
    button.click();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(shareClick).not.toHaveBeenCalled();
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
    expect(button.classList.contains("yoko-douyin-four-actions--partial")).toBe(true);
    expect(button.disabled).toBe(false);
  });

  it.each(["removed", "replaced"])("notifies and remembers confirmed completion when the current video is %s before continuation", async (mode) => {
    const values = new Map<string, string>();
    const originalStorage = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    });
    const render = (id: string) => `
      <div data-e2e="feed-active-video" data-aweme-id="${id}"><div class="bar">
        <div tabindex="0"><div data-e2e="video-player-digg">9</div></div>
        <div data-e2e="video-player-collect">9</div>
        <div><div data-e2e="video-player-share">9</div></div>
      </div></div>
    `;
    document.body.innerHTML = render(`confirmed-${mode}`);
    const result = vi.spyOn(sharing, "autoShare").mockImplementationOnce(async () => {
      document.querySelector('[data-e2e="feed-active-video"]')!.remove();
      if (mode === "replaced") {
        document.body.insertAdjacentHTML("afterbegin", render(`next-${mode}`));
        installFor(findActions(document)!);
      }
      return { status: "sent", message: "抖音已确认分享成功。" };
    });
    onTestFinished(() => {
      result.mockRestore();
      if (originalStorage) Object.defineProperty(window, "localStorage", originalStorage);
    });
    installFor(findActions(document)!);
    document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!.click();
    await vi.waitFor(() => {
      expect(document.getElementById("yoko-douyin-four-actions-settings")?.shadowRoot
        ?.querySelector(".notice.visible [role=status]")?.textContent).toBe("四连成功");
    });
    expect(values.has(`yoko-douyin-four-actions-completed:video:confirmed-${mode}`)).toBe(true);
    expect(document.querySelector(".yoko-douyin-four-actions--active")).toBeNull();
    const settings = document.getElementById("yoko-douyin-four-actions-settings")!.shadowRoot!;
    settings.querySelector<HTMLButtonElement>(".dismiss")!.click();
    document.querySelector('[data-e2e="feed-active-video"]')?.remove();
    document.body.insertAdjacentHTML("afterbegin", render(`confirmed-${mode}`));
    installFor(findActions(document)!);
    expect(document.querySelector(".yoko-douyin-four-actions--active")).not.toBeNull();
    expect(settings.querySelector(".notice.visible")).toBeNull();
  });

  it.each([
    ["sliderVideo", "/a.mp4?sign=old", "/b.mp4?sign=old", "/a.mp4?sign=new"],
    ["feed-active-video", "/play?video_id=11&token=a", "/play?video_id=22&token=a", "/play?video_id=11&token=b"],
    ["sliderVideo", "blob:first", "blob:second", "blob:revisit"],
  ])("sends once to the configured ID and restores completion on returning to %s: %s", async (container, first, second, revisit) => {
    const setTimeoutSpy = vi.spyOn(window, "setTimeout");
    const originalUrl = location.href;
    onTestFinished(() => {
      setTimeoutSpy.mockRestore();
      if (location.href !== originalUrl) history.replaceState(null, "", originalUrl);
    });
    const values = new Map<string, string>([["yoko-douyin-four-actions-share-ids", "unique_88"]]);
    const prefix = "yoko-douyin-four-actions-completed:";
    for (let index = 1000; index > 0; index--) values.set(`${prefix}video:old-${index}`, String(index));
    const keys = [...values.keys()];
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        get length() { return keys.length; },
        key: (index: number) => keys[index] ?? null,
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (!values.has(key)) keys.push(key);
          values.set(key, value);
        },
        removeItem: (key: string) => {
          if (values.delete(key)) keys.splice(keys.indexOf(key), 1);
        },
      },
    });
    const render = (source: string) => `
      <div data-e2e="${container}"><video src="${source}"></video><div class="bar">
        <div tabindex="0"><div data-e2e="video-player-digg">9</div></div>
        <div data-e2e="video-player-collect">9</div>
        <div><div data-e2e="video-player-share">9</div></div>
      </div></div>
    `;
    if (first.startsWith("blob:")) history.replaceState(null, "", "?modal_id=123");
    document.body.innerHTML = render(first);
    let sends = 0;
    document.querySelector('[data-e2e="video-player-share"]')!.addEventListener("mouseover", () => {
      const panel = document.createElement("div");
      panel.dataset["e2e"] = "video-share-container";
      panel.innerHTML = `
        <div data-douyin-id="unique_88"><img alt="好友"><button data-e2e="share-friend-send">发送</button></div>
      `;
      panel.querySelector("[data-e2e='share-friend-send']")!.addEventListener("click", () => {
        sends += 1;
        const status = document.createElement("p");
        status.setAttribute("data-e2e", "share-toast");
        status.textContent = "分享成功";
        document.body.append(status);
        panel.remove();
      });
      document.body.append(panel);
    });
    installFor(findActions(document)!);
    const button = document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!;
    button.click();
    button.click();
    await vi.waitFor(() => expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(true));
    expect(sends).toBe(1);
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 1500);
    const settings = document.getElementById("yoko-douyin-four-actions-settings")!.shadowRoot!;
    expect(document.querySelector('[data-e2e="share-toast"]')?.hasAttribute("data-yoko-native-notice")).toBe(true);
    expect(settings.querySelector(".notice.visible:not([hidden])[aria-hidden='false'] [role='status']")?.textContent)
      .toBe("四连成功");
    settings.querySelector<HTMLButtonElement>(".dismiss")!.click();
    expect([...values.keys()].filter(key => key.startsWith(prefix))).toHaveLength(1000);
    expect(values.has(`${prefix}video:old-1`)).toBe(false);
    expect(values.has(`${prefix}video:old-2`)).toBe(true);
    expect(values.get("yoko-douyin-four-actions-share-ids")).toBe("unique_88");
    if (second.startsWith("blob:")) history.replaceState(null, "", "?modal_id=456");
    document.querySelector("video")!.src = second;
    installFor(findActions(document)!);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
    if (revisit.startsWith("blob:")) history.replaceState(null, "", "?modal_id=123");
    document.querySelector("video")!.src = revisit;
    installFor(findActions(document)!);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(true);
    expect(settings.querySelector(".notice.visible")).toBeNull();
    document.body.innerHTML = render(revisit);
    installFor(findActions(document)!);
    expect(document.querySelector(".yoko-douyin-four-actions--active")?.getAttribute("aria-label")).toContain("已确认分享成功");
    document.body.replaceChildren();
    window.localStorage.setItem(`${prefix}video:legacy`, "1");
    vi.resetModules();
    const fresh = await import("../scripts/douyin-four-actions/src/index");
    expect(values.has(`${prefix}video:legacy`)).toBe(false);
    expect(values.has(`${prefix}video:old-2`)).toBe(true);
    document.body.innerHTML = render(revisit);
    fresh.installFor(fresh.findActions(document)!);
    expect(document.querySelector(".yoko-douyin-four-actions--active")).not.toBeNull();
    if (second.startsWith("blob:")) history.replaceState(null, "", "?modal_id=456");
    document.body.innerHTML = render(second);
    fresh.installFor(fresh.findActions(document)!);
    expect(document.querySelector(".yoko-douyin-four-actions--active")).toBeNull();
    expect(sends).toBe(1);
  });

  it("restores a completed video from browser storage without affecting another video", () => {
    const values = new Map<string, string>([
      ["yoko-douyin-four-actions-completed:video:persisted-video", "1"],
    ]);
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
    document.body.innerHTML = `
      <div data-e2e="feed-active-video" data-aweme-id="persisted-video"><div class="bar">
        <div><div data-e2e="video-player-digg">9</div></div>
        <div data-e2e="video-player-collect">9</div>
        <div><div data-e2e="video-player-share">9</div></div>
      </div></div>
    `;
    installFor(findActions(document)!);
    const button = document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!;
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(true);

    document.querySelector<HTMLElement>('[data-e2e="feed-active-video"]')!.setAttribute("data-aweme-id", "new-video");
    installFor(findActions(document)!);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
    document.querySelector('[data-e2e="feed-active-video"]')!.removeAttribute("data-aweme-id");
    document.body.insertAdjacentHTML("afterbegin", '<div data-aweme-id="persisted-video"></div>');
    installFor(findActions(document)!);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
    const originalUrl = location.href;
    onTestFinished(() => history.replaceState(null, "", originalUrl));
    history.replaceState(null, "", "?modal_id=persisted-video");
    button.closest('[data-e2e="feed-active-video"]')!.insertAdjacentHTML("afterbegin", '<video src="/play?aweme_id=new-video"></video>');
    installFor(findActions(document)!);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
  });

  it("cancels pending sharing on user navigation without showing progress notices", async () => {
    window.localStorage.setItem("yoko-douyin-four-actions-share-ids", "unique_88");
    document.body.innerHTML = `
      <div data-e2e="feed-active-video"><div class="bar">
        <div><div data-e2e="video-player-digg">9</div></div>
        <div data-e2e="video-player-collect">9</div>
        <div><div data-e2e="video-player-share">9</div></div>
      </div></div>
    `;
    const panel = document.createElement("div");
    panel.dataset["e2e"] = "video-share-container";
    panel.innerHTML = `<div data-douyin-id="unique_88"><img alt="好友"><button data-e2e="share-friend-send" disabled>发送</button></div>
      <button aria-label="关闭">关闭</button>`;
    const send = panel.querySelector<HTMLButtonElement>('[data-e2e="share-friend-send"]')!;
    const sends = vi.fn();
    send.addEventListener("click", sends);
    panel.querySelector('[aria-label="关闭"]')!.addEventListener("click", () => panel.remove());
    document.querySelector('[data-e2e="video-player-share"]')!.addEventListener("mouseover", () => document.body.append(panel));
    installFor(findActions(document)!);
    const button = document.querySelector<HTMLButtonElement>(".yoko-douyin-four-actions")!;
    button.click();
    expect(button.disabled).toBe(true);
    const root = document.getElementById("yoko-douyin-four-actions-settings")!.shadowRoot!;
    expect(root.querySelector<HTMLElement>(".notice")!.classList.contains("visible")).toBe(false);
    document.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    send.disabled = false;
    expect(sends).not.toHaveBeenCalled();
    expect(button.disabled).toBe(false);
    expect(panel.isConnected).toBe(false);
    expect(root.querySelector<HTMLElement>(".notice")!.classList.contains("visible")).toBe(false);
    expect(button.classList.contains("yoko-douyin-four-actions--active")).toBe(false);
  });
});
