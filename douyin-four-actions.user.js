// ==UserScript==
// @name         Douyin Four Actions
// @namespace    https://cyojkoy.github.io/Payment/
// @version      1.2.0
// @description  在抖音视频操作栏添加一键四连按钮，依次执行点赞、推荐、收藏和分享，并显示四项计数中的最小值；分享面板顶部提供最近好友，点选即可直接分享。
// @author       Yoko
// @updateURL    https://cdn.jsdelivr.net/gh/CYoJkoY/Yoko-ScriptCat-Scripts@main/dist/douyin-four-actions.user.js
// @downloadURL  https://ghfast.top/https://raw.githubusercontent.com/CYoJkoY/Yoko-ScriptCat-Scripts/main/dist/douyin-four-actions.user.js
// @match        https://www.douyin.com/*
// @run-at       document-idle
// @grant        none
// @icon         data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2064%2064%22%20role=%22img%22%20aria-label=%22Douyin%20Four%20Actions,%20adapted%20from%20the%20Douyin%20logo%20mark%22%3E%20%3C!--%20Adapted%20from%20the%20official%20Douyin%20mark%20(https://www.douyin.com/favicon.ico):%20the%20chromatic-offset%20note%20is%20kept,%20and%20a%20four-actions%20badge%20is%20added.%20--%3E%20%3Crect%20width=%2264%22%20height=%2264%22%20rx=%2215%22%20fill=%22%230b0b10%22/%3E%20%3Cg%20transform=%22translate(-1.7%20-1.7)%22%20fill=%22%2325f4ee%22%20stroke=%22%2325f4ee%22%3E%20%3Ccircle%20cx=%2222%22%20cy=%2242%22%20r=%229%22/%3E%20%3Crect%20x=%2229%22%20y=%2210%22%20width=%227.5%22%20height=%2232%22/%3E%20%3Cpath%20d=%22M36.5%2011c.6%207.6%205.2%2012.2%2012.5%2012.6%22%20fill=%22none%22%20stroke-width=%227%22%20stroke-linecap=%22round%22/%3E%20%3C/g%3E%20%3Cg%20transform=%22translate(1.7%201.7)%22%20fill=%22%23fe2c55%22%20stroke=%22%23fe2c55%22%3E%20%3Ccircle%20cx=%2222%22%20cy=%2242%22%20r=%229%22/%3E%20%3Crect%20x=%2229%22%20y=%2210%22%20width=%227.5%22%20height=%2232%22/%3E%20%3Cpath%20d=%22M36.5%2011c.6%207.6%205.2%2012.2%2012.5%2012.6%22%20fill=%22none%22%20stroke-width=%227%22%20stroke-linecap=%22round%22/%3E%20%3C/g%3E%20%3Cg%20fill=%22%23fff%22%20stroke=%22%23fff%22%3E%20%3Ccircle%20cx=%2222%22%20cy=%2242%22%20r=%229%22/%3E%20%3Crect%20x=%2229%22%20y=%2210%22%20width=%227.5%22%20height=%2232%22/%3E%20%3Cpath%20d=%22M36.5%2011c.6%207.6%205.2%2012.2%2012.5%2012.6%22%20fill=%22none%22%20stroke-width=%227%22%20stroke-linecap=%22round%22/%3E%20%3C/g%3E%20%3Crect%20x=%2231%22%20y=%2231%22%20width=%2232%22%20height=%2232%22%20rx=%2210%22%20fill=%22%23fe2c55%22%20stroke=%22%230b0b10%22%20stroke-width=%222.5%22/%3E%20%3Ctext%20x=%2247%22%20y=%2255%22%20text-anchor=%22middle%22%20fill=%22%23fff%22%20font-family=%22Arial,%20Helvetica,%20sans-serif%22%20font-size=%2224%22%20font-weight=%22700%22%3E4%3C/text%3E%20%3C/svg%3E
// @license      MIT
// ==/UserScript==

"use strict";
(() => {
  // scripts/douyin-four-actions/src/count.ts
  var COUNT_PATTERN = /(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*(?:万|亿|千|k|m)?)/gi;
  function parseCount(text) {
    const match = text.match(COUNT_PATTERN)?.at(-1)?.replace(/\s/g, "");
    if (match === void 0) return null;
    const normalized = match.toLowerCase().replace(/,/g, "");
    const amount = Number.parseFloat(normalized);
    if (!Number.isFinite(amount)) return null;
    if (normalized.endsWith("亿")) return Math.round(amount * 1e8);
    if (normalized.endsWith("万")) return Math.round(amount * 1e4);
    if (normalized.endsWith("千") || normalized.endsWith("k")) return Math.round(amount * 1e3);
    if (normalized.endsWith("m")) return Math.round(amount * 1e6);
    return amount;
  }

  // scripts/douyin-four-actions/src/recent-share.ts
  var SKIP_LABEL = /^(更多|展开|收起|取消|关闭|搜索|全部|返回|发送|分享|完成|上一步)$/;
  var CONTACT_SELECTOR = 'button,[role="button"],[role="option"],[tabindex],a[href]';
  function contactLabel(element) {
    const labels = [
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.querySelector("img")?.getAttribute("alt"),
      element.textContent
    ];
    return labels.map((label) => label?.replace(/\s+/g, " ").trim() ?? "").find(Boolean) ?? "";
  }
  function findRecentContacts(root, limit = 6) {
    const contacts = [];
    const seen = /* @__PURE__ */ new Set();
    for (const element of root.querySelectorAll(CONTACT_SELECTOR)) {
      if (element.closest("[data-yoko-recent-friends]")) continue;
      const hasAvatar = element.querySelector("img,[class*='avatar'],[class*='Avatar']") !== null;
      if (!hasAvatar) continue;
      const label = contactLabel(element);
      const key = label || element.outerHTML.slice(0, 160);
      if (!key || SKIP_LABEL.test(label) || seen.has(key)) continue;
      seen.add(key);
      contacts.push({ key, element });
      if (contacts.length === limit) break;
    }
    return contacts;
  }

  // scripts/douyin-four-actions/src/index.ts
  var BUTTON_CLASS = "yoko-douyin-four-actions";
  var ACTIVE_CLASS = `${BUTTON_CLASS}--active`;
  var RECENT_ATTRIBUTE = "data-yoko-recent-friends";
  var LABELS = {
    like: ["点赞", "已点赞", "like", "liked"],
    recommend: ["推荐", "已推荐", "recommend"],
    favorite: ["收藏", "已收藏", "favorite", "favourite", "collect", "collected"],
    share: ["分享", "share"]
  };
  var actionNames = Object.keys(LABELS);
  var completedVideos = /* @__PURE__ */ new WeakSet();
  function normalize(value) {
    return value.replace(/[\s·:：]/g, "").toLowerCase();
  }
  function labelOf(element) {
    return normalize([
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.dataset["e2e"],
      element.dataset["testid"],
      element.textContent
    ].filter(Boolean).join(" "));
  }
  function matchesAction(element, action) {
    const label = labelOf(element);
    if (!label || label.length > 48) return false;
    if (action === "like" && /dislike|unlike|不喜欢/.test(label)) return false;
    return LABELS[action].some((term) => label.includes(normalize(term)));
  }
  function findActions(root) {
    const matches = {};
    const douyinActions = {
      like: '[data-e2e="video-player-digg"]',
      recommend: '[data-e2e="video-player-recommend"]',
      favorite: '[data-e2e="video-player-collect"]',
      share: '[data-e2e="video-player-share"]'
    };
    for (const action of actionNames) {
      const element = root.querySelector(douyinActions[action]);
      if (element) matches[action] = element;
    }
    const candidates = root.querySelectorAll(
      'button,[role="button"],[data-e2e],[aria-label],[title]'
    );
    for (const element of candidates) {
      if (element.closest(`.${BUTTON_CLASS}`)) continue;
      for (const action of actionNames) {
        if (matches[action] === void 0 && matchesAction(element, action)) {
          matches[action] = element;
        }
      }
    }
    const like = matches.like;
    if (!like) return null;
    const actionBar = like.parentElement?.parentElement;
    if (actionBar) {
      for (const action of actionNames) {
        const element = matches[action];
        if (element && !actionBar.contains(element)) delete matches[action];
      }
    }
    return matches;
  }
  function countFor(element) {
    const explicit = element.querySelector(
      '[data-e2e*="count"],[class*="count"],[class*="Count"]'
    );
    const text = explicit?.textContent ?? element.parentElement?.textContent ?? element.textContent ?? "";
    return parseCount(text) ?? 0;
  }
  function isActive(element, action) {
    if (element.getAttribute("aria-pressed") === "true") return true;
    const label = labelOf(element);
    if (LABELS[action].some((term) => term.startsWith("已") && label.includes(normalize(term)))) {
      return true;
    }
    return /(?:^|[-_\s])(active|selected|liked|collected)(?:$|[-_\s])/i.test(element.className) || element.dataset["state"] === "active";
  }
  function createIcon() {
    const namespace = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(namespace, "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("class", `${BUTTON_CLASS}__icon`);
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", "M12 21s-8.5-5.2-8.5-11.1A4.9 4.9 0 0 1 12 7.2a4.9 4.9 0 0 1 8.5 2.7C20.5 15.8 12 21 12 21Z");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.8");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    icon.append(path);
    return icon;
  }
  function styleButton() {
    if (document.getElementById(`${BUTTON_CLASS}-style`)) return;
    const style = document.createElement("style");
    style.id = `${BUTTON_CLASS}-style`;
    style.textContent = `
    .${BUTTON_CLASS}{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:0;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}
    .${BUTTON_CLASS}__icon{display:block;width:28px;height:28px;overflow:visible}
    .${BUTTON_CLASS}__count{font-size:12px;line-height:16px;white-space:nowrap}
    .${BUTTON_CLASS}--active{color:#fe2c55}
    .${BUTTON_CLASS}--active .${BUTTON_CLASS}__icon path{fill:currentColor}
    .${BUTTON_CLASS}:focus-visible{outline:2px solid currentColor;outline-offset:3px;border-radius:4px}
    .${BUTTON_CLASS}-recent{position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:6px;max-width:min(92vw,560px);padding:10px;border-radius:14px;background:#161823;color:#fff;box-shadow:0 8px 28px #0008;font:13px/1.4 system-ui,sans-serif}
    .${BUTTON_CLASS}-recent__title{flex-basis:100%;margin:0 2px 2px;color:#ffffffb3;font-size:12px}
    .${BUTTON_CLASS}-recent__friend{max-width:140px;padding:6px 10px;border:0;border-radius:999px;background:#ffffff1a;color:inherit;font:inherit;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .${BUTTON_CLASS}-recent__friend:hover,.${BUTTON_CLASS}-recent__friend:focus-visible{background:#fe2c55}
  `;
    (document.head ?? document.documentElement).append(style);
  }
  function shareWithRecentFriend(share) {
    share.click();
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      const strip = document.querySelector(`[${RECENT_ATTRIBUTE}]`);
      const contacts = findRecentContacts(document);
      if (strip !== null && contacts.length > 0) {
        window.clearInterval(timer);
        return;
      }
      if (tries > 30) {
        window.clearInterval(timer);
        strip?.remove();
        return;
      }
      if (strip !== null || contacts.length === 0) return;
      const panel = document.createElement("div");
      panel.className = `${BUTTON_CLASS}-recent`;
      panel.setAttribute(RECENT_ATTRIBUTE, "");
      const title = document.createElement("p");
      title.className = `${BUTTON_CLASS}-recent__title`;
      title.textContent = "最近好友 · 直接分享";
      panel.append(title);
      for (const contact of contacts) {
        const friend = document.createElement("button");
        friend.type = "button";
        friend.className = `${BUTTON_CLASS}-recent__friend`;
        friend.textContent = contact.key;
        friend.addEventListener("click", () => {
          contact.element.click();
          panel.remove();
        });
        panel.append(friend);
      }
      document.body.append(panel);
      window.clearInterval(timer);
      const close = () => {
        if (panel.isConnected) panel.remove();
        document.removeEventListener("pointerdown", onPointerDown, true);
      };
      const onPointerDown = (event) => {
        if (!panel.contains(event.target)) close();
      };
      document.addEventListener("pointerdown", onPointerDown, true);
    }, 200);
  }
  function nearestVideoRoot(element) {
    return element.closest(
      '[data-e2e*="video"],[data-e2e*="Video"],article,[class*="video-info"],[class*="VideoInfo"]'
    ) ?? element.parentElement ?? element;
  }
  function updateCount(button, actions) {
    const counts = actionNames.map((action) => actions[action]).filter((element) => element !== void 0).map(countFor);
    const count = counts.length ? Math.min(...counts) : 0;
    const countElement = button.querySelector(`.${BUTTON_CLASS}__count`);
    const formatted = count.toLocaleString("zh-CN");
    if (countElement && countElement.textContent !== formatted) countElement.textContent = formatted;
  }
  function installFor(actions) {
    const like = actions.like;
    const likeWrapper = like.parentElement;
    const actionBar = likeWrapper?.parentElement;
    if (!likeWrapper || !actionBar) return;
    const existing = actionBar.querySelector(`.${BUTTON_CLASS}`);
    if (existing) {
      updateCount(existing, actions);
      return;
    }
    styleButton();
    const button = document.createElement("button");
    button.type = "button";
    button.className = BUTTON_CLASS;
    button.setAttribute("aria-label", "一键四连：点赞、推荐、收藏、分享");
    button.title = "一键点赞、推荐、收藏、分享";
    button.append(createIcon());
    const count = document.createElement("span");
    count.className = `${BUTTON_CLASS}__count`;
    button.append(count);
    const videoRoot = nearestVideoRoot(like);
    if (completedVideos.has(videoRoot)) button.classList.add(ACTIVE_CLASS);
    button.addEventListener("click", () => {
      const currentActions = findActions(document) ?? actions;
      for (const action of actionNames) {
        const element = currentActions[action];
        if (!element) continue;
        if (action === "share") {
          shareWithRecentFriend(element);
        } else if (!isActive(element, action)) {
          element.click();
        }
      }
      completedVideos.add(videoRoot);
      button.classList.add(ACTIVE_CLASS);
    });
    actionBar.insertBefore(button, likeWrapper);
    updateCount(button, actions);
  }
  function scan() {
    const actions = findActions(document);
    if (actions) installFor(actions);
  }
  function start() {
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
