// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { parseCount } from "../scripts/douyin-four-actions/src/count";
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
