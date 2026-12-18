// ==UserScript==
// @name         Douyin Four Actions
// @namespace    https://cyojkoy.github.io/Payment/
// @version      1.3.0
// @description  在抖音视频操作栏添加一键四连按钮，使用官方 P 快捷键推荐；可按抖音号设置自动分享，并显示四项计数中的最小值。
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
  function formatCount(count) {
    const value = Math.max(0, Math.round(count));
    const compact = (unitValue, unit) => {
      const rounded = (unitValue + Number.EPSILON).toFixed(1).replace(/\.0$/, "");
      return `${rounded}${unit}`;
    };
    if (value >= 1e8) return compact(value / 1e8, "亿");
    if (value >= 1e4) return compact(value / 1e4, "万");
    return String(value);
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
  function contactDouyinId(element) {
    const dataId = element.getAttribute("data-douyin-id");
    if (dataId && /^[\w.-]{2,30}$/.test(dataId)) return dataId.toLowerCase();
    const text = [
      element.textContent,
      element.querySelector("a[href]")?.getAttribute("href")
    ].filter(Boolean).join(" ");
    const explicitId = text.match(/(?:抖音号\s*[:：]\s*|@)([\w.-]{2,30})/i)?.[1];
    return explicitId?.toLowerCase() ?? null;
  }
  function findRecentContacts(root, limit = 6) {
    const contacts = [];
    const seen = /* @__PURE__ */ new Set();
    const sharePanel = root instanceof Document ? root.querySelector('[data-e2e="video-share-container"]') : root;
    if (!sharePanel) return contacts;
    for (const element of sharePanel.querySelectorAll(CONTACT_SELECTOR)) {
      if (element.closest("[data-yoko-recent-friends]")) continue;
      const hasAvatar = element.querySelector("img,[class*='avatar'],[class*='Avatar']") !== null;
      if (!hasAvatar) continue;
      const label = contactLabel(element);
      const key = label || element.outerHTML.slice(0, 160);
      if (!key || SKIP_LABEL.test(label) || seen.has(key)) continue;
      seen.add(key);
      contacts.push({ key, douyinId: contactDouyinId(element), element });
      if (contacts.length === limit) break;
    }
    return contacts;
  }

  // scripts/douyin-four-actions/src/index.ts
  var BUTTON_CLASS = "yoko-douyin-four-actions";
  var ACTIVE_CLASS = `${BUTTON_CLASS}--active`;
  var RECENT_ATTRIBUTE = "data-yoko-recent-friends";
  var SHARE_SETTINGS_KEY = "yoko-douyin-four-actions-share-ids";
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
    return [
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.dataset["e2e"],
      element.dataset["testid"],
      element.textContent
    ].filter(Boolean).join(" ");
  }
  function matchesAction(element, action) {
    const label = labelOf(element);
    if (!label || label.length > 48) return false;
    if (action === "like" && /dislike|unlike|不喜欢/.test(label)) return false;
    return LABELS[action].some((term) => label.includes(normalize(term)));
  }
  var RECOMMEND_EXCLUDE = /相关|不感兴趣|减少|举报|推荐给|更多/;
  function isRecommendControl(element) {
    if (element.closest(`.${BUTTON_CLASS}`) || element.closest("a[href]")) return false;
    if (/guide/i.test(element.dataset["e2e"] ?? "")) return false;
    const label = normalize([
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.textContent
    ].filter(Boolean).join(" "));
    if (!label || label.length > 24 || RECOMMEND_EXCLUDE.test(label)) return false;
    return /^(?:已)?推荐(?:\d[\d.万亿]*)?$/.test(label) || label === "recommend";
  }
  function isEditableTarget(target) {
    return target instanceof HTMLElement && (target.isContentEditable || target.closest("input,textarea,select,[role='textbox']") !== null);
  }
  function triggerRecommendShortcut() {
    if (isEditableTarget(document.activeElement)) return false;
    const event = new KeyboardEvent("keydown", {
      key: "p",
      code: "KeyP",
      bubbles: true,
      cancelable: true
    });
    document.dispatchEvent(event);
    return true;
  }
  function readShareIds() {
    try {
      return (window.localStorage.getItem(SHARE_SETTINGS_KEY) ?? "").split(/[\s,，;；]+/).map((id) => id.replace(/^@/, "").trim().toLowerCase()).filter((id) => /^[\w.-]{2,30}$/.test(id));
    } catch {
      return [];
    }
  }
  function writeShareIds(value) {
    const ids = [...new Set(value.split(/[\s,，;；]+/).map((id) => id.replace(/^@/, "").trim().toLowerCase()).filter((id) => /^[\w.-]{2,30}$/.test(id)))];
    try {
      window.localStorage.setItem(SHARE_SETTINGS_KEY, ids.join(","));
      return true;
    } catch {
      return false;
    }
  }
  function findActions(root) {
    const douyinActions = {
      like: '[data-e2e="video-player-digg"]',
      recommend: '[data-e2e="video-player-recommend"]',
      favorite: '[data-e2e="video-player-collect"]',
      share: '[data-e2e="video-player-share"]'
    };
    const likeElements = [...root.querySelectorAll(douyinActions.like)];
    const candidates = likeElements.map((like) => {
      const actionBar = like.parentElement?.parentElement;
      const activeVideo = like.closest('[data-e2e="feed-active-video"], [data-e2e="sliderVideo"]');
      const hidden = like.closest('[hidden], [aria-hidden="true"], [style*="display: none"], [style*="visibility: hidden"]') !== null;
      return { like, actionBar, activeVideo, hidden };
    }).filter((candidate) => candidate.actionBar && !candidate.hidden).sort((left, right) => Number(right.activeVideo !== null) - Number(left.activeVideo !== null));
    for (const candidate of candidates) {
      const matches = {};
      matches.like = candidate.like;
      for (const action of actionNames.slice(1)) {
        const element = candidate.actionBar?.querySelector(douyinActions[action]);
        if (element) matches[action] = element;
      }
      const fallbackCandidates = candidate.actionBar?.querySelectorAll(
        'button,[role="button"],[data-e2e],[aria-label],[title]'
      ) ?? [];
      for (const element of fallbackCandidates) {
        if (element.closest(`.${BUTTON_CLASS}`)) continue;
        for (const action of actionNames.slice(1)) {
          if (matches[action] === void 0 && matchesAction(element, action)) {
            matches[action] = element;
          }
        }
      }
      if (matches.recommend === void 0 && candidate.activeVideo) {
        const recommendationCandidates = [
          ...candidate.activeVideo.querySelectorAll(
            'button,[role="button"],[data-e2e],[aria-label],[title]'
          )
        ].filter(isRecommendControl);
        const recommendation = recommendationCandidates.at(-1);
        if (recommendation) matches.recommend = recommendation;
      }
      if (matches.like) return matches;
    }
    return null;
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
    if (hasActiveState(element)) {
      return true;
    }
    const label = labelOf(element);
    if (LABELS[action].some((term) => term.startsWith("已") && label.includes(normalize(term)))) {
      return true;
    }
    return /(?:^|[-_\s])(active|selected|liked|collected)(?:$|[-_\s])/i.test(element.className) || element.dataset["state"] === "active";
  }
  function hasActiveState(element) {
    const isActiveState = (value) => /^video-player-is-/.test(value ?? "") && !/no-/.test(value ?? "");
    return isActiveState(element.getAttribute("data-e2e-state")) || [...element.querySelectorAll("[data-e2e-state]")].some((child) => isActiveState(child.getAttribute("data-e2e-state")));
  }
  function createIcon() {
    const namespace = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(namespace, "svg");
    icon.setAttribute("viewBox", "0 0 28 28");
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("class", `${BUTTON_CLASS}__icon`);
    icon.setAttribute("fill", "currentColor");
    for (const data of ["M4 3h8v8H4zM16 3h8v8h-8zM4 15h8v8H4zM16 15h8v8h-8z", "M7 5h2v4H7zM19 5h2v4h-2zM7 17h2v4H7zM19 17h2v4h-2z"]) {
      const path = document.createElementNS(namespace, "path");
      path.setAttribute("d", data);
      path.setAttribute("fill-rule", "evenodd");
      icon.append(path);
    }
    return icon;
  }
  function styleButton() {
    if (document.getElementById(`${BUTTON_CLASS}-style`)) return;
    const style = document.createElement("style");
    style.id = `${BUTTON_CLASS}-style`;
    style.textContent = `
    .${BUTTON_CLASS}{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:48px;min-height:52px;padding:0;border:0;border-radius:0;background:transparent;color:#fff;font:inherit;text-shadow:0 1px 4px #000b;cursor:pointer}
    .${BUTTON_CLASS}__icon{display:block;width:28px;height:28px;overflow:visible;filter:drop-shadow(0 1px 2px #0009)}
    .${BUTTON_CLASS}__count{font-size:14px;line-height:18px;white-space:nowrap}
    .${BUTTON_CLASS}--active{color:#fff;filter:brightness(1.2)}
    .${BUTTON_CLASS}--active .${BUTTON_CLASS}__icon{filter:drop-shadow(0 0 4px #fff)}
    .${BUTTON_CLASS}--partial{color:#ffd76e}
    .${BUTTON_CLASS}--partial .${BUTTON_CLASS}__icon{filter:drop-shadow(0 0 3px #ffd76e)}
    .${BUTTON_CLASS}:focus-visible{outline:2px solid #fff;outline-offset:3px;border-radius:4px}
    .${BUTTON_CLASS}-recent{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:10px;border-block-end:1px solid #8884;color:inherit;font:13px/1.4 system-ui,sans-serif}
    .${BUTTON_CLASS}-recent__title{flex-basis:100%;margin:0 2px 2px;opacity:.72;font-size:12px}
    .${BUTTON_CLASS}-recent__friend{max-width:140px;padding:6px 10px;border:0;border-radius:999px;background:#8882;color:inherit;font:inherit;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .${BUTTON_CLASS}-recent__friend:hover,.${BUTTON_CLASS}-recent__friend:focus-visible{background:#fe2c55;color:#fff}
    .${BUTTON_CLASS}-share-settings{display:flex;flex-wrap:wrap;gap:6px;padding:10px;border-block-end:1px solid #8884;font:13px/1.4 system-ui,sans-serif}
    .${BUTTON_CLASS}-share-settings__hint{flex-basis:100%;margin:0;opacity:.75;font-size:12px}
    .${BUTTON_CLASS}-share-settings__input{flex:1;min-width:160px;padding:7px 9px;border:1px solid #8888;border-radius:6px;background:#fff;color:#222;font:inherit}
    .${BUTTON_CLASS}-share-settings__save{padding:7px 12px;border:0;border-radius:6px;background:#fe2c55;color:#fff;font:inherit;cursor:pointer}
    .${BUTTON_CLASS}-share-settings__status{flex-basis:100%;margin:0;color:#ffd76e}
  `;
    (document.head ?? document.documentElement).append(style);
  }
  function shareWithRecentFriend(share) {
    share.click();
    let autoShareStarted = false;
    const observer = new MutationObserver(renderRecentContacts);
    const timer = window.setTimeout(() => observer.disconnect(), 1e4);
    function renderRecentContacts() {
      const panelRoot = document.querySelector('[data-e2e="video-share-container"]');
      if (!panelRoot) return;
      renderShareSettings(panelRoot);
      const contacts = findRecentContacts(panelRoot);
      const configuredIds = readShareIds();
      if (configuredIds.length > 0 && !autoShareStarted && panelRoot.dataset["yokoAutoShareAttempted"] !== "true") {
        const matches = contacts.filter((contact) => contact.douyinId !== null && configuredIds.includes(contact.douyinId));
        if (matches.length > 0) {
          let sendToSelectedContacts2 = function() {
            const send = sharePanel.querySelector(
              '[data-e2e="share-friend-send"],.xu0OjnsQ,[data-e2e="share-send"]'
            );
            if (!send || sharePanel.dataset["yokoShareSent"] === "true") return;
            sharePanel.dataset["yokoShareSent"] = "true";
            sendObserver.disconnect();
            window.clearTimeout(sendTimer);
            send.click();
            const status = sharePanel.querySelector(`.${BUTTON_CLASS}-share-settings__status`);
            const ids = matches.map((match) => match.douyinId).join("、");
            if (status) status.textContent = `已向抖音号 ${ids} 发送`;
          };
          var sendToSelectedContacts = sendToSelectedContacts2;
          const sharePanel = panelRoot;
          autoShareStarted = true;
          sharePanel.dataset["yokoAutoShareAttempted"] = "true";
          for (const match of matches) match.element.click();
          const sendObserver = new MutationObserver(sendToSelectedContacts2);
          const sendTimer = window.setTimeout(() => {
            sendObserver.disconnect();
            const status = sharePanel.querySelector(`.${BUTTON_CLASS}-share-settings__status`);
            if (status) status.textContent = "已选择匹配好友，请在抖音原生面板完成发送";
          }, 5e3);
          sendObserver.observe(panelRoot, { childList: true, subtree: true });
          sendToSelectedContacts2();
          return;
        }
        if (contacts.length > 0) {
          const status = panelRoot.querySelector(`.${BUTTON_CLASS}-share-settings__status`);
          if (status) status.textContent = "未找到匹配的抖音号；未自动发送，请使用原生分享选项。";
        }
      }
      if (contacts.length === 0 || panelRoot.querySelector(`[${RECENT_ATTRIBUTE}]`)) return;
      const panel = document.createElement("div");
      panel.className = `${BUTTON_CLASS}-recent`;
      panel.setAttribute(RECENT_ATTRIBUTE, "");
      const title = document.createElement("p");
      title.className = `${BUTTON_CLASS}-recent__title`;
      title.textContent = "最近分享 · 选择好友";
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
      panelRoot.prepend(panel);
      observer.disconnect();
      window.clearTimeout(timer);
    }
    observer.observe(document.documentElement, { childList: true, subtree: true });
    renderRecentContacts();
  }
  function renderShareSettings(panelRoot) {
    if (panelRoot.querySelector(`.${BUTTON_CLASS}-share-settings`)) return;
    const settings = document.createElement("form");
    settings.className = `${BUTTON_CLASS}-share-settings`;
    const hint = document.createElement("p");
    hint.className = `${BUTTON_CLASS}-share-settings__hint`;
    hint.textContent = "自动分享抖音号（多个账号用逗号分隔）";
    const input = document.createElement("input");
    input.className = `${BUTTON_CLASS}-share-settings__input`;
    input.type = "text";
    input.autocomplete = "off";
    input.placeholder = "例如：douyin_id_123";
    input.value = readShareIds().join(", ");
    input.setAttribute("aria-label", "自动分享的抖音号");
    const save = document.createElement("button");
    save.className = `${BUTTON_CLASS}-share-settings__save`;
    save.type = "submit";
    save.textContent = "保存";
    const status = document.createElement("p");
    status.className = `${BUTTON_CLASS}-share-settings__status`;
    settings.append(hint, input, save, status);
    settings.addEventListener("submit", (event) => {
      event.preventDefault();
      status.textContent = writeShareIds(input.value) ? "设置已保存；下次打开分享面板时自动匹配并发送。" : "保存失败，请检查浏览器的站点存储设置。";
    });
    panelRoot.prepend(settings);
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
    const formatted = formatCount(count);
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
      let recommendTriggered = false;
      for (const action of actionNames) {
        const element = currentActions[action];
        if (action === "recommend") {
          recommendTriggered = triggerRecommendShortcut();
        } else if (!element) {
          continue;
        } else if (action === "share") {
          shareWithRecentFriend(element);
        } else if (!isActive(element, action)) {
          element.click();
        }
      }
      if (recommendTriggered) {
        completedVideos.add(videoRoot);
        button.classList.remove(`${BUTTON_CLASS}--partial`);
        button.classList.add(ACTIVE_CLASS);
        button.title = "已执行点赞、P键推荐、收藏、分享";
        button.setAttribute("aria-label", "已执行一键四连：点赞、P键推荐、收藏、分享");
      } else {
        button.classList.remove(ACTIVE_CLASS);
        button.classList.add(`${BUTTON_CLASS}--partial`);
        button.title = "推荐未执行：请先退出输入框后重试";
        button.setAttribute("aria-label", "未完成四连：推荐快捷键未执行");
      }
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
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-hidden", "class", "data-e2e", "hidden", "style"]
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
