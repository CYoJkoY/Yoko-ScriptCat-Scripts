// ==UserScript==
// @name         Douyin Four Actions
// @namespace    https://cyojkoy.github.io/Payment/
// @version      1.4.0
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

  // scripts/douyin-four-actions/src/auto-share.ts
  var PANEL_SELECTOR = '[data-e2e="video-share-container"]';
  var PENDING_CLASS = "yoko-douyin-background-share";
  var OWNED_ATTRIBUTE = "data-yoko-background-share";
  function installBackgroundStyle() {
    if (document.getElementById(`${PENDING_CLASS}-style`)) return;
    const style = document.createElement("style");
    style.id = `${PENDING_CLASS}-style`;
    style.textContent = `html.${PENDING_CLASS} ${PANEL_SELECTOR},html.${PENDING_CLASS} ${PANEL_SELECTOR} *,[${OWNED_ATTRIBUTE}],[${OWNED_ATTRIBUTE}] *{visibility:hidden!important;pointer-events:none!important}`;
    document.head.append(style);
    const reveal = (event) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-e2e="video-player-share"]')) return;
      for (const panel of document.querySelectorAll(`[${OWNED_ATTRIBUTE}]`)) panel.removeAttribute(OWNED_ATTRIBUTE);
    };
    document.addEventListener("pointerover", reveal, true);
    document.addEventListener("click", reveal, true);
  }
  function dismissPanel(panel, share) {
    const close = [...panel.querySelectorAll('button,[role="button"],[aria-label],[title]')].find((element) => /^(关闭|取消|close)$/i.test(
      (element.getAttribute("aria-label") ?? element.getAttribute("title") ?? element.textContent ?? "").trim()
    ));
    close?.click();
    panel.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
    share.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
  }
  function autoShare(share, ids, signal, isCurrentVideo) {
    if (!ids.length) return Promise.resolve({ status: "skipped", message: "尚未设置自动分享抖音号，可通过左下角「四连设置」配置。" });
    if (signal.aborted) return Promise.resolve({ status: "cancelled", message: "已取消自动分享。" });
    if (document.querySelector(PANEL_SELECTOR)) {
      return Promise.resolve({ status: "failed", message: "请先通过原生分享按钮关闭现有分享面板，再重试四连。" });
    }
    installBackgroundStyle();
    return new Promise((resolve) => {
      let panel = null;
      let finished = false;
      let submitted = false;
      let selected = false;
      const initialStatuses = new Map([...document.querySelectorAll('[role="status"],[role="alert"]')].map((element) => [element, element.textContent]));
      const observer = new MutationObserver(processPanel);
      let timer = window.setTimeout(() => finish({
        status: "failed",
        message: "自动分享超时：未能匹配全部抖音号或找到可用发送按钮，请检查四连设置。"
      }), 8e3);
      function finish(result) {
        if (finished) return;
        finished = true;
        observer.disconnect();
        window.clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        window.removeEventListener("popstate", cancel);
        window.removeEventListener("hashchange", cancel);
        document.removeEventListener("keydown", onNavigation, true);
        document.removeEventListener("wheel", cancel, true);
        document.removeEventListener("pointerdown", cancel, true);
        document.removeEventListener("touchstart", cancel, true);
        panel ?? (panel = document.querySelector(PANEL_SELECTOR));
        try {
          if (panel?.isConnected) {
            panel.setAttribute(OWNED_ATTRIBUTE, "");
            dismissPanel(panel, share);
          }
        } finally {
          document.documentElement.classList.remove(PENDING_CLASS);
          resolve(result);
        }
      }
      function cancel() {
        finish(submitted ? { status: "submitted", message: "已提交发送，无法撤回；请在抖音消息中核对结果。" } : { status: "cancelled", message: "已取消自动分享。" });
      }
      function onNavigation(event) {
        if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Escape"].includes(event.key)) cancel();
      }
      function processPanel() {
        try {
          advance();
        } catch {
          finish(submitted ? { status: "submitted", message: "已提交发送，请在抖音消息中核对结果。" } : { status: "failed", message: "无法操作原生分享面板，请稍后重试。" });
        }
      }
      function advance() {
        if (finished) return;
        if (!isCurrentVideo()) {
          cancel();
          return;
        }
        if (submitted) {
          const feedback = [...document.querySelectorAll('[role="status"],[role="alert"]')].filter((element) => initialStatuses.get(element) !== element.textContent).map((element) => element.textContent ?? "");
          if (feedback.some((text) => /发送失败|分享失败/.test(text))) {
            finish({ status: "failed", message: "抖音提示发送失败，请稍后重试。" });
          } else if (feedback.some((text) => /发送成功|分享成功|已发送/.test(text))) {
            finish({ status: "sent", message: `抖音已确认分享成功：${ids.join("、")}。` });
          }
          return;
        }
        const currentPanel = document.querySelector(PANEL_SELECTOR);
        if (panel && currentPanel !== panel) {
          cancel();
          return;
        }
        if (!currentPanel) return;
        panel = currentPanel;
        panel.setAttribute(OWNED_ATTRIBUTE, "");
        if (!selected) {
          const contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
          const matches = ids.map((id) => contacts.find((contact) => contact.douyinId === id));
          if (matches.some((contact) => !contact)) return;
          selected = true;
          for (const id of ids) {
            if (finished || signal.aborted || !isCurrentVideo()) {
              cancel();
              return;
            }
            const match = findRecentContacts(panel, Number.MAX_SAFE_INTEGER).find((contact) => contact.douyinId === id);
            if (!match) {
              finish({ status: "failed", message: "好友列表发生变化，已停止自动分享，请重试。" });
              return;
            }
            if (match.element.getAttribute("aria-selected") !== "true" && match.element.getAttribute("aria-pressed") !== "true") {
              match.element.click();
            }
          }
        }
        const send = panel.querySelector('[data-e2e="share-friend-send"],.xu0OjnsQ,[data-e2e="share-send"]');
        if (!send || send.matches(":disabled,[aria-disabled='true']")) return;
        for (const element of document.querySelectorAll('[role="status"],[role="alert"]')) {
          initialStatuses.set(element, element.textContent);
        }
        submitted = true;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => finish({ status: "submitted", message: "已提交自动分享，请在抖音消息中核对发送结果。" }), 3e3);
        send.click();
        processPanel();
      }
      signal.addEventListener("abort", cancel, { once: true });
      window.addEventListener("popstate", cancel);
      window.addEventListener("hashchange", cancel);
      document.addEventListener("keydown", onNavigation, true);
      document.addEventListener("wheel", cancel, { capture: true, passive: true });
      document.addEventListener("pointerdown", cancel, true);
      document.addEventListener("touchstart", cancel, { capture: true, passive: true });
      document.documentElement.classList.add(PENDING_CLASS);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "aria-disabled", "hidden"] });
      try {
        share.click();
        processPanel();
      } catch {
        finish({ status: "failed", message: "无法操作原生分享面板，请稍后重试。" });
      }
    });
  }

  // scripts/douyin-four-actions/src/share-settings.ts
  var SETTINGS_KEY = "yoko-douyin-four-actions-share-ids";
  var HOST_ID = "yoko-douyin-four-actions-settings";
  function parseIds(value) {
    return [...new Set(value.split(/[\s,，;；]+/).map((id) => id.replace(/^@/, "").trim().toLowerCase()).filter(Boolean))];
  }
  function readShareIds() {
    try {
      return parseIds(window.localStorage.getItem(SETTINGS_KEY) ?? "").filter((id) => /^[\w.-]{2,30}$/.test(id));
    } catch {
      return [];
    }
  }
  function ensureShareSettings() {
    const existing = document.getElementById(HOST_ID)?.shadowRoot;
    if (existing) return existing;
    const host = document.createElement("div");
    host.id = HOST_ID;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
    <style>
      :host{all:initial;color-scheme:dark;font:14px/1.5 system-ui,sans-serif;color:#f5f5f7}
      *,*::before,*::after{box-sizing:border-box}
      [hidden]{display:none!important}
      button,input{font:inherit}
      button{cursor:pointer;border:1px solid #50515c;border-radius:8px;padding:8px 12px;background:#30313b;color:#fff}
      button:focus-visible,input:focus-visible{outline:2px solid #25f4ee;outline-offset:3px}
      .launcher{position:fixed;left:16px;bottom:20px;z-index:2147483646;display:flex;align-items:center;gap:6px;background:#24252f;box-shadow:0 3px 16px #0006}
      svg{width:18px;height:18px;fill:currentColor}
      .overlay{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:#0009}
      form{width:420px;max-width:100%;max-height:calc(100vh - 40px);overflow:auto;margin:0;padding:24px;border:1px solid #50515c;border-radius:14px;background:#20212a;color:#f5f5f7;box-shadow:0 16px 64px #0008}
      h2{margin:0 0 18px;font-size:20px}
      label{display:block;font-weight:600;margin-bottom:8px}
      input{display:block;width:100%;padding:10px;border:1px solid #737481;border-radius:8px;background:#111219;color:#fff}
      p{margin:10px 0;color:#c9cad2}
      .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
      .primary{background:#fe2c55;border-color:#fe2c55;font-weight:600}
      .feedback{color:#ffd76e;min-height:21px}
      .notice{position:fixed;left:16px;bottom:72px;z-index:2147483646;width:340px;max-width:calc(100vw - 32px);padding:12px 14px;border:1px solid #50515c;border-radius:10px;background:#24252f;color:#fff;box-shadow:0 3px 16px #0006}
      .notice p{margin:0 0 8px;color:inherit}
      .notice button{padding:4px 9px;margin-right:6px}
    </style>
    <button class="launcher" type="button" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4l1 3 3 1 3 3-2 3 2 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 2-3-2-3 3-3 3-1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8" fill-rule="evenodd"/></svg>
      四连设置
    </button>
    <div class="notice" hidden>
      <p role="status" aria-live="polite"></p>
      <button class="cancel-share" type="button" hidden>取消分享</button>
      <button class="open-settings" type="button">设置</button>
      <button class="dismiss" type="button" aria-label="关闭提示">关闭</button>
    </div>
    <div class="overlay" hidden>
      <form role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title">四连设置</h2>
        <label for="share-ids">自动分享给这些抖音号</label>
        <input id="share-ids" type="text" autocomplete="off" spellcheck="false" placeholder="例如：douyin_id_123" aria-describedby="share-help">
        <p id="share-help">多个抖音号用逗号分隔。留空关闭自动分享；四连时不会弹出分享面板。</p>
        <p>仅向原生分享面板中能确认抖音号的好友发送。</p>
        <p class="feedback" role="status" aria-live="polite"></p>
        <div class="actions"><button class="cancel-settings" type="button">取消</button><button class="primary" type="submit">保存</button></div>
      </form>
    </div>
  `;
    const launcher = root.querySelector(".launcher");
    const overlay = root.querySelector(".overlay");
    const form = root.querySelector("form");
    const input = root.querySelector("input");
    const feedback = root.querySelector(".feedback");
    let previousFocus = null;
    const close = () => {
      overlay.hidden = true;
      if (previousFocus?.isConnected) previousFocus.focus();
      else launcher.focus();
    };
    const open = () => {
      if (!overlay.hidden) return;
      previousFocus = root.activeElement ?? document.activeElement;
      input.value = readShareIds().join(", ");
      feedback.textContent = "";
      overlay.hidden = false;
      input.focus();
    };
    launcher.addEventListener("click", open);
    root.querySelector(".open-settings").addEventListener("click", open);
    root.querySelector(".cancel-settings").addEventListener("click", close);
    root.querySelector(".dismiss").addEventListener("click", () => {
      root.querySelector(".notice").hidden = true;
    });
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    overlay.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "Tab") {
        const controls = [...form.querySelectorAll("input,button")];
        const destination = event.shiftKey ? controls.at(-1) : controls[0];
        const boundary = event.shiftKey ? controls[0] : controls.at(-1);
        if (root.activeElement === boundary) {
          event.preventDefault();
          destination.focus();
        }
      }
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const ids = parseIds(input.value);
      if (ids.some((id) => !/^[\w.-]{2,30}$/.test(id))) {
        feedback.textContent = "抖音号需为 2–30 位字母、数字、下划线、点或短横线，请检查后保存。";
        return;
      }
      try {
        window.localStorage.setItem(SETTINGS_KEY, ids.join(","));
        close();
        showShareNotice(ids.length ? "自动分享设置已保存，下次四连时生效。" : "自动分享已关闭，四连时不会弹出分享面板。");
      } catch {
        feedback.textContent = "保存失败，请检查浏览器的站点存储设置。";
      }
    });
    document.body.append(host);
    return root;
  }
  function showShareNotice(message, cancel) {
    const root = ensureShareSettings();
    root.querySelector(".notice").hidden = false;
    const status = root.querySelector(".notice [role='status']");
    if (status.textContent !== message) status.textContent = message;
    const cancelButton = root.querySelector(".cancel-share");
    cancelButton.hidden = cancel === void 0;
    cancelButton.onclick = cancel ?? null;
  }

  // scripts/douyin-four-actions/src/index.ts
  var BUTTON_CLASS = "yoko-douyin-four-actions";
  var ACTIVE_CLASS = `${BUTTON_CLASS}--active`;
  var LABELS = {
    like: ["点赞", "已点赞", "like", "liked"],
    recommend: ["推荐", "已推荐", "recommend"],
    favorite: ["收藏", "已收藏", "favorite", "favourite", "collect", "collected"],
    share: ["分享", "share"]
  };
  var actionNames = Object.keys(LABELS);
  var completedVideos = /* @__PURE__ */ new WeakSet();
  var sharing = null;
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
    .${BUTTON_CLASS}__count{font-size:14px;font-weight:700;line-height:18px;white-space:nowrap}
    .${BUTTON_CLASS}--active{color:#fff;filter:brightness(1.2)}
    .${BUTTON_CLASS}--active .${BUTTON_CLASS}__icon{filter:drop-shadow(0 0 4px #fff)}
    .${BUTTON_CLASS}--partial{color:#ffd76e}
    .${BUTTON_CLASS}--partial .${BUTTON_CLASS}__icon{filter:drop-shadow(0 0 3px #ffd76e)}
    .${BUTTON_CLASS}:focus-visible{outline:2px solid #fff;outline-offset:3px;border-radius:4px}
  `;
    (document.head ?? document.documentElement).append(style);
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
    ensureShareSettings();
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
    button.addEventListener("click", async () => {
      if (sharing) return;
      const currentActions = findActions(document) ?? actions;
      let recommendTriggered = false;
      for (const action of actionNames) {
        const element = currentActions[action];
        if (action === "recommend") {
          recommendTriggered = element && isActive(element, action) ? true : triggerRecommendShortcut();
        } else if (!element) {
          continue;
        } else if (action === "share") {
          continue;
        } else if (!isActive(element, action)) {
          element.click();
        }
      }
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      const controller = new AbortController();
      sharing = controller;
      showShareNotice("正在后台匹配自动分享好友…", () => controller.abort());
      let result;
      try {
        result = currentActions.share ? await autoShare(
          currentActions.share,
          readShareIds(),
          controller.signal,
          () => currentActions.like.isConnected && findActions(document)?.like === currentActions.like
        ) : { status: "failed", message: "未找到当前视频的分享按钮，请稍后重试。" };
      } catch {
        result = { status: "failed", message: "自动分享失败，请稍后重试。" };
      } finally {
        sharing = null;
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
      showShareNotice(result.message);
      if (recommendTriggered && result.status === "sent") {
        completedVideos.add(videoRoot);
        button.classList.remove(`${BUTTON_CLASS}--partial`);
        button.classList.add(ACTIVE_CLASS);
        button.title = "已执行点赞、P键推荐、收藏；抖音已确认分享成功";
        button.setAttribute("aria-label", button.title);
      } else {
        button.classList.remove(ACTIVE_CLASS);
        button.classList.add(`${BUTTON_CLASS}--partial`);
        button.title = recommendTriggered ? result.message : "推荐未执行：请先退出输入框后重试";
        button.setAttribute("aria-label", button.title);
      }
    });
    actionBar.insertBefore(button, likeWrapper);
    updateCount(button, actions);
  }
  function scan() {
    ensureShareSettings();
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
