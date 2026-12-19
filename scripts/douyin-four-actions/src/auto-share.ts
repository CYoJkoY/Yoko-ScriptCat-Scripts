import { findRecentContacts, hasSharedLabel, type RecentContact } from "./recent-share";
import { findSharePanel, openSharePanel, PANEL_SELECTOR } from "./share-panel";
import { ShareListCursor } from "./share-list";
import { findShareSearch, lookupShareAccount, ShareContactSearch, type ShareAccount, type ShareLookup } from "./share-search";

const PENDING_CLASS = "yoko-douyin-background-share";
const OWNED_ATTRIBUTE = "data-yoko-background-share";
const POLL_INTERVAL_MS = 150;
const SEND_SETTLE_MS = 220;
const TARGET_TIMEOUT_MS = 10_000;
const LIST_PATIENCE_MS = 15_000;
const NICKNAME_PATIENCE_MS = 1800;
const LOOKUP_REASONS: Record<Exclude<ShareLookup["status"], "resolved">, string> = {
  ambiguous: "搜索结果身份不唯一",
  blocked: "账号搜索被抖音拦截，请完成页面验证后重试",
  empty: "账号搜索没有返回该抖音号",
  unavailable: "账号搜索请求失败",
};

export interface ShareResult {
  readonly status: "sent" | "submitted" | "failed" | "cancelled" | "skipped";
  readonly message: string;
  readonly recipients?: readonly {
    readonly douyinId: string;
    readonly status: "sent" | "submitted" | "failed" | "cancelled";
    readonly reason?: string;
  }[];
}

function installBackgroundStyle(): void {
  if (document.getElementById(`${PENDING_CLASS}-style`)) return;
  const style = document.createElement("style");
  style.id = `${PENDING_CLASS}-style`;
  style.textContent = `html.${PENDING_CLASS} ${PANEL_SELECTOR},html.${PENDING_CLASS} ${PANEL_SELECTOR} *,[${OWNED_ATTRIBUTE}],[${OWNED_ATTRIBUTE}] *{visibility:hidden!important;pointer-events:none!important}`;
  document.head.append(style);
  const reveal = (event: Event): void => {
    if (document.documentElement.classList.contains(PENDING_CLASS)) return;
    if (!(event.target instanceof Element) || !event.target.closest('[data-e2e="video-player-share"]')) return;
    for (const panel of document.querySelectorAll(`[${OWNED_ATTRIBUTE}]`)) panel.removeAttribute(OWNED_ATTRIBUTE);
  };
  document.addEventListener("pointerover", reveal, true);
  document.addEventListener("click", reveal, true);
}

function dismissPanel(panel: HTMLElement, share: HTMLElement): void {
  const close = [...panel.querySelectorAll<HTMLElement>('button,[role="button"],[aria-label],[title]')]
    .find((element) => /^(关闭|取消|close)$/i.test(
      (element.getAttribute("aria-label") ?? element.getAttribute("title") ?? element.textContent ?? "").trim(),
    ));
  close?.click();
  panel.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
  share.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
}

function matchesTarget(contact: RecentContact, id: string, target: ShareAccount | undefined, verifiedIds: Map<string, string>): boolean {
  if (contact.identityConflict) return false;
  if (!target) return contact.douyinId === id || Boolean(contact.secUid && verifiedIds.get(contact.secUid) === id);
  const stableFields = [
    [target.userId, contact.userId],
    [target.secUid, contact.secUid],
    [target.douyinId, contact.douyinId],
  ] as const;
  const presentFields = stableFields.filter(([expected, actual]) => expected && actual);
  if (presentFields.some(([expected, actual]) => expected !== actual)) return false;
  return presentFields.length > 0;
}

function exactContact(
  contacts: readonly RecentContact[],
  id: string,
  target: ShareAccount | undefined,
  verifiedIds: Map<string, string>,
  verifiedUserIds: Map<string, string>,
): RecentContact | undefined {
  const matches = contacts.filter((contact) => matchesTarget(contact, id, target, verifiedIds));
  if (matches.length !== 1) return undefined;
  const match = matches[0];
  if ((match.secUid && verifiedIds.has(match.secUid) && verifiedIds.get(match.secUid) !== id)
    || (match.userId && verifiedUserIds.has(match.userId) && verifiedUserIds.get(match.userId) !== id)) return undefined;
  if (match.secUid && contacts.some((contact) => contact !== match && contact.secUid === match.secUid)) return undefined;
  if (match.userId && contacts.some((contact) => contact !== match && contact.userId === match.userId)) return undefined;
  return match;
}

export function autoShare(
  share: HTMLElement,
  configuredIds: readonly string[],
  signal: AbortSignal,
  isCurrentVideo: () => boolean,
  currentShare: () => HTMLElement | undefined = () => share,
): Promise<ShareResult> {
  const ids = [...new Set(configuredIds)];
  if (!ids.length) return Promise.resolve({ status: "skipped", message: "尚未设置自动分享抖音号，可通过左下角齿轮配置。" });
  if (signal.aborted) return Promise.resolve({ status: "cancelled", message: "已取消自动分享。" });
  if (findSharePanel()) return Promise.resolve({ status: "failed", message: "请先关闭现有分享面板，再重试四连。" });
  installBackgroundStyle();

  return new Promise((resolve) => {
    const lookup = new AbortController();
    const resolvedAccounts = new Map<string, ShareAccount>();
    const accountRequests = new Map<string, Promise<ShareAccount | null>>();
    const lookupReasons = new Map<string, string>();
    const verifiedIds = new Map<string, string>();
    const verifiedUserIds = new Map<string, string>();
    const confirmedIds = new Set<string>();
    const submittedIds = new Set<string>();
    const failedIds = new Map<string, string>();
    const initialStatuses = new Map<HTMLElement, string | null>();
    const cursor = new ShareListCursor();
    const search = new ShareContactSearch();
    const observer = new MutationObserver(processPanel);
    const poll = window.setInterval(processPanel, POLL_INTERVAL_MS);
    let panel: HTMLElement | null = null;
    let currentSend: HTMLElement | null = null;
    let lastSentId: string | null = null;
    let next = 0;
    let submitted = 0;
    let waiting = false;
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

    function accountFor(id: string): Promise<ShareAccount | null> {
      const existing = accountRequests.get(id);
      if (existing) return existing;
      const request = lookupShareAccount(id, lookup.signal).then((result) => {
        if (result.status === "resolved") {
          resolvedAccounts.set(id, result.account);
          lookupReasons.delete(id);
          return result.account;
        }
        lookupReasons.set(id, LOOKUP_REASONS[result.status]);
        return null;
      });
      accountRequests.set(id, request);
      return request;
    }

    function snapshot(): void {
      initialStatuses.clear();
      for (const element of document.querySelectorAll<HTMLElement>('[role="status"],[role="alert"]')) initialStatuses.set(element, element.textContent);
    }

    function clearTimers(): void {
      window.clearTimeout(deadlineTimer);
      window.clearTimeout(settleTimer);
      deadlineTimer = 0;
      settleTimer = 0;
    }

    function failureText(): string {
      if (!failedIds.size) return "";
      return `；未发送：${[...failedIds.entries()].map(([id, reason]) => `${id}（${reason}）`).join("、")}`;
    }

    function submittedResult(): ShareResult {
      return {
        status: submitted ? "submitted" : "failed",
        message: `已逐个提交自动分享（${submitted}/${ids.length} 个账号）${failureText()}，请在抖音消息中核对发送结果。`,
      };
    }

    function finish(result: ShareResult): void {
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
      panel ??= findSharePanel();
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
            ...(reason ? { reason } : {}),
          };
        }) });
      }
    }

    function finishSummary(): void {
      if (failedIds.size === 0 && confirmedIds.size === ids.length) {
        finish({ status: "sent", message: `抖音已确认分享成功：${ids.join("、")}。` });
      } else if (submitted === 0 || (confirmedIds.size === 0 && failedIds.size === ids.length)) {
        finish({ status: "failed", message: `自动分享未成功${failureText()}。` });
      } else {
        finish(submittedResult());
      }
    }

    function recordFailure(id: string, reason: string): void {
      if (!confirmedIds.has(id)) failedIds.set(id, reason);
    }

    function armDeadline(): void {
      window.clearTimeout(deadlineTimer);
      if (finished || next >= ids.length) return;
      deadlineTimer = window.setTimeout(() => {
        if (waiting || finished) return;
        const id = ids[next];
        recordFailure(id, resolvedAccounts.has(id) ? "分享面板中未找到唯一好友"
          : `无法解析该抖音号（${lookupReasons.get(id) ?? "尚未返回搜索结果"}），且面板中无唯一身份匹配`);
        next++;
        targetStage = "";
        void Promise.resolve().then(processPanel);
      }, searchMode ? TARGET_TIMEOUT_MS : LIST_PATIENCE_MS);
    }

    function beginTarget(id: string): void {
      if (targetStage === id) return;
      targetStage = id;
      queryStartedAt = 0;
      searchAll = false;
      armDeadline();
    }

    function confirm(id: string): void {
      failedIds.delete(id);
      confirmedIds.add(id);
    }

    function acknowledgement(): "success" | "failure" | null {
      const feedback = [...document.querySelectorAll<HTMLElement>('[role="status"],[role="alert"]')]
        .filter((element) => initialStatuses.get(element) !== element.textContent)
        .map((element) => element.textContent ?? "");
      if (feedback.some((text) => /发送失败|分享失败/.test(text))) return "failure";
      if (feedback.some((text) => /发送成功|分享成功|已发送/.test(text))) return "success";
      if (currentSend && hasSharedLabel(currentSend)) return "success";
      if (!lastSentId) return null;
      const livePanel = findSharePanel();
      const liveContact = livePanel
        ? exactContact(findRecentContacts(livePanel, Number.MAX_SAFE_INTEGER), lastSentId, resolvedAccounts.get(lastSentId), verifiedIds, verifiedUserIds)
        : undefined;
      return liveContact && hasSharedLabel(liveContact.sendButton) ? "success" : null;
    }

    function settleSend(): void {
      if (finished || !waiting) return;
      waiting = false;
      const result = acknowledgement();
      if (lastSentId && result === "success") confirm(lastSentId);
      if (lastSentId && result === "failure") recordFailure(lastSentId, "抖音拒绝发送");
      currentSend = null;
      lastSentId = null;
      if (next >= ids.length) {
        finishSummary();
        return;
      }
      armDeadline();
      processPanel();
    }

    function skipCurrent(reason: string): void {
      const id = ids[next];
      recordFailure(id, reason);
      next++;
      targetStage = "";
      window.clearTimeout(deadlineTimer);
      if (next >= ids.length) finishSummary();
      else {
        armDeadline();
        void Promise.resolve().then(processPanel);
      }
    }

    function cancel(): void {
      finish(submitted ? submittedResult() : { status: "cancelled", message: "已取消自动分享。" });
    }

    function onNavigation(event: KeyboardEvent): void {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Escape"].includes(event.key)) cancel();
    }

    async function selectTarget(currentPanel: HTMLElement, id: string): Promise<RecentContact | undefined> {
      let contacts = findRecentContacts(currentPanel, Number.MAX_SAFE_INTEGER);
      let target = exactContact(contacts, id, resolvedAccounts.get(id), verifiedIds, verifiedUserIds);
      if (target) return target;
      const account = resolvedAccounts.get(id) ?? await accountFor(id);
      if (finished || signal.aborted || !isCurrentVideo()) return undefined;
      if (findSharePanel() !== currentPanel) return undefined;
      contacts = findRecentContacts(currentPanel, Number.MAX_SAFE_INTEGER);
      target = exactContact(contacts, id, account ?? undefined, verifiedIds, verifiedUserIds);
      if (target) return target;
      if (!searchMode) return undefined;
      const query = searchAll ? "" : account?.nickname ?? id;
      const state = search.prepare(currentPanel, query);
      if (state === "changed") queryStartedAt = Date.now();
      if (state !== "ready") return undefined;
      contacts = findRecentContacts(currentPanel, Number.MAX_SAFE_INTEGER);
      target = exactContact(contacts, id, account ?? undefined, verifiedIds, verifiedUserIds);
      if (target) return target;
      if (!searchAll && Date.now() - queryStartedAt >= NICKNAME_PATIENCE_MS) {
        searchAll = true;
        search.prepare(currentPanel, "");
      }
      return undefined;
    }

    function sendTarget(currentPanel: HTMLElement, id: string): boolean {
      const refreshed = exactContact(findRecentContacts(currentPanel, Number.MAX_SAFE_INTEGER), id, resolvedAccounts.get(id), verifiedIds, verifiedUserIds);
      if (!refreshed) {
        recordFailure(id, "发送前好友身份发生变化");
        next++;
        return false;
      }
      if (refreshed.sendButton?.matches(":disabled,[aria-disabled='true']")) return false;
      if (refreshed.sendButton && hasSharedLabel(refreshed.sendButton)) {
        if (refreshed.secUid) verifiedIds.set(refreshed.secUid, id);
        if (refreshed.userId) verifiedUserIds.set(refreshed.userId, id);
        confirm(id);
        next++;
        targetStage = "";
        return false;
      }
      if (!refreshed.sendButton && !refreshed.element.matches('[aria-selected="true"],[aria-pressed="true"]')) refreshed.element.click();
      if (!refreshed.sendButton) {
        const selection = exactContact(findRecentContacts(currentPanel, Number.MAX_SAFE_INTEGER), id, resolvedAccounts.get(id), verifiedIds, verifiedUserIds);
        const selected = currentPanel.querySelectorAll('[aria-selected="true"],[aria-pressed="true"]');
        if (!selection || selected.length !== 1 || selected[0] !== selection.element) return false;
      }
      const send = refreshed.sendButton
        ?? currentPanel.querySelector<HTMLElement>('[data-e2e="share-send"]');
      if (!send || !send.isConnected || !currentPanel.contains(send) || send.matches(":disabled,[aria-disabled='true']")) return false;
      if (refreshed.secUid) verifiedIds.set(refreshed.secUid, id);
      if (refreshed.userId) verifiedUserIds.set(refreshed.userId, id);
      snapshot();
      currentSend = send;
      lastSentId = id;
      submitted++;
      submittedIds.add(id);
      next++;
      waiting = true;
      window.clearTimeout(deadlineTimer);
      settleTimer = window.setTimeout(settleSend, SEND_SETTLE_MS);
      send.click();
      return true;
    }

    async function advance(): Promise<void> {
      if (finished || waiting) return;
      if (signal.aborted || !isCurrentVideo()) { cancel(); return; }
      if (next >= ids.length) { finishSummary(); return; }
      const id = ids[next];
      let currentPanel = findSharePanel();
      if (!currentPanel) {
        if (reopenAttempts < 3 && Date.now() >= reopenAt) {
          reopenAttempts++;
          reopenAt = Date.now() + 700;
          openSharePanel(currentShare() ?? share);
          currentPanel = findSharePanel();
        }
        if (!currentPanel) { beginTarget(id); return; }
      } else {
        reopenAttempts = 0;
      }
      panel = currentPanel;
      panel.setAttribute(OWNED_ATTRIBUTE, "");
      searchMode ||= Boolean(findShareSearch(panel));
      beginTarget(id);
      const target = await selectTarget(panel, id);
      if (signal.aborted || !isCurrentVideo()) { cancel(); return; }
      if (finished || waiting || id !== ids[next]) return;
      if (!target) {
        if (!searchMode || searchAll) cursor.advance(panel, next);
        return;
      }
      sendTarget(panel, id);
      if (!waiting && next >= ids.length) finishSummary();
    }

    function processPanel(): void {
      if (finished || processing) return;
      processing = true;
      void advance().catch(() => {
        if (next < ids.length) skipCurrent("无法操作原生分享面板");
        else finishSummary();
      }).finally(() => { processing = false; });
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
