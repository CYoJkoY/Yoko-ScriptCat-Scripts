// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { parseCount } from "../scripts/douyin-four-actions/src/count";
import { findActions, installFor } from "../scripts/douyin-four-actions/src/index";
import { findRecentContacts } from "../scripts/douyin-four-actions/src/recent-share";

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
});

describe("recent share friends", () => {
  it("lists avatar contacts in display order and skips the overflow control", () => {
    document.body.innerHTML = `
      <div class="share-list">
        <button><img alt="小明"><span>小明</span></button>
        <button>更多</button>
        <button><img alt="小红"><span>小红</span></button>
        <button><img alt="小明"><span>小明</span></button>
      </div>
    `;
    const contacts = findRecentContacts(document, 6);
    expect(contacts.map((contact) => contact.key)).toEqual(["小明", "小红"]);
  });
});

describe("Douyin action bar integration", () => {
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
  });
});
