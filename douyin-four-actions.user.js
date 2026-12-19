// ==UserScript==
// @name         Douyin Four Actions
// @namespace    https://cyojkoy.github.io/Payment/
// @version      1.5.9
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
  async function resolveShareAccount(douyinId, signal) {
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
    try {
      const response = await fetch(url, { credentials: "same-origin", signal });
      if (!response.ok) return null;
      const data = await response.json();
      if (data.status_code !== void 0 && data.status_code !== 0) return null;
      const matches = (data.user_list ?? []).flatMap((item) => {
        const user = item.user_info;
        if (!user) return [];
        const account = user["unique_id"];
        const secUid = user["sec_uid"];
        const nickname = user["nickname"];
        const userId = user["uid"] ?? user["user_id"];
        if (!validAccount(account) || typeof secUid !== "string" || !secUid || typeof nickname !== "string" || !nickname.trim()) return [];
        return account.toLowerCase() === douyinId.toLowerCase() ? [{ douyinId: account.toLowerCase(), secUid, userId: typeof userId === "string" || typeof userId === "number" ? String(userId) : null, nickname: nickname.trim() }] : [];
      });
      const identities = new Set(matches.map((match) => match.secUid));
      return matches.length === 1 && identities.size === 1 ? matches[0] : null;
    } catch {
      return null;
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
    if (!findSharePanel()) share.click();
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
  function findRecentContacts(root, limit = 6) {
    const contacts = [];
    const seen = /* @__PURE__ */ new Set();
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
      if (element.closest("[data-yoko-recent-friends]")) continue;
      const hasAvatar = element.querySelector("img,[class*='avatar'],[class*='Avatar']") !== null;
      if (!hasAvatar || element.querySelectorAll("img").length > 1) continue;
      const label = contactLabel(element);
      const identity = contactIdentity(element);
      const key = identity.secUid ?? identity.douyinId ?? label;
      if (!key || SKIP_LABEL.test(label)) continue;
      if (!identity.secUid && !identity.douyinId) {
        if (seen.has(label)) continue;
        seen.add(label);
      }
      contacts.push({
        key,
        ...identity,
        element,
        nickname: contactNickname(element),
        sendButton: rowSend(element),
        userId: contactUserId(element)
      });
      if (contacts.length === limit) break;
    }
    return contacts;
  }
  async function resolveContactId(contact, signal) {
    if (contact.douyinId) return contact.douyinId;
    if (!contact.secUid) return null;
    const url = new URL("/aweme/v1/web/user/profile/other/", location.origin);
    url.search = new URLSearchParams({ device_platform: "webapp", aid: "6383", sec_user_id: contact.secUid }).toString();
    try {
      const response = await fetch(url, { credentials: "same-origin", signal });
      if (!response.ok) return null;
      const data = await response.json();
      const user = data.user;
      if (data.status_code !== 0 || user?.["sec_uid"] !== contact.secUid) return null;
      const account = user["unique_id"] || user["short_id"];
      return typeof account === "string" && /^[\w.-]{2,30}$/.test(account) ? account.toLowerCase() : null;
    } catch {
      return null;
    }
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

  // scripts/douyin-four-actions/src/auto-share.ts
  var PENDING_CLASS = "yoko-douyin-background-share";
  var OWNED_ATTRIBUTE = "data-yoko-background-share";
  var POLL_INTERVAL_MS = 250;
  var SEND_ACK_TIMEOUT_MS = 250;
  var LIST_PATIENCE_MS = 45e3;
  function installBackgroundStyle() {
    if (document.getElementById(`${PENDING_CLASS}-style`)) return;
    const style = document.createElement("style");
    style.id = `${PENDING_CLASS}-style`;
    style.textContent = `html.${PENDING_CLASS} ${PANEL_SELECTOR},html.${PENDING_CLASS} ${PANEL_SELECTOR} *,[${OWNED_ATTRIBUTE}],[${OWNED_ATTRIBUTE}] *{visibility:hidden!important;pointer-events:none!important}`;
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
  function autoShare(share, configuredIds, signal, isCurrentVideo, currentShare = () => share) {
    const ids = [...new Set(configuredIds)];
    if (!ids.length) return Promise.resolve({ status: "skipped", message: "尚未设置自动分享抖音号，可通过左下角齿轮配置。" });
    if (signal.aborted) return Promise.resolve({ status: "cancelled", message: "已取消自动分享。" });
    if (findSharePanel()) return Promise.resolve({ status: "failed", message: "请先关闭现有分享面板，再重试四连。" });
    installBackgroundStyle();
    return new Promise((resolve) => {
      const lookup = new AbortController();
      const verifiedIds = /* @__PURE__ */ new Map();
      const confirmedIds = /* @__PURE__ */ new Set();
      const requestedIds = /* @__PURE__ */ new Set();
      const resolvedAccounts = /* @__PURE__ */ new Map();
      const initialStatuses = /* @__PURE__ */ new Map();
      const discovered = /* @__PURE__ */ new Map();
      const ambiguous = /* @__PURE__ */ new Set();
      const cursor = new ShareListCursor();
      const search = new ShareContactSearch();
      let searchMode = false;
      let searchIndex = 0;
      let searchStage = "";
      let panel = null;
      let finished = false;
      let processing = false;
      let submitted = 0;
      let confirmed = 0;
      let waiting = false;
      let planned = null;
      let direct = false;
      let next = 0;
      let currentSend = null;
      let missing = [...ids];
      let contactsFound = false;
      let identitiesFound = false;
      let rechecking = false;
      let reopenIndex = -1;
      let reopenAttempts = 0;
      let reopenAt = 0;
      let searchingList = false;
      let lastSignature = "";
      let waitLimit = 8e3;
      function account(id) {
        return resolvedAccounts.get(id);
      }
      function matchesTarget(contact, id) {
        const target = account(id);
        if (!target) return contact.douyinId === id || Boolean(contact.secUid && verifiedIds.get(contact.secUid) === id);
        if (contact.identityConflict) return false;
        const stableFields = [
          [target.userId, contact.userId],
          [target.secUid, contact.secUid],
          [target.douyinId, contact.douyinId]
        ];
        const presentFields = stableFields.filter(([expected, actual]) => expected && actual);
        if (presentFields.some(([expected, actual]) => expected !== actual)) return false;
        if (presentFields.length) return true;
        return Boolean(contact.nickname) && contact.nickname === target.nickname;
      }
      const observer = new MutationObserver(processPanel);
      let timer = window.setTimeout(finishWaiting, waitLimit);
      const poll = window.setInterval(processPanel, POLL_INTERVAL_MS);
      function initialFailure() {
        if (searchMode) return {
          status: "failed",
          message: `自动分享失败：原生分享面板搜索抖音号 ${ids[searchIndex]} 后，未找到身份唯一且可分享的好友。请核对抖音号及私信权限，未发送给任何账号。`
        };
        const message = !panel ? "自动分享失败：原生分享面板未打开。请先悬停原版分享按钮，确认已登录且能看到好友。" : !contactsFound ? "自动分享失败：面板中没有可用好友。请先手动向目标好友分享一次，再重试。" : !identitiesFound ? "自动分享失败：无法核对好友抖音号，账号资料可能不可用。请确认已登录并先手动分享给该好友。" : `自动分享失败：最近分享列表中未找到抖音号 ${missing.join("、")}。请核对账号并先手动向该好友分享一次。`;
        return { status: "failed", message };
      }
      function contactSignature(contacts) {
        return contacts.map((contact) => `${contact.key}:${identify(contact) ?? ""}:${contact.sendButton ? 1 : 0}`).join("|");
      }
      function armDeadline() {
        if (finished) return;
        waitLimit = LIST_PATIENCE_MS;
        window.clearTimeout(timer);
        timer = window.setTimeout(finishWaiting, LIST_PATIENCE_MS);
      }
      function identify(contact) {
        if (contact.douyinId) return contact.douyinId;
        const secId = contact.secUid ? verifiedIds.get(contact.secUid) ?? null : null;
        if (secId) return secId;
        return [...resolvedAccounts.keys()].filter((id) => matchesTarget(contact, id)).length === 1 ? [...resolvedAccounts.keys()].find((id) => matchesTarget(contact, id)) ?? null : null;
      }
      function confirmAccount(id) {
        if (confirmedIds.has(id)) return;
        confirmedIds.add(id);
        confirmed++;
      }
      function lookupUnknown(contacts) {
        if (!searchMode && contacts.length !== 1) return null;
        if (searchMode && exactContact(contacts, ids[planned ? next : searchIndex])) return null;
        if (searchMode && (!panel || !search.hasFreshResults(panel))) return null;
        const pending = [];
        for (const contact of contacts) {
          const secUid = contact.secUid;
          if (!secUid || identify(contact) || requestedIds.has(secUid)) continue;
          requestedIds.add(secUid);
          pending.push(resolveContactId(contact, lookup.signal).then((id) => {
            if (id) verifiedIds.set(secUid, id);
          }));
        }
        return pending.length ? Promise.all(pending) : null;
      }
      function exactContact(contacts, id) {
        const matches = contacts.filter((contact) => matchesTarget(contact, id));
        if (matches.length !== 1) return void 0;
        const target = matches[0];
        const resolved = account(id);
        if (target.secUid && resolved?.secUid && target.secUid !== resolved.secUid) return void 0;
        if (target.userId && resolved?.userId && target.userId !== resolved.userId) return void 0;
        if (target.douyinId && target.douyinId !== id) return void 0;
        if (target.secUid && contacts.some((contact) => contact !== target && contact.secUid === target.secUid)) return void 0;
        if (target.userId && contacts.some((contact) => contact !== target && contact.userId === target.userId)) return void 0;
        return target;
      }
      function snapshot() {
        initialStatuses.clear();
        for (const element of document.querySelectorAll('[role="status"],[role="alert"]')) initialStatuses.set(element, element.textContent);
      }
      function finish(result) {
        if (finished) return;
        finished = true;
        observer.disconnect();
        window.clearTimeout(timer);
        window.clearInterval(poll);
        lookup.abort();
        signal.removeEventListener("abort", cancel);
        window.removeEventListener("popstate", cancel);
        window.removeEventListener("hashchange", cancel);
        document.removeEventListener("keydown", onNavigation, true);
        document.removeEventListener("wheel", cancel, true);
        document.removeEventListener("pointerdown", cancel, true);
        document.removeEventListener("touchstart", cancel, true);
        panel ?? (panel = findSharePanel());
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
      function submittedResult() {
        return { status: "submitted", message: `已提交自动分享（${submitted}/${ids.length} 个账号），请在抖音消息中核对发送结果。` };
      }
      function finishWaiting() {
        if (!planned) {
          finish(initialFailure());
          return;
        }
        const waited = Math.round(waitLimit / 1e3);
        finish(rechecking ? {
          status: "failed",
          message: `等待分享面板刷新超时：${waited} 秒内没有变化，无法核对抖音号 ${ids[next]}，已停止发送（已提交 ${submitted}/${ids.length} 个账号）。`
        } : submittedResult());
      }
      function cancel() {
        finish(submitted ? submittedResult() : { status: "cancelled", message: "已取消自动分享。" });
      }
      function onNavigation(event) {
        if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Escape"].includes(event.key)) cancel();
      }
      function processPanel() {
        if (finished || processing) return;
        processing = true;
        void advance().catch(() => finish(submitted ? submittedResult() : {
          status: "failed",
          message: "无法操作原生分享面板，请稍后重试。"
        })).finally(() => {
          processing = false;
        });
      }
      function acknowledgement() {
        const feedback = [...document.querySelectorAll('[role="status"],[role="alert"]')].filter((element) => initialStatuses.get(element) !== element.textContent).map((element) => element.textContent ?? "");
        if (feedback.some((text) => /发送失败|分享失败/.test(text))) return "failure";
        if (feedback.some((text) => /发送成功|分享成功|已发送/.test(text))) return "success";
        if (direct && hasSharedLabel(currentSend)) return "success";
        if (direct && waiting) {
          const livePanel = findSharePanel();
          const liveContact = livePanel ? exactContact(findRecentContacts(livePanel, Number.MAX_SAFE_INTEGER), ids[next - 1]) : void 0;
          if (liveContact?.key === planned?.[next - 1]?.key && hasSharedLabel(liveContact?.sendButton ?? null)) return "success";
        }
        return null;
      }
      async function advance() {
        if (finished) return;
        if (signal.aborted || !isCurrentVideo()) {
          cancel();
          return;
        }
        if (waiting) {
          const feedback2 = acknowledgement();
          if (feedback2 === "failure") {
            finish({ status: "failed", message: `抖音提示发送失败（已提交 ${submitted}/${ids.length} 个账号），请在消息中核对。` });
            return;
          }
          if (!feedback2) return;
          if (direct) confirmAccount(ids[next - 1]);
          else ids.forEach(confirmAccount);
          waiting = false;
          armDeadline();
        }
        if (planned && next === (direct ? ids.length : 1)) {
          finish(confirmed === ids.length ? { status: "sent", message: `抖音已确认分享成功：${ids.join("、")}。` } : submittedResult());
          return;
        }
        let currentPanel = findSharePanel();
        if (!currentPanel && direct) {
          if (reopenIndex !== next) {
            reopenIndex = next;
            reopenAttempts = 0;
            reopenAt = 0;
          }
          const trigger = currentShare();
          if (trigger?.isConnected && reopenAttempts < 3 && Date.now() >= reopenAt) {
            reopenAttempts++;
            reopenAt = Date.now() + 1e3;
            openSharePanel(trigger);
            currentPanel = findSharePanel();
          }
        }
        if (!currentPanel) {
          rechecking = direct;
          return;
        }
        panel = currentPanel;
        panel.setAttribute(OWNED_ATTRIBUTE, "");
        if (direct && next > 0 && !confirmedIds.has(ids[next - 1])) {
          const previous = exactContact(findRecentContacts(panel, Number.MAX_SAFE_INTEGER), ids[next - 1]);
          if (previous?.key === planned?.[next - 1]?.key && hasSharedLabel(previous?.sendButton ?? null)) confirmAccount(ids[next - 1]);
        }
        searchMode || (searchMode = Boolean(findShareSearch(panel)));
        if (searchMode) {
          const id = ids[planned ? next : searchIndex];
          const stage = `${planned ? "send" : "verify"}:${id}`;
          if (stage !== searchStage) {
            searchStage = stage;
            armDeadline();
          }
          if (!account(id)) {
            if (!rechecking && missing.includes(id)) {
              const resolved = await resolveShareAccount(id, lookup.signal);
              if (finished) return;
              if (signal.aborted || !isCurrentVideo()) {
                cancel();
                return;
              }
              if (resolved) resolvedAccounts.set(id, resolved);
              else {
                finish({ status: "failed", message: `自动分享失败：无法在抖音搜索中唯一定位抖音号 ${id}，请核对账号后重试，未发送给任何账号。` });
                return;
              }
            } else return;
          }
          const state = search.prepare(panel, account(id).nickname);
          if (state !== "ready") return;
        }
        let contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
        const signature = contactSignature(contacts);
        if (signature !== lastSignature) {
          lastSignature = signature;
          if (planned && rechecking && !searchMode) armDeadline();
        }
        if (!planned || direct && !exactContact(contacts, ids[next])) {
          rechecking = direct;
          const pending = lookupUnknown(contacts);
          if (pending) {
            await pending;
            if (finished) return;
            if (signal.aborted || !isCurrentVideo()) {
              cancel();
              return;
            }
            currentPanel = findSharePanel();
            if (!currentPanel) return;
            panel = currentPanel;
            panel.setAttribute(OWNED_ATTRIBUTE, "");
            if (searchMode) {
              const target2 = account(ids[planned ? next : searchIndex]);
              if (!target2 || search.prepare(panel, target2.nickname) !== "ready") return;
            }
            contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
            if (contacts.some((contact) => contact.secUid && !identify(contact) && !requestedIds.has(contact.secUid))) return;
          }
        }
        if (!planned) {
          contactsFound || (contactsFound = contacts.length > 0);
          identitiesFound || (identitiesFound = contacts.some(identify));
          if (searchMode) {
            const id = ids[searchIndex];
            const match = exactContact(contacts, id);
            if (!match?.sendButton) return;
            if ([...discovered.values()].some((contact) => contact.key === match.key || match.userId && contact.userId === match.userId)) {
              finish({ status: "failed", message: `搜索结果的账号身份冲突，无法核对抖音号 ${id}，未发送给任何账号。` });
              return;
            }
            discovered.set(id, match);
            if (match.secUid) verifiedIds.set(match.secUid, id);
            searchIndex++;
            if (searchIndex === ids.length) {
              planned = ids.map((account2) => discovered.get(account2));
              direct = true;
            }
            return;
          }
          const visibleMatches = ids.map((id) => exactContact(contacts, id));
          for (const [index, id] of ids.entries()) {
            const match = visibleMatches[index];
            const previous = discovered.get(id);
            const associatedId = match?.secUid ? verifiedIds.get(match.secUid) : void 0;
            if (associatedId && associatedId !== id) {
              ambiguous.add(associatedId);
              discovered.delete(associatedId);
              ambiguous.add(id);
              discovered.delete(id);
            }
            if (!match && contacts.some((contact) => identify(contact) === id) || match && previous && match.secUid !== previous.secUid) {
              ambiguous.add(id);
              discovered.delete(id);
            }
            if (match?.sendButton && !ambiguous.has(id)) {
              discovered.set(id, match);
              if (match.secUid) verifiedIds.set(match.secUid, id);
            }
          }
          const matches = visibleMatches.every(Boolean) && !ambiguous.size ? visibleMatches : ids.map((id) => discovered.get(id));
          missing = ids.filter((_, index) => !matches[index]);
          if (missing.length) {
            if (cursor.advance(panel, -1) && !searchingList) {
              searchingList = true;
              armDeadline();
            }
            return;
          }
          planned = matches;
          direct = planned.every((contact) => contact.sendButton !== null);
          if (!direct && planned.some((contact) => contact.sendButton)) {
            finish({ status: "failed", message: "分享面板结构不一致，已停止发送。请使用原版分享按钮核对好友列表。" });
            return;
          }
          if (!direct) {
            const unexpected = contacts.some((contact) => !planned.includes(contact) && contact.element.matches('[aria-selected="true"],[aria-pressed="true"]'));
            if (unexpected) {
              finish({ status: "failed", message: "分享面板还选中了其他好友，已停止自动发送。" });
              return;
            }
            for (const contact of planned) {
              if (!contact.element.matches('[aria-selected="true"],[aria-pressed="true"]')) contact.element.click();
            }
            contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
          } else {
            for (const [index, contact] of planned.entries()) {
              if (contact.secUid) verifiedIds.set(contact.secUid, ids[index]);
            }
          }
        }
        if (finished || signal.aborted || !isCurrentVideo()) {
          cancel();
          return;
        }
        if (!direct && !planned.every((target2) => contacts.some(
          (contact) => contact.key === target2.key && contact.douyinId === target2.douyinId && (contact.douyinId !== null || contact.secUid === target2.secUid)
        ))) {
          finish({ status: "failed", message: "分享面板刷新后无法再次核对已选好友身份，已停止发送。" });
          return;
        }
        const target = direct ? exactContact(contacts, ids[next]) : void 0;
        rechecking = direct && !target;
        if (rechecking) {
          if (!searchMode) cursor.advance(panel, next);
          return;
        }
        if (searchMode && target?.key !== planned[next].key) {
          finish({ status: "failed", message: `搜索结果身份发生变化，无法核对抖音号 ${ids[next]}，已停止发送（已提交 ${submitted}/${ids.length} 个账号）。` });
          return;
        }
        if (searchMode && (!target || !exactContact(contacts, ids[next]))) {
          finish({ status: "failed", message: `搜索结果身份发生变化，无法核对抖音号 ${ids[next]}，已停止发送（已提交 ${submitted}/${ids.length} 个账号）。` });
          return;
        }
        const send = direct ? target?.sendButton : panel.querySelector('[data-e2e="share-friend-send"],.xu0OjnsQ,[data-e2e="share-send"]');
        if (!send || !send.isConnected || !panel.contains(send) || send.matches(":disabled,[aria-disabled='true']")) return;
        if (direct && hasSharedLabel(send)) {
          confirmAccount(ids[next]);
          next++;
          armDeadline();
          return;
        }
        snapshot();
        currentSend = send;
        submitted += direct ? 1 : ids.length;
        next++;
        waiting = true;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          waiting = false;
          armDeadline();
          processPanel();
        }, SEND_ACK_TIMEOUT_MS);
        send.click();
        const feedback = acknowledgement();
        if (feedback) await advance();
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
        openSharePanel(share);
        processPanel();
      } catch {
        finish({ status: "failed", message: "无法打开原生分享面板，请稍后重试。" });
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
      .notice{position:fixed;left:16px;bottom:72px;z-index:2147483646;width:340px;max-width:calc(100vw - 32px);padding:12px 14px;border:1px solid #50515c;border-radius:10px;background:#24252f;color:#fff;box-shadow:0 3px 16px #0006}
      .notice p{margin:0 0 8px;color:inherit}
      .notice button{padding:4px 9px;margin-right:6px}
    </style>
    <div class="drawer"><button class="launcher" type="button" aria-label="四连设置" aria-haspopup="dialog" aria-expanded="false" aria-controls="settings-dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4l1 3 3 1 3 3-2 3 2 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 2-3-2-3 3-3 3-1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8" fill-rule="evenodd"/></svg>
    </button></div>
    <div class="notice" hidden>
      <p role="status" aria-live="polite"></p>
      <button class="cancel-share" type="button" hidden>取消分享</button>
      <button class="open-settings" type="button">设置</button>
      <button class="dismiss" type="button" aria-label="关闭提示">关闭</button>
    </div>
    <div class="overlay" hidden>
      <form id="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title">四连设置</h2>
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
      previousFocus = root.activeElement ?? document.activeElement;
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
      const ids = [...new Set(inputs().map((input) => input.value.trim().replace(/^@/, "").toLowerCase()).filter(Boolean))];
      if (ids.some((id) => !/^[\w.-]{2,30}$/.test(id))) {
        feedback.textContent = "抖音号需为 2–30 位字母、数字、下划线、点或短横线，请检查后保存。";
        return;
      }
      try {
        window.localStorage.setItem(SETTINGS_KEY, ids.join("\n"));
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
  var countedActions = ["like", "favorite", "share"];
  var completedVideos = /* @__PURE__ */ new WeakSet();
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
      showShareNotice("正在后台匹配自动分享好友…", () => controller.abort());
      let result;
      try {
        result = currentActions.share ? await autoShare(
          currentActions.share,
          readShareIds(),
          controller.signal,
          () => isSameVideo(findActions(document)?.like, originalVideo),
          () => findActions(document)?.share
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
      attributeFilter: ["aria-hidden", "aria-label", "class", "data-e2e", "hidden", "style", "title"]
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
