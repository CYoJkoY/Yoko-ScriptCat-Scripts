// ==UserScript==
// @name         Douyin Four Actions
// @namespace    https://cyojkoy.github.io/Payment/
// @version      1.7.10
// @description  在抖音视频操作栏添加一键四连按钮，使用官方 P 快捷键推荐；可按抖音号设置自动分享，并显示点赞、收藏、分享计数中的最小值。
// @author       Yoko
// @updateURL    https://cdn.jsdelivr.net/gh/CYoJkoY/Yoko-ScriptCat-Scripts@release/douyin-four-actions.user.js
// @downloadURL  https://ghfast.top/https://raw.githubusercontent.com/CYoJkoY/Yoko-ScriptCat-Scripts/release/douyin-four-actions.user.js
// @match        https://www.douyin.com/*
// @run-at       document-idle
// @grant        none
// @icon         data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2064%2064%22%20role=%22img%22%20aria-label=%22Douyin%20Four%20Actions,%20adapted%20from%20the%20Douyin%20logo%20mark%22%3E%20%3C!--%20Adapted%20from%20the%20official%20Douyin%20mark%20(https://www.douyin.com/favicon.ico):%20the%20chromatic-offset%20note%20is%20kept,%20and%20a%20four-actions%20badge%20is%20added.%20--%3E%20%3Crect%20width=%2264%22%20height=%2264%22%20rx=%2215%22%20fill=%22%230b0b10%22/%3E%20%3Cg%20transform=%22translate(-1.7%20-1.7)%22%20fill=%22%2325f4ee%22%20stroke=%22%2325f4ee%22%3E%20%3Ccircle%20cx=%2222%22%20cy=%2242%22%20r=%229%22/%3E%20%3Crect%20x=%2229%22%20y=%2210%22%20width=%227.5%22%20height=%2232%22/%3E%20%3Cpath%20d=%22M36.5%2011c.6%207.6%205.2%2012.2%2012.5%2012.6%22%20fill=%22none%22%20stroke-width=%227%22%20stroke-linecap=%22round%22/%3E%20%3C/g%3E%20%3Cg%20transform=%22translate(1.7%201.7)%22%20fill=%22%23fe2c55%22%20stroke=%22%23fe2c55%22%3E%20%3Ccircle%20cx=%2222%22%20cy=%2242%22%20r=%229%22/%3E%20%3Crect%20x=%2229%22%20y=%2210%22%20width=%227.5%22%20height=%2232%22/%3E%20%3Cpath%20d=%22M36.5%2011c.6%207.6%205.2%2012.2%2012.5%2012.6%22%20fill=%22none%22%20stroke-width=%227%22%20stroke-linecap=%22round%22/%3E%20%3C/g%3E%20%3Cg%20fill=%22%23fff%22%20stroke=%22%23fff%22%3E%20%3Ccircle%20cx=%2222%22%20cy=%2242%22%20r=%229%22/%3E%20%3Crect%20x=%2229%22%20y=%2210%22%20width=%227.5%22%20height=%2232%22/%3E%20%3Cpath%20d=%22M36.5%2011c.6%207.6%205.2%2012.2%2012.5%2012.6%22%20fill=%22none%22%20stroke-width=%227%22%20stroke-linecap=%22round%22/%3E%20%3C/g%3E%20%3Crect%20x=%2231%22%20y=%2231%22%20width=%2232%22%20height=%2232%22%20rx=%2210%22%20fill=%22%23fe2c55%22%20stroke=%22%230b0b10%22%20stroke-width=%222.5%22/%3E%20%3Ctext%20x=%2247%22%20y=%2255%22%20text-anchor=%22middle%22%20fill=%22%23fff%22%20font-family=%22Arial,%20Helvetica,%20sans-serif%22%20font-size=%2224%22%20font-weight=%22700%22%3E4%3C/text%3E%20%3C/svg%3E
// @license      MIT
// ==/UserScript==

"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // scripts/douyin-four-actions/src/count.ts
  var COUNT_PATTERN = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:万|亿|千|k|m)?$/i;
  function parseCount(text) {
    const trimmed = text.trim();
    if (!COUNT_PATTERN.test(trimmed)) return null;
    const normalized = trimmed.toLowerCase().replace(/[\s,]/g, "");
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

  // scripts/douyin-four-actions/src/share-search.ts
  function findShareSearch(panel) {
    return [...panel.querySelectorAll("input")].find(
      (input) => !input.disabled && !input.readOnly && input.type !== "hidden" && !input.closest('[hidden],[aria-hidden="true"]') && getComputedStyle(input).display !== "none" && (input.type === "search" || input.getAttribute("role") === "searchbox" || /搜索|search/i.test(`${input.placeholder} ${input.getAttribute("aria-label") ?? ""}`))
    );
  }
  function validAccount(value) {
    return typeof value === "string" && /^[\w.-]{2,30}$/.test(value);
  }
  async function lookupShareAccount(douyinId, signal) {
    if (signal.aborted) return { status: "unavailable" };
    const url = new URL("/aweme/v1/web/discover/search/", location.origin);
    url.search = new URLSearchParams({
      device_platform: "webapp",
      aid: "6383",
      channel: "channel_pc_web",
      search_channel: "aweme_user_web",
      keyword: douyinId,
      search_source: "normal_search",
      query_correct_type: "1",
      is_filter_search: "0",
      offset: "0",
      count: "20"
    }).toString();
    const request = new AbortController();
    let interrupt;
    const interrupted = new Promise((resolve) => {
      interrupt = () => resolve(null);
    });
    const abort = () => {
      request.abort();
      interrupt();
    };
    const timeout = window.setTimeout(abort, 5e3);
    signal.addEventListener("abort", abort, { once: true });
    try {
      const response = await Promise.race([fetch(url, { credentials: "same-origin", signal: request.signal }), interrupted]);
      if (!response?.ok) return { status: "unavailable" };
      const data = await Promise.race([response.json(), interrupted]);
      if (!data) return { status: "unavailable" };
      if (data.status_msg === "blocked") return { status: "blocked" };
      if (data.status_code !== void 0 && data.status_code !== 0) return { status: "unavailable" };
      const matches = (data.user_list ?? []).flatMap((item) => {
        const user = item.user_info;
        if (!user) return [];
        const account2 = user["unique_id"] || user["short_id"];
        const secUid = user["sec_uid"];
        const nickname = user["nickname"];
        const userId = user["uid"] ?? user["user_id"];
        const stableUserId = typeof userId === "string" && userId.trim() ? userId.trim() : typeof userId === "number" && Number.isSafeInteger(userId) && userId >= 0 ? String(userId) : null;
        if (!validAccount(account2) || typeof secUid !== "string" || !secUid || typeof nickname !== "string" || !nickname.trim()) return [];
        return account2.toLowerCase() === douyinId.toLowerCase() ? [{ douyinId: account2.toLowerCase(), secUid, userId: stableUserId, nickname: nickname.trim() }] : [];
      });
      const identities = new Set(matches.map((match) => match.secUid));
      const userIds = new Set(matches.flatMap((match) => match.userId ? [match.userId] : []));
      if (identities.size > 1 || userIds.size > 1) return { status: "ambiguous" };
      const account = matches.find((match) => match.userId) ?? matches[0];
      if (!account) return { status: "empty" };
      return { account, status: "resolved" };
    } catch {
      return { status: "unavailable" };
    } finally {
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
    }
  }
  var ShareContactSearch = class {
    constructor() {
      __publicField(this, "input", null);
      __publicField(this, "query", "");
      __publicField(this, "readyAt", 0);
      __publicField(this, "previousNodes", []);
      __publicField(this, "previousContent", "");
    }
    content(panel) {
      return [panel.textContent, ...[...panel.querySelectorAll("img,a,[data-douyin-id]")].map(
        (element) => `${element.getAttribute("src")}:${element.getAttribute("href")}:${element.getAttribute("data-douyin-id")}`
      )].join("|");
    }
    prepare(panel, query) {
      const input = findShareSearch(panel);
      if (!input) return "unavailable";
      if (input !== this.input || query !== this.query || input.value !== query) {
        this.input = input;
        this.query = query;
        this.readyAt = Date.now() + 350;
        this.previousNodes = [...panel.querySelectorAll("img,[role='option'],[data-douyin-id]")];
        this.previousContent = this.content(panel);
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (!setter) return "unavailable";
        setter.call(input, query);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return "changed";
      }
      return Date.now() < this.readyAt ? "waiting" : "ready";
    }
    hasFreshResults(panel) {
      const nodes = [...panel.querySelectorAll("img,[role='option'],[data-douyin-id]")];
      return this.previousContent !== this.content(panel) || nodes.length !== this.previousNodes.length || nodes.some((node, index) => node !== this.previousNodes[index]);
    }
  };

  // scripts/douyin-four-actions/src/share-panel.ts
  var PANEL_SELECTOR = '[data-e2e="video-share-container"]';
  function available(element) {
    return !element.closest('[hidden],[aria-hidden="true"]') && getComputedStyle(element).display !== "none";
  }
  function findSharePanel() {
    for (const title of document.querySelectorAll("div,span,p,h2,h3")) {
      if (title.children.length || title.textContent?.trim() !== "分享给朋友" || !available(title)) continue;
      let ancestor = title.parentElement;
      let fallback = null;
      for (let depth = 0; ancestor && ancestor !== document.body && depth < 10; depth++, ancestor = ancestor.parentElement) {
        if (!available(ancestor)) break;
        const bounds = ancestor.getBoundingClientRect();
        if (bounds.width > 600) break;
        if (bounds.width > 250 && bounds.height > 100) {
          fallback ?? (fallback = ancestor);
          if (findShareSearch(ancestor)) return ancestor;
        }
      }
      if (fallback) return fallback;
    }
    return [...document.querySelectorAll(PANEL_SELECTOR)].find(
      (element) => available(element) && (element.children.length > 0 || Boolean(element.textContent?.trim()))
    ) ?? null;
  }
  function openSharePanel(share) {
    const target = share.querySelector('[data-e2e="video-share-icon-container"]') ?? share;
    const bounds = target.getBoundingClientRect();
    const init = { bubbles: true, relatedTarget: document.body, clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 };
    if (typeof PointerEvent !== "undefined") target.dispatchEvent(new PointerEvent("pointerover", { ...init, pointerType: "mouse" }));
    target.dispatchEvent(new MouseEvent("mouseover", init));
    target.dispatchEvent(new MouseEvent("mouseenter", { ...init, bubbles: false }));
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
    const explicitId = text.match(/抖音号\s*[:：]\s*([\w.-]{2,30})/i)?.[1];
    return explicitId?.toLowerCase() ?? null;
  }
  function contactNickname(element) {
    const own = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent?.trim() ?? "").find(Boolean);
    const nested = [...element.querySelectorAll("span,div,p")].filter((node) => !node.children.length && !node.closest("button,[role='button']")).map((node) => node.textContent?.trim() ?? "").find((value) => value && !SKIP_LABEL.test(value) && !/^\d[\d,.]*\s*(?:万|亿|千|k|m)?$/i.test(value));
    return own ?? nested ?? element.querySelector("img")?.getAttribute("alt")?.trim() ?? "";
  }
  function contactUserId(element) {
    const owner = element.matches("[data-userid]") ? element : element.querySelector("[data-userid]");
    return owner?.getAttribute("data-userid")?.trim() || null;
  }
  function identityFromProps(value, depth = 0) {
    if (!value || typeof value !== "object" || depth > 3) return null;
    const record = value;
    const uniqueId = record["unique_id"] ?? record["uniqueId"];
    const shortId = record["short_id"] ?? record["shortId"];
    const secUid = record["sec_uid"] ?? record["secUid"];
    const account = typeof uniqueId === "string" && uniqueId ? uniqueId : shortId;
    if (typeof secUid === "string" && secUid) {
      return { secUid, douyinId: typeof account === "string" && /^[\w.-]{2,30}$/.test(account) ? account.toLowerCase() : null };
    }
    const nestedUsers = Object.values(record).filter((entry) => entry && typeof entry === "object" && ("sec_uid" in entry || "secUid" in entry));
    if (nestedUsers.length === 1) return identityFromProps(nestedUsers[0], depth + 1);
    if (nestedUsers.length > 1) return null;
    for (const key of ["user", "userInfo", "user_info", "contact", "friend", "data", "item", "info", "profile"]) {
      const identity = identityFromProps(record[key], depth + 1);
      if (identity) return identity;
    }
    return null;
  }
  function contactIdentity(row) {
    let secUid = null;
    const profile = row.matches('a[href*="/user/"]') ? row : row.querySelector('a[href*="/user/"]');
    if (profile) {
      const url = new URL(profile.getAttribute("href"), location.href);
      if (url.origin === location.origin) secUid = url.pathname.match(/^\/user\/([^/]+)\/?$/)?.[1] ?? null;
    }
    for (const element of [row, ...row.querySelectorAll("*")]) {
      const properties = element;
      const propsKey = Object.getOwnPropertyNames(element).find((key) => key.startsWith("__reactProps$"));
      const direct = propsKey ? identityFromProps(properties[propsKey]) : null;
      if (direct) return checkedIdentity(row, direct, secUid);
      const fiberKey = Object.getOwnPropertyNames(element).find((key) => key.startsWith("__reactFiber$"));
      let fiber = fiberKey ? properties[fiberKey] : null;
      for (let depth = 0; fiber && depth < 12; depth++, fiber = fiber["return"]) {
        if (fiber["stateNode"] instanceof Element && !row.contains(fiber["stateNode"])) break;
        const identity = identityFromProps(fiber["memoizedProps"]);
        if (identity) return checkedIdentity(row, identity, secUid);
      }
    }
    return { douyinId: contactDouyinId(row), secUid };
  }
  function checkedIdentity(row, identity, profileSecUid) {
    const explicit = contactDouyinId(row);
    if (explicit && identity.douyinId && explicit !== identity.douyinId || profileSecUid && identity.secUid && profileSecUid !== identity.secUid) {
      return { douyinId: null, identityConflict: true, secUid: null };
    }
    return { douyinId: explicit ?? identity.douyinId, secUid: identity.secUid };
  }
  function hasSharedLabel(element) {
    return /^(已分享|已发送|捎句话)$/.test(element?.textContent?.trim() ?? "");
  }
  function rowSend(row) {
    return [...row.querySelectorAll('button,[role="button"],div,span')].find(
      (element) => /^(分享|发送|已分享|已发送|捎句话)$/.test(element.textContent?.trim() ?? "") && (element.matches('button,[role="button"]') || !element.children.length)
    ) ?? null;
  }
  function readContact(element) {
    if (element.closest("[data-yoko-recent-friends]")) return;
    if (!element.querySelector("img,[class*='avatar'],[class*='Avatar']") || element.querySelectorAll("img").length > 1) return;
    const label = contactLabel(element);
    const identity = contactIdentity(element);
    const userId = contactUserId(element);
    const key = identity.secUid ?? identity.douyinId ?? userId ?? label;
    if (!key || SKIP_LABEL.test(label)) return;
    return { key, ...identity, element, nickname: contactNickname(element), sendButton: rowSend(element), userId };
  }
  function findRecentContacts(root, limit = 6) {
    const contacts = [];
    const sharePanel = root instanceof Document ? findSharePanel() : root;
    if (!sharePanel) return contacts;
    const candidates = /* @__PURE__ */ new Set();
    for (const avatar of sharePanel.querySelectorAll("img,[class*='avatar'],[class*='Avatar']")) {
      for (let row = avatar.parentElement, depth = 0; row && row !== sharePanel && depth < 6; row = row.parentElement, depth++) {
        if (row.querySelectorAll("img").length > 1) break;
        if (rowSend(row)) {
          candidates.add(row);
          break;
        }
      }
    }
    for (const control of sharePanel.querySelectorAll(CONTACT_SELECTOR)) {
      if (![...candidates].some((row) => row.contains(control))) candidates.add(control);
    }
    for (const element of candidates) {
      const contact = readContact(element);
      if (contact) contacts.push(contact);
      if (contacts.length === limit) break;
    }
    return contacts;
  }

  // scripts/douyin-four-actions/src/share-list.ts
  var ShareListCursor = class {
    constructor() {
      __publicField(this, "viewport", null);
      __publicField(this, "stage", -2);
      __publicField(this, "started", false);
      __publicField(this, "readyAt", 0);
    }
    advance(panel, stage) {
      const viewport = [panel, ...panel.querySelectorAll("*")].find((element) => {
        if (element.clientHeight <= 0 || element.scrollHeight <= element.clientHeight) return false;
        if (!element.querySelector("img,[class*='avatar'],[class*='Avatar']")) return false;
        const style = getComputedStyle(element);
        return /^(auto|scroll|overlay)$/.test(style.overflowY || style.overflow);
      });
      if (!viewport) return false;
      if (viewport !== this.viewport || stage !== this.stage) {
        this.viewport = viewport;
        this.stage = stage;
        this.started = false;
        this.readyAt = 0;
      }
      if (Date.now() < this.readyAt) return false;
      const top = !this.started && viewport.scrollTop > 0 ? 0 : Math.min(viewport.scrollTop + Math.max(1, Math.floor(viewport.clientHeight * 0.8)), viewport.scrollHeight - viewport.clientHeight);
      this.started = true;
      if (top === viewport.scrollTop) return false;
      this.readyAt = Date.now() + 250;
      viewport.scrollTop = top;
      viewport.dispatchEvent(new Event("scroll"));
      return true;
    }
  };

  // scripts/douyin-four-actions/version.ts
  var SCRIPT_VERSION = "1.7.10";

  // scripts/douyin-four-actions/src/share-settings.ts
  var SETTINGS_KEY = "yoko-douyin-four-actions-share-ids";
  var HOST_ID = "yoko-douyin-four-actions-settings";
  var NATIVE_NOTICE_STYLE_ID = "yoko-douyin-native-notice-style";
  var NATIVE_NOTICE_SELECTOR = '[role="status"],[role="alert"],[class*="toast" i],[data-e2e*="toast" i]';
  var noticeTimer = 0;
  var noticeCheckTimer = 0;
  var nativeNoticeObserver;
  var fallbackNoticeTimer = 0;
  var fallbackNotice;
  var nativeNoticePattern = /^(?:收藏成功|已收藏|取消收藏成功|分享成功|已分享|分享失败|发送成功|发送失败)(?:[！!。]|$)/;
  function hideNativeNotice(element, allowLeafFallback = false) {
    const text = element.textContent?.trim() ?? "";
    if (!text || text.length > 80 || !nativeNoticePattern.test(text)) return;
    let target = null;
    let ancestor = element;
    for (let depth = 0; ancestor && ancestor !== document.body && depth < 7; depth++, ancestor = ancestor.parentElement) {
      const semanticToast = ancestor.matches(NATIVE_NOTICE_SELECTOR);
      const bounds = ancestor.getBoundingClientRect();
      const positionedToast = ["fixed", "absolute"].includes(getComputedStyle(ancestor).position) && bounds.width >= 80 && bounds.width <= 600 && bounds.height >= 20 && bounds.height <= 160;
      if (semanticToast || positionedToast) target = ancestor;
    }
    if (!target && allowLeafFallback && element.children.length === 0 && element !== document.body) target = element;
    if (!target) return;
    if (target.hasAttribute("data-yoko-native-notice")) return;
    target.setAttribute("data-yoko-native-notice", "");
  }
  function installNativeNoticeStyle() {
    if (document.getElementById(NATIVE_NOTICE_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = NATIVE_NOTICE_STYLE_ID;
    style.textContent = "[data-yoko-native-notice]{visibility:hidden!important;opacity:0!important;pointer-events:none!important}";
    (document.head ?? document.documentElement).append(style);
  }
  function observeNativeNotices() {
    if (nativeNoticeObserver || !document.body) return;
    installNativeNoticeStyle();
    nativeNoticeObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData" && record.target.parentElement) hideNativeNotice(record.target.parentElement);
        if (record.type === "childList" && record.target instanceof HTMLElement) hideNativeNotice(record.target);
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          hideNativeNotice(node, true);
          for (const child of node.querySelectorAll(NATIVE_NOTICE_SELECTOR)) {
            hideNativeNotice(child);
          }
        }
      }
    });
    nativeNoticeObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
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
    const existing = document.getElementById(HOST_ID);
    if (existing) return existing.shadowRoot ?? existing;
    const host = document.createElement("div");
    host.id = HOST_ID;
    let root;
    try {
      root = host.attachShadow({ mode: "open" });
    } catch {
      root = host;
    }
    const focusRoot = root instanceof HTMLElement ? document : root;
    root.innerHTML = `
    <style>
      ${root === host ? `@scope (#${HOST_ID}) { :scope` : ":host"}{all:initial;color-scheme:dark;font:14px/1.5 system-ui,sans-serif;color:#f5f5f7}
      *,*::before,*::after{box-sizing:border-box}
      [hidden]{display:none!important}
      [data-yoko-native-notice]{visibility:hidden!important;pointer-events:none!important}
      button,input{font:inherit}
      button{cursor:pointer;border:1px solid #50515c;border-radius:8px;padding:8px 12px;background:#30313b;color:#fff}
      button:focus-visible,input:focus-visible{outline:2px solid #25f4ee;outline-offset:3px}
      .drawer{position:fixed;left:0;bottom:20px;width:18px;height:64px;z-index:2147483646}
      .launcher{position:absolute;left:10px;top:10px;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:#24252f;box-shadow:0 3px 16px #0006;transform:translateX(-50px);opacity:.16;transition:transform 280ms cubic-bezier(.2,.8,.2,1),opacity 220ms ease}
      .drawer:hover .launcher,.launcher:focus-visible{transform:translateX(0);opacity:1}
      .launcher svg{width:22px;height:22px}
      @media(hover:none){.launcher{transform:translateX(-30px);opacity:.5}.launcher:focus{transform:translateX(0);opacity:1}}
      @media(prefers-reduced-motion:reduce){.launcher{transition:none}}
      svg{width:18px;height:18px;fill:currentColor}
      .overlay{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:#0009}
      form{width:420px;max-width:100%;max-height:calc(100vh - 40px);overflow:auto;margin:0;padding:24px;border:1px solid #50515c;border-radius:14px;background:#20212a;color:#f5f5f7;box-shadow:0 16px 64px #0008}
      h2{margin:0 0 18px;font-size:20px}
      label{display:block;font-weight:600;margin-bottom:8px}
      input{display:block;width:100%;padding:10px;border:1px solid #737481;border-radius:8px;background:#111219;color:#fff}
      .recipient{display:flex;align-items:center;gap:8px;margin-bottom:8px}
      .recipient input{min-width:0;flex:1}
      .remove-id{padding:6px 10px;flex:none}
      p{margin:10px 0;color:#c9cad2}
      .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
      .primary{background:#fe2c55;border-color:#fe2c55;font-weight:600}
      .feedback{color:#ffd76e;min-height:21px}
      .notice{position:fixed;top:16px;right:16px;z-index:2147483647;width:340px;max-width:calc(100vw - 32px);padding:12px 14px;border:1px solid #50515c;border-radius:10px;background:#24252f;color:#fff;box-shadow:0 3px 16px #0006;transform:translateX(calc(100% + 24px));opacity:0;visibility:hidden;pointer-events:none;transition:transform 240ms cubic-bezier(.2,.8,.2,1),opacity 180ms ease,visibility 0s linear 240ms}
      .notice.visible{transform:translateX(0);opacity:1;visibility:visible;pointer-events:auto;transition-delay:0s}
      .notice[popover]{margin:0;bottom:auto;left:auto;transition-property:transform,opacity,visibility,display,overlay;transition-duration:240ms,180ms,0s,240ms,240ms;transition-delay:0s,0s,240ms,0s,0s;transition-behavior:allow-discrete}
      .notice[popover].visible{transition-delay:0s}
      @starting-style{.notice[popover].visible{transform:translateX(calc(100% + 24px));opacity:0}}
      @media(prefers-reduced-motion:reduce){.notice{transition:none}}
      .notice p{margin:0 0 8px;color:inherit}
      .notice button{padding:4px 9px;margin-right:6px}
      ${root === host ? "}" : ""}
    </style>
    <div class="drawer"><button class="launcher" type="button" aria-label="四连设置" aria-haspopup="dialog" aria-expanded="false" aria-controls="settings-dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4l1 3 3 1 3 3-2 3 2 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 2-3-2-3 3-3 3-1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8" fill-rule="evenodd"/></svg>
    </button></div>
    <div class="notice" aria-hidden="true">
      <p role="status" aria-live="polite"></p>
      <button class="cancel-share" type="button" hidden>取消分享</button>
      <button class="open-settings" type="button">设置</button>
      <button class="dismiss" type="button" aria-label="关闭提示">关闭</button>
    </div>
    <div class="overlay" hidden>
      <form id="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title">四连设置</h2>
        <p class="script-version">Douyin Four Actions ${SCRIPT_VERSION}</p>
        <label id="recipients-label">自动分享给这些抖音号</label>
        <div class="recipients" role="group" aria-labelledby="recipients-label"></div>
        <button class="add-id" type="button">添加抖音号</button>
        <p id="share-help">每栏填写一个抖音号。全部留空并保存可关闭自动分享。</p>
        <p>优先在原生分享面板按抖音号搜索，核对全部账号身份后发送。目标需允许私信；没有搜索入口的旧版面板需先手动分享，使好友出现在最近列表。</p>
        <p class="feedback" role="status" aria-live="polite"></p>
        <div class="actions"><button class="cancel-settings" type="button">取消</button><button class="primary" type="submit">保存</button></div>
      </form>
    </div>
  `;
    const launcher = root.querySelector(".launcher");
    const overlay = root.querySelector(".overlay");
    const form = root.querySelector("form");
    const recipients = root.querySelector(".recipients");
    const inputs = () => [...recipients.querySelectorAll("input")];
    const addRow = (value = "") => {
      const row = document.createElement("div");
      row.className = "recipient";
      const input = document.createElement("input");
      input.type = "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.placeholder = "例如：douyin_id_123";
      input.setAttribute("aria-label", "抖音号");
      input.setAttribute("aria-describedby", "share-help");
      input.value = value;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-id";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "移除此抖音号");
      remove.addEventListener("click", () => {
        const position = inputs().indexOf(input);
        row.remove();
        const remaining = inputs();
        (remaining[Math.min(position, remaining.length - 1)] ?? addRow()).focus();
      });
      row.append(input, remove);
      recipients.append(row);
      return input;
    };
    const feedback = root.querySelector(".feedback");
    let previousFocus = null;
    const close = () => {
      overlay.hidden = true;
      launcher.setAttribute("aria-expanded", "false");
      if (previousFocus?.isConnected) previousFocus.focus();
      else launcher.focus();
    };
    const open = () => {
      if (!overlay.hidden) return;
      previousFocus = focusRoot.activeElement ?? document.activeElement;
      recipients.replaceChildren();
      const ids = readShareIds();
      for (const id of ids.length ? ids : [""]) addRow(id);
      feedback.textContent = "";
      overlay.hidden = false;
      launcher.setAttribute("aria-expanded", "true");
      inputs()[0].focus();
    };
    root.querySelector(".add-id").addEventListener("click", () => addRow().focus());
    launcher.addEventListener("click", open);
    root.querySelector(".open-settings").addEventListener("click", open);
    root.querySelector(".cancel-settings").addEventListener("click", close);
    const notice = root.querySelector(".notice");
    if (root !== host && typeof notice.showPopover === "function") notice.setAttribute("popover", "manual");
    notice.addEventListener("toggle", () => {
      if (notice.classList.contains("visible") && notice.hasAttribute("popover") && !notice.matches(":popover-open")) {
        notice.removeAttribute("popover");
      }
    });
    root.querySelector(".dismiss").addEventListener("click", () => hideShareNotice(notice));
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
        if (focusRoot.activeElement === boundary) {
          event.preventDefault();
          destination.focus();
        }
      }
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const ids = [...new Set(inputs().map((input) => input.value.trim().replace(/^@/, "").toLowerCase()).filter(Boolean))];
      if (ids.some((id) => !/^[\w.-]{2,30}$/.test(id))) {
        feedback.textContent = "抖音号需为 2–30 位字母、数字、下划线、点或短横线，请检查后保存。";
        return;
      }
      try {
        window.localStorage.setItem(SETTINGS_KEY, ids.join("\n"));
        close();
      } catch {
        feedback.textContent = "保存失败，请检查浏览器的站点存储设置。";
      }
    });
    document.body.append(host);
    observeNativeNotices();
    return root;
  }
  function hideShareNotice(notice) {
    window.clearTimeout(noticeTimer);
    window.clearTimeout(noticeCheckTimer);
    notice.classList.remove("visible");
    notice.removeAttribute("style");
    notice.setAttribute("aria-hidden", "true");
    if (notice.hasAttribute("popover")) {
      try {
        notice.hidePopover();
      } catch {
        notice.removeAttribute("popover");
      }
    }
  }
  function openShareNotice(notice) {
    if (!notice.hasAttribute("popover")) return;
    try {
      if (notice.matches(":popover-open")) return;
      notice.showPopover();
      if (!notice.matches(":popover-open")) notice.removeAttribute("popover");
    } catch {
      notice.removeAttribute("popover");
    }
  }
  function presentNotice(message, cancel) {
    const root = ensureShareSettings();
    const notice = root.querySelector(".notice");
    const status = root.querySelector(".notice [role='status']");
    if (status.textContent !== message) status.textContent = message;
    const cancelButton = root.querySelector(".cancel-share");
    cancelButton.hidden = cancel === void 0;
    cancelButton.onclick = cancel ?? null;
    openShareNotice(notice);
    notice.classList.add("visible");
    notice.setAttribute("aria-hidden", "false");
    return notice;
  }
  function visibleAtTopRight(notice) {
    const rect = notice.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.top < 0 || rect.top > 32 || Math.abs(innerWidth - rect.right) > 32) return false;
    if (notice.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false;
    const hit = document.elementFromPoint(rect.left + 12, rect.top + 12);
    return hit?.id === HOST_ID || notice.contains(hit);
  }
  function showShareNotice(message, cancel, duration = 0) {
    window.clearTimeout(noticeTimer);
    window.clearTimeout(noticeCheckTimer);
    window.clearTimeout(fallbackNoticeTimer);
    fallbackNotice?.remove();
    fallbackNotice = void 0;
    const deadline = duration ? Date.now() + duration : 0;
    let notice;
    const fallback = (error) => {
      if (notice) hideShareNotice(notice);
      showFallbackNotice(message, cancel, deadline, error);
    };
    try {
      notice = presentNotice(message, cancel);
      noticeCheckTimer = window.setTimeout(() => {
        try {
          if (!notice?.isConnected) {
            fallback(new Error("提示节点被页面移除"));
          } else if (!visibleAtTopRight(notice)) {
            fallback(new Error("提示被遮挡、裁剪或不在右上角"));
          }
        } catch (error) {
          fallback(error);
        }
      }, 300);
      if (duration) noticeTimer = window.setTimeout(() => {
        if (notice) hideShareNotice(notice);
      }, duration);
    } catch (error) {
      fallback(error);
    }
  }
  function showFallbackNotice(message, cancel, deadline, error) {
    console.warn(`[Douyin Four Actions ${SCRIPT_VERSION}] 抽屉不可见，切换独立右上角提示。`, error);
    window.clearTimeout(fallbackNoticeTimer);
    fallbackNotice?.remove();
    try {
      const notice = document.createElement("div");
      notice.setAttribute("aria-live", "polite");
      notice.setAttribute("data-yoko-four-actions-fallback", "");
      notice.style.cssText = "all:initial!important;display:block!important;position:fixed!important;inset:16px 16px auto auto!important;margin:0!important;z-index:2147483647!important;max-width:calc(100vw - 32px)!important;padding:12px 14px!important;border:1px solid #50515c!important;border-radius:10px!important;background:#24252f!important;color:#fff!important;box-shadow:0 3px 16px #0006!important;font:14px/1.5 system-ui,sans-serif!important;visibility:visible!important;opacity:0!important;transform:translateX(calc(100% + 24px))!important;transition:transform 240ms cubic-bezier(.2,.8,.2,1),opacity 180ms ease!important";
      const text = document.createElement("span");
      text.textContent = message;
      notice.append(text);
      if (cancel) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "取消分享";
        button.style.cssText = "margin-left:8px!important;padding:4px 9px!important;border:1px solid #50515c!important;border-radius:8px!important;background:#30313b!important;color:#fff!important;font:inherit!important;cursor:pointer!important";
        button.addEventListener("click", cancel);
        notice.append(button);
      }
      (document.fullscreenElement ?? document.documentElement).append(notice);
      fallbackNotice = notice;
      if (typeof notice.showPopover === "function") {
        notice.setAttribute("popover", "manual");
        openShareNotice(notice);
      }
      requestAnimationFrame(() => {
        if (fallbackNotice !== notice) return;
        notice.style.setProperty("opacity", "1", "important");
        notice.style.setProperty("transform", "translateX(0)", "important");
      });
      if (deadline) {
        fallbackNoticeTimer = window.setTimeout(() => {
          notice.style.setProperty("opacity", "0", "important");
          notice.style.setProperty("transform", "translateX(calc(100% + 24px))", "important");
          fallbackNoticeTimer = window.setTimeout(() => {
            notice.remove();
            if (fallbackNotice === notice) fallbackNotice = void 0;
          }, 240);
        }, Math.max(0, deadline - Date.now()));
      }
    } catch (fallbackError) {
      console.error("[Douyin Four Actions] 独立成功提示也无法显示。", fallbackError);
    }
  }

  // scripts/douyin-four-actions/src/auto-share.ts
  var PENDING_CLASS = "yoko-douyin-background-share";
  var OWNED_ATTRIBUTE = "data-yoko-background-share";
  var FEEDBACK_SELECTOR = `${NATIVE_NOTICE_SELECTOR},[data-yoko-native-notice]`;
  var POLL_INTERVAL_MS = 150;
  var SEND_SETTLE_MS = 220;
  var RECEIPT_TIMEOUT_MS = 1500;
  var MAX_LOOKUPS = 6;
  var TARGET_TIMEOUT_MS = 1e4;
  var LIST_PATIENCE_MS = 15e3;
  var NICKNAME_PATIENCE_MS = 1800;
  var LOOKUP_REASONS = {
    ambiguous: "搜索结果身份不唯一",
    blocked: "账号搜索被抖音拦截，请完成页面验证后重试",
    empty: "账号搜索没有返回该抖音号",
    unavailable: "账号搜索请求失败"
  };
  function installBackgroundStyle() {
    if (document.getElementById(`${PENDING_CLASS}-style`)) return;
    const style = document.createElement("style");
    style.id = `${PENDING_CLASS}-style`;
    style.textContent = `html.${PENDING_CLASS} ${PANEL_SELECTOR},html.${PENDING_CLASS} ${PANEL_SELECTOR} *,html.${PENDING_CLASS} [role="dialog"],html.${PENDING_CLASS} [role="dialog"] *,[${OWNED_ATTRIBUTE}],[${OWNED_ATTRIBUTE}] *{visibility:hidden!important;opacity:0!important;pointer-events:none!important}`;
    document.head.append(style);
    const reveal = (event) => {
      if (document.documentElement.classList.contains(PENDING_CLASS)) return;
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
  function matchesTarget(contact, id, target, verifiedIds) {
    if (contact.identityConflict) return false;
    if (!target) return contact.douyinId === id || Boolean(contact.secUid && verifiedIds.get(contact.secUid) === id);
    const stableFields = [
      [target.userId, contact.userId],
      [target.secUid, contact.secUid],
      [target.douyinId, contact.douyinId]
    ];
    const presentFields = stableFields.filter(([expected, actual]) => expected && actual);
    if (presentFields.some(([expected, actual]) => expected !== actual)) return false;
    return presentFields.length > 0;
  }
  function exactContact(contacts, id, target, verifiedIds, verifiedUserIds) {
    const matches = contacts.filter((contact) => matchesTarget(contact, id, target, verifiedIds));
    if (matches.length !== 1) return void 0;
    const match = matches[0];
    if (match.secUid && verifiedIds.has(match.secUid) && verifiedIds.get(match.secUid) !== id || match.userId && verifiedUserIds.has(match.userId) && verifiedUserIds.get(match.userId) !== id) return void 0;
    if (match.secUid && contacts.some((contact) => contact !== match && contact.secUid === match.secUid)) return void 0;
    if (match.userId && contacts.some((contact) => contact !== match && contact.userId === match.userId)) return void 0;
    return match;
  }
  function autoShare(share, configuredIds, signal, isCurrentVideo, currentShare = () => share) {
    const ids = [...new Set(configuredIds)];
    if (!ids.length) return Promise.resolve({ status: "skipped", message: "尚未设置自动分享抖音号，可通过左下角齿轮配置。" });
    if (signal.aborted) return Promise.resolve({ status: "cancelled", message: "已取消自动分享。" });
    if (findSharePanel()) return Promise.resolve({ status: "failed", message: "请先关闭现有分享面板，再重试四连。" });
    installBackgroundStyle();
    return new Promise((resolve) => {
      const lookup = new AbortController();
      const resolvedAccounts = /* @__PURE__ */ new Map();
      const accountRequests = /* @__PURE__ */ new Set();
      const lookupReasons = /* @__PURE__ */ new Map();
      const verifiedIds = /* @__PURE__ */ new Map();
      const verifiedUserIds = /* @__PURE__ */ new Map();
      const confirmedIds = /* @__PURE__ */ new Set();
      const submittedIds = /* @__PURE__ */ new Set();
      const failedIds = /* @__PURE__ */ new Map();
      const initialStatuses = /* @__PURE__ */ new Map();
      const cursor = new ShareListCursor();
      const search = new ShareContactSearch();
      const observer = new MutationObserver((records) => {
        if (waiting) {
          observeReceipts(records);
          return;
        }
        const currentPanel = findSharePanel();
        if (currentPanel && document.documentElement.classList.contains(PENDING_CLASS)) {
          currentPanel.setAttribute(OWNED_ATTRIBUTE, "");
          panel = currentPanel;
        }
        processPanel();
      });
      const poll = window.setInterval(processPanel, POLL_INTERVAL_MS);
      let panel = null;
      const pending = new Set(ids);
      const batch = /* @__PURE__ */ new Map();
      let ambiguousFailure = false;
      let activeLookups = 0;
      let waiting = false;
      let extending = false;
      let receipt = null;
      let processing = false;
      let finished = false;
      let searchMode = false;
      let queryStartedAt = 0;
      let searchAll = false;
      let targetStage = "";
      let deadlineTimer = 0;
      let settleTimer = 0;
      let reopenAt = 0;
      let reopenAttempts = 0;
      function accountFor(id) {
        if (accountRequests.has(id) || activeLookups >= MAX_LOOKUPS) return;
        accountRequests.add(id);
        activeLookups++;
        void lookupShareAccount(id, lookup.signal).then((result) => {
          activeLookups--;
          if (result.status === "resolved") {
            resolvedAccounts.set(id, result.account);
          } else {
            lookupReasons.set(id, LOOKUP_REASONS[result.status]);
          }
        }).then(processPanel);
      }
      function snapshot() {
        initialStatuses.clear();
        for (const element of document.querySelectorAll(FEEDBACK_SELECTOR)) initialStatuses.set(element, element.textContent);
      }
      function clearTimers() {
        window.clearTimeout(deadlineTimer);
        window.clearTimeout(settleTimer);
        deadlineTimer = 0;
        settleTimer = 0;
      }
      function failureText() {
        if (!failedIds.size) return "";
        return `；未发送：${[...failedIds.entries()].map(([id, reason]) => `${id}（${reason}）`).join("、")}`;
      }
      function submittedResult() {
        const submitted = submittedIds.size;
        return {
          status: submitted ? "submitted" : "failed",
          message: `已提交自动分享（${submitted}/${ids.length} 个账号）${failureText()}${ambiguousFailure ? "；抖音提示发送失败，未指明好友" : ""}，请在抖音消息中核对发送结果。`
        };
      }
      function finish(result) {
        if (finished) return;
        finished = true;
        observer.disconnect();
        window.clearInterval(poll);
        clearTimers();
        lookup.abort();
        signal.removeEventListener("abort", cancel);
        window.removeEventListener("popstate", cancel);
        window.removeEventListener("hashchange", cancel);
        document.removeEventListener("keydown", onNavigation, true);
        document.removeEventListener("wheel", cancel, true);
        document.removeEventListener("pointerdown", cancel, true);
        document.removeEventListener("touchstart", cancel, true);
        panel = findSharePanel() ?? panel;
        try {
          if (panel?.isConnected) {
            panel.setAttribute(OWNED_ATTRIBUTE, "");
            dismissPanel(panel, share);
          }
        } finally {
          document.documentElement.classList.remove(PENDING_CLASS);
          resolve({ ...result, recipients: ids.map((id) => {
            const reason = failedIds.get(id);
            return {
              douyinId: id,
              status: confirmedIds.has(id) ? "sent" : reason ? "failed" : submittedIds.has(id) ? "submitted" : "cancelled",
              ...reason ? { reason } : {}
            };
          }) });
        }
      }
      function finishSummary() {
        if (!ambiguousFailure && failedIds.size === 0 && confirmedIds.size === ids.length) {
          finish({ status: "sent", message: `抖音已确认分享成功：${ids.join("、")}。` });
        } else if (!submittedIds.size || failedIds.size === ids.length) {
          finish({ status: "failed", message: `自动分享未成功${failureText()}。` });
        } else {
          finish(submittedResult());
        }
      }
      function recordFailure(id, reason) {
        if (!confirmedIds.has(id)) failedIds.set(id, reason);
      }
      function armDeadline() {
        window.clearTimeout(deadlineTimer);
        if (finished || !pending.size) return;
        deadlineTimer = window.setTimeout(() => {
          if (waiting || finished) return;
          const id = targetStage;
          recordFailure(id, resolvedAccounts.has(id) ? "分享面板中未找到唯一好友" : `无法解析该抖音号（${lookupReasons.get(id) ?? "尚未返回搜索结果"}），且面板中无唯一身份匹配`);
          pending.delete(id);
          targetStage = "";
          void Promise.resolve().then(processPanel);
        }, searchMode ? TARGET_TIMEOUT_MS : LIST_PATIENCE_MS);
      }
      function beginTarget(id) {
        if (targetStage === id) return;
        targetStage = id;
        queryStartedAt = 0;
        searchAll = false;
        armDeadline();
      }
      function confirm(id) {
        failedIds.delete(id);
        confirmedIds.add(id);
      }
      function acknowledgement(elements) {
        let success = false;
        for (const element of elements) {
          const text = element.textContent?.trim() ?? "";
          if (!text || initialStatuses.get(element) === element.textContent) continue;
          if (/发送失败|分享失败/.test(text)) return "failure";
          if (/^(?:发送成功|分享成功|已发送)[！!。]?$/.test(text)) success = true;
        }
        return success ? "success" : null;
      }
      function receiptFromChanges(records) {
        const changed = /* @__PURE__ */ new Set();
        for (const record of records) {
          const target = record.target instanceof Element ? record.target : record.target.parentElement;
          const feedback = target?.closest(FEEDBACK_SELECTOR);
          if (feedback) changed.add(feedback);
          for (const node of record.addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.matches(FEEDBACK_SELECTOR)) changed.add(node);
            for (const child of node.querySelectorAll(FEEDBACK_SELECTOR)) changed.add(child);
          }
        }
        return acknowledgement(changed);
      }
      function observeReceipts(records) {
        const result = receiptFromChanges(records);
        if (result && receipt !== "failure") receipt = result;
        if (extending && (result || records.some((record) => panel?.contains(record.target)))) settleSend();
      }
      function settleSend(expired = false) {
        if (finished || !waiting) return;
        const result = receipt ?? acknowledgement(document.querySelectorAll(FEEDBACK_SELECTOR));
        const livePanel = findSharePanel();
        const contacts = livePanel ? findRecentContacts(livePanel, Number.MAX_SAFE_INTEGER) : [];
        if (batch.size > 1 && result === "failure") ambiguousFailure = true;
        for (const [id, button] of batch) {
          if (batch.size === 1 && result === "failure") {
            confirmedIds.delete(id);
            recordFailure(id, "抖音拒绝发送");
          }
          if (failedIds.has(id)) continue;
          const contact = exactContact(contacts, id, resolvedAccounts.get(id), verifiedIds, verifiedUserIds);
          if (batch.size === 1 && result === "success" || hasSharedLabel(contact?.sendButton ?? null) || !button.isConnected && hasSharedLabel(button)) confirm(id);
        }
        const unresolved = [...batch.keys()].some((id) => !confirmedIds.has(id) && !failedIds.has(id));
        if (unresolved && !expired && !ambiguousFailure) {
          if (!extending) {
            extending = true;
            settleTimer = window.setTimeout(() => settleSend(true), RECEIPT_TIMEOUT_MS - SEND_SETTLE_MS);
          }
          return;
        }
        window.clearTimeout(settleTimer);
        waiting = false;
        extending = false;
        receipt = null;
        batch.clear();
        if (!pending.size) {
          finishSummary();
          return;
        }
        processPanel();
      }
      function skipCurrent(reason) {
        const id = pending.values().next().value;
        if (!id) return finishSummary();
        recordFailure(id, reason);
        pending.delete(id);
        targetStage = "";
        window.clearTimeout(deadlineTimer);
        if (!pending.size) finishSummary();
        else void Promise.resolve().then(processPanel);
      }
      function cancel() {
        finish(submittedIds.size ? submittedResult() : { status: "cancelled", message: "已取消自动分享。" });
      }
      function onNavigation(event) {
        if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Escape"].includes(event.key)) cancel();
      }
      function filterTarget(currentPanel, id) {
        const account = resolvedAccounts.get(id);
        const query = searchAll ? "" : account?.nickname ?? id;
        const state = search.prepare(currentPanel, query);
        if (state === "changed") queryStartedAt = Date.now();
        if (state !== "ready") return;
        if (!searchAll && Date.now() - queryStartedAt >= NICKNAME_PATIENCE_MS) {
          searchAll = true;
          search.prepare(currentPanel, "");
        }
      }
      function sendTarget(currentPanel, id, refreshed) {
        if (refreshed.sendButton && hasSharedLabel(refreshed.sendButton)) {
          if (refreshed.secUid) verifiedIds.set(refreshed.secUid, id);
          if (refreshed.userId) verifiedUserIds.set(refreshed.userId, id);
          confirm(id);
          pending.delete(id);
          return;
        }
        if (!refreshed.sendButton && !refreshed.element.matches('[aria-selected="true"],[aria-pressed="true"]')) refreshed.element.click();
        if (!refreshed.sendButton) {
          const selection = exactContact(findRecentContacts(currentPanel, Number.MAX_SAFE_INTEGER), id, resolvedAccounts.get(id), verifiedIds, verifiedUserIds);
          const selected = currentPanel.querySelectorAll('[aria-selected="true"],[aria-pressed="true"]');
          if (!selection || selected.length !== 1 || selected[0] !== selection.element) return;
        }
        const send = refreshed.sendButton ?? currentPanel.querySelector('[data-e2e="share-send"]');
        if (finished || !isCurrentVideo() || !send || !send.isConnected || !currentPanel.contains(send) || send.matches(":disabled,[aria-disabled='true']")) return;
        if (refreshed.secUid) verifiedIds.set(refreshed.secUid, id);
        if (refreshed.userId) verifiedUserIds.set(refreshed.userId, id);
        if (!batch.size) snapshot();
        batch.set(id, send);
        submittedIds.add(id);
        pending.delete(id);
        observer.takeRecords();
        send.click();
        const changes = observer.takeRecords();
        if (changes.some((change) => !currentPanel.contains(change.target))) {
          const result = receiptFromChanges(changes);
          if (result === "failure") recordFailure(id, "抖音拒绝发送");
          if (result === "success") confirm(id);
          snapshot();
        }
        if (changes.some((change) => currentPanel.contains(change.target) && !send.contains(change.target))) dirty = true;
      }
      let dirty = false;
      function advance() {
        if (finished || waiting) return;
        if (signal.aborted || !isCurrentVideo()) {
          cancel();
          return;
        }
        const id = pending.values().next().value;
        if (!id) {
          finishSummary();
          return;
        }
        let currentPanel = findSharePanel();
        if (!currentPanel) {
          if (reopenAttempts < 3 && Date.now() >= reopenAt) {
            reopenAttempts++;
            reopenAt = Date.now() + 700;
            openSharePanel(currentShare() ?? share);
            currentPanel = findSharePanel();
          }
          if (!currentPanel) {
            beginTarget(id);
            return;
          }
        } else {
          reopenAttempts = 0;
        }
        panel = currentPanel;
        if (!panel.hasAttribute(OWNED_ATTRIBUTE)) panel.setAttribute(OWNED_ATTRIBUTE, "");
        searchMode || (searchMode = Boolean(findShareSearch(panel)));
        beginTarget(id);
        let contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
        dirty = false;
        for (const candidate of pending) {
          if (finished || !panel.isConnected) break;
          if (dirty) {
            contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
            dirty = false;
          }
          const target = exactContact(contacts, candidate, resolvedAccounts.get(candidate), verifiedIds, verifiedUserIds);
          if (!target) {
            accountFor(candidate);
            continue;
          }
          if (!target.sendButton && (batch.size || candidate !== id)) continue;
          const current = readContact(target.element);
          if (!current || current.secUid !== target.secUid || current.userId !== target.userId || current.douyinId !== target.douyinId || current.identityConflict) continue;
          sendTarget(panel, candidate, current);
          if (!current.sendButton) break;
        }
        if (finished) return;
        if (!isCurrentVideo()) {
          cancel();
          return;
        }
        if (batch.size) {
          waiting = true;
          window.clearTimeout(deadlineTimer);
          targetStage = "";
          settleTimer = window.setTimeout(settleSend, SEND_SETTLE_MS);
          return;
        }
        if (!pending.size) return finishSummary();
        if (!pending.has(id)) {
          beginTarget(pending.values().next().value);
          return;
        }
        if (!resolvedAccounts.has(id) && !lookupReasons.has(id)) return;
        if (searchMode) filterTarget(panel, id);
        if (!searchMode || searchAll) cursor.advance(panel, ids.indexOf(id));
      }
      function processPanel() {
        if (finished || processing) return;
        processing = true;
        try {
          advance();
        } catch {
          skipCurrent("无法操作原生分享面板");
        } finally {
          processing = false;
        }
      }
      signal.addEventListener("abort", cancel, { once: true });
      window.addEventListener("popstate", cancel);
      window.addEventListener("hashchange", cancel);
      document.addEventListener("keydown", onNavigation, true);
      document.addEventListener("wheel", cancel, { capture: true, passive: true });
      document.addEventListener("pointerdown", cancel, true);
      document.addEventListener("touchstart", cancel, { capture: true, passive: true });
      document.documentElement.classList.add(PENDING_CLASS);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "aria-disabled", "hidden", "data-douyin-id", "data-userid", "href", "data-sec-uid", "data-yoko-native-notice"] });
      try {
        openSharePanel(share);
        processPanel();
      } catch {
        finish({ status: "failed", message: "无法打开原生分享面板，请稍后重试。" });
      }
    });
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
  var countedActions = ["like", "favorite", "share"];
  var COMPLETION_PREFIX = "yoko-douyin-four-actions-completed:";
  var COMPLETION_LIMIT = 1e3;
  var temporaryVideos = /* @__PURE__ */ new Set();
  var buttonVideos = /* @__PURE__ */ new WeakMap();
  var sharing = null;
  var ACTIVE_VIDEO_SELECTOR = '[data-e2e="feed-active-video"], [data-e2e="sliderVideo"]';
  var COUNT_SELECTOR = '[data-e2e*="count" i],[class*="count" i]';
  var HIDDEN_SELECTOR = '[hidden],[aria-hidden="true"],[style*="display: none"],[style*="visibility: hidden"]';
  function isSameVideo(currentLike, originalVideo) {
    if (!currentLike) return false;
    if (!originalVideo) return false;
    return currentLike.closest(ACTIVE_VIDEO_SELECTOR) === originalVideo;
  }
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
    return [
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.textContent
    ].some((label) => {
      if (!label || RECOMMEND_EXCLUDE.test(label)) return false;
      return /^(?:(?:已)?推荐|recommend)(?:[\s:：]*\d[\d,.]*(?:\s*[万亿千km])?)?$/i.test(label.trim());
    });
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
          if (matches[action] === void 0 && (action === "recommend" ? isRecommendControl(element) : matchesAction(element, action))) {
            matches[action] = element;
          }
        }
      }
      if (matches.recommend === void 0 && candidate.activeVideo) {
        const recommendation = candidate.activeVideo.querySelector(douyinActions.recommend) ?? [
          ...candidate.activeVideo.querySelectorAll(
            'button,[role="button"],[data-e2e],[aria-label],[title]'
          )
        ].filter((element) => !element.closest(HIDDEN_SELECTOR) && isRecommendControl(element)).at(-1);
        if (recommendation) matches.recommend = recommendation;
      }
      if (matches.like) return matches;
    }
    return null;
  }
  function labeledCount(text, action) {
    const label = new RegExp(`^(?:${[...LABELS[action]].sort((left, right) => right.length - left.length).join("|")})[\\s:：]*`, "i");
    return parseCount(text.trim().replace(label, ""));
  }
  function uniqueCount(values) {
    const counts = new Set(values.filter((value) => value !== null));
    return counts.size === 1 ? counts.values().next().value ?? null : null;
  }
  function countFor(element, action, boundary) {
    if (element.closest(HIDDEN_SELECTOR)) return null;
    const read = (node) => labeledCount(node.textContent ?? "", action);
    const visible = (node) => !node.closest(HIDDEN_SELECTOR);
    const explicit = uniqueCount([...element.querySelectorAll(COUNT_SELECTOR)].filter(visible).map(read));
    if (explicit !== null) return explicit;
    const own = labeledCount(element.getAttribute("aria-label") ?? "", action) ?? uniqueCount([read(element), ...[...element.querySelectorAll("span,div")].filter(visible).map(read)]);
    if (own !== null) return own;
    const wrapper = element.parentElement;
    if (!wrapper || wrapper === boundary || !boundary?.contains(wrapper)) return null;
    return uniqueCount([...wrapper.children].filter((node) => node !== element && visible(node) && !node.matches('button,[role="button"],a') && !node.querySelector('button,[role="button"],a')).map(read));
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
    .${BUTTON_CLASS}--partial .${BUTTON_CLASS}__icon{opacity:.65;filter:none}
    .${BUTTON_CLASS}:focus-visible{outline:2px solid #fff;outline-offset:3px;border-radius:4px}
  `;
    (document.head ?? document.documentElement).append(style);
  }
  function nearestVideoRoot(element) {
    return element.closest(ACTIVE_VIDEO_SELECTOR) ?? element.parentElement?.closest(
      '[data-e2e*="video"],[data-e2e*="Video"],article,[class*="video-info"],[class*="VideoInfo"]'
    ) ?? element.parentElement ?? element;
  }
  function playbackIdentity(source) {
    let url;
    try {
      url = new URL(source, document.baseURI);
    } catch {
      return `source:${source}`;
    }
    if (!["http:", "https:"].includes(url.protocol)) return `source:${source}`;
    const videoId = url.searchParams.get("aweme_id") || url.searchParams.get("item_id") || url.searchParams.get("video_id") || url.searchParams.get("vid");
    if (videoId) return `video:${videoId}`;
    for (const key of [...url.searchParams.keys()]) {
      if (/^(sign|signature|token|expires|expire|timestamp|x-signature|x-expires)$/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    url.searchParams.sort();
    if (!url.search && /\.(mp4|webm|m3u8)$/i.test(url.pathname)) return `file:${url.origin}${url.pathname}`;
    return `source:${url.href}`;
  }
  function videoIdentity(element) {
    const root = nearestVideoRoot(element);
    const video = root.querySelector("video");
    for (const attribute of ["data-aweme-id", "data-video-id", "data-item-id", "data-vid"]) {
      const value = root.getAttribute(attribute) || video?.getAttribute(attribute) || root.querySelector(`[${attribute}]`)?.getAttribute(attribute);
      if (value) return `video:${value}`;
    }
    const source = video?.getAttribute("src") || video?.querySelector("source")?.getAttribute("src") || video?.currentSrc;
    const playback = source ? playbackIdentity(source) : null;
    if (playback?.startsWith("video:")) return playback;
    const url = new URL(location.href);
    const id = url.searchParams.get("modal_id") ?? url.searchParams.get("aweme_id") ?? url.searchParams.get("video_id") ?? url.pathname.match(/\/video\/(\d+)/)?.[1];
    if (id) return `video:${id}`;
    return playback ?? root;
  }
  function trimCompletions(storage) {
    if (storage.length <= COMPLETION_LIMIT) return;
    const records = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(COMPLETION_PREFIX)) {
        records.push({ key, time: Number(storage.getItem(key)) || 0 });
      }
    }
    if (records.length <= COMPLETION_LIMIT) return;
    records.sort((first, second) => first.time - second.time);
    for (const record of records.slice(0, records.length - COMPLETION_LIMIT)) {
      storage.removeItem(record.key);
    }
  }
  function isCompleted(video) {
    if (temporaryVideos.has(video)) return true;
    if (typeof video !== "string" || video.startsWith("source:")) return false;
    try {
      return Number(window.localStorage.getItem(COMPLETION_PREFIX + video)) > 0;
    } catch {
      return false;
    }
  }
  function persistCompletedVideo(video) {
    if (typeof video === "string" && !video.startsWith("source:")) {
      try {
        const storage = window.localStorage;
        storage.setItem(COMPLETION_PREFIX + video, String(Date.now()));
        trimCompletions(storage);
        temporaryVideos.delete(video);
        return;
      } catch {
        rememberTemporary(video);
        return;
      }
    }
    rememberTemporary(video);
  }
  function rememberTemporary(video) {
    temporaryVideos.delete(video);
    temporaryVideos.add(video);
    const oldest = temporaryVideos.values().next();
    if (temporaryVideos.size > COMPLETION_LIMIT && !oldest.done) temporaryVideos.delete(oldest.value);
  }
  function markCompleted(button) {
    button.classList.remove(`${BUTTON_CLASS}--partial`);
    button.classList.add(ACTIVE_CLASS);
    button.title = "已执行点赞、P键推荐、收藏；抖音已确认分享成功";
    button.setAttribute("aria-label", button.title);
  }
  function updateCount(button, actions) {
    const counts = countedActions.map((action) => {
      const element = actions[action];
      return element ? countFor(element, action, button.parentElement) : null;
    });
    const countElement = button.querySelector(`.${BUTTON_CLASS}__count`);
    const formatted = counts.every((count) => count !== null) ? formatCount(Math.min(...counts)) : "—";
    if (countElement && countElement.textContent !== formatted) {
      countElement.textContent = formatted;
      countElement.title = formatted === "—" ? "抖音未显示完整的点赞、收藏、分享计数" : `点赞、收藏、分享的最小计数：${formatted}`;
    }
  }
  function installFor(actions) {
    ensureShareSettings();
    const like = actions.like;
    const likeWrapper = like.parentElement;
    const actionBar = likeWrapper?.parentElement;
    if (!likeWrapper || !actionBar) return;
    const existing = actionBar.querySelector(`.${BUTTON_CLASS}`);
    const videoRoot = videoIdentity(like);
    if (existing) {
      if (buttonVideos.get(existing) !== videoRoot) {
        existing.classList.remove(ACTIVE_CLASS, `${BUTTON_CLASS}--partial`);
        existing.title = "一键点赞、推荐、收藏、分享";
        existing.setAttribute("aria-label", "一键四连：点赞、推荐、收藏、分享");
        if (isCompleted(videoRoot)) markCompleted(existing);
        buttonVideos.set(existing, videoRoot);
      }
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
    buttonVideos.set(button, videoRoot);
    if (isCompleted(videoRoot)) markCompleted(button);
    button.addEventListener("click", async () => {
      if (sharing) return;
      const currentActions = findActions(document) ?? actions;
      const currentVideo = videoIdentity(currentActions.like);
      const originalVideo = currentActions.like.closest(ACTIVE_VIDEO_SELECTOR);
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
      let result;
      try {
        result = currentActions.share ? await autoShare(
          currentActions.share,
          readShareIds(),
          controller.signal,
          () => {
            const currentLike = findActions(document)?.like;
            return isSameVideo(currentLike, originalVideo) && !!currentLike && videoIdentity(currentLike) === currentVideo;
          },
          () => findActions(document)?.share
        ) : { status: "failed", message: "未找到当前视频的分享按钮，请稍后重试。" };
      } catch {
        result = { status: "failed", message: "自动分享失败，请稍后重试。" };
      } finally {
        sharing = null;
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
      console.debug(`[Douyin Four Actions ${SCRIPT_VERSION}] 四连操作结束`, {
        recommendTriggered,
        shareStatus: result.status,
        buttonConnected: button.isConnected
      });
      if (recommendTriggered && result.status === "sent") {
        persistCompletedVideo(currentVideo);
        showShareNotice("四连成功", void 0, 1500);
        const latestLike = findActions(document)?.like;
        if (latestLike && videoIdentity(latestLike) === currentVideo && button.isConnected) markCompleted(button);
      } else {
        const latestLike = findActions(document)?.like;
        if (!latestLike || videoIdentity(latestLike) !== currentVideo) return;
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
    try {
      trimCompletions(window.localStorage);
    } catch {
      console.debug("[Douyin Four Actions] 无法清理本地四连记录");
    }
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-hidden", "aria-label", "class", "data-e2e", "hidden", "style", "title", "src", "data-aweme-id", "data-video-id", "data-item-id", "data-vid"]
    });
    window.addEventListener("popstate", scan);
    document.addEventListener("loadedmetadata", scan, true);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
