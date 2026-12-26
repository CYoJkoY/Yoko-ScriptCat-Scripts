import { findRecentContacts, hasSharedLabel, readContact, type RecentContact } from "./recent-share";
import { findSharePanel, openSharePanel, PANEL_SELECTOR } from "./share-panel";
import { ShareListCursor } from "./share-list";
import { NATIVE_NOTICE_SELECTOR } from "./share-settings";
import { findShareSearch, lookupShareAccount, ShareContactSearch, type ShareAccount, type ShareLookup } from "./share-search";

const PENDING_CLASS = "yoko-douyin-background-share";
const OWNED_ATTRIBUTE = "data-yoko-background-share";
const FEEDBACK_SELECTOR = `${NATIVE_NOTICE_SELECTOR},[data-yoko-native-notice]`;
const POLL_INTERVAL_MS = 150;
const SEND_SETTLE_MS = 220;
const RECEIPT_TIMEOUT_MS = 1500;
const MAX_LOOKUPS = 6;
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
  style.textContent = `html.${PENDING_CLASS} ${PANEL_SELECTOR},html.${PENDING_CLASS} ${PANEL_SELECTOR} *,html.${PENDING_CLASS} [role="dialog"],html.${PENDING_CLASS} [role="dialog"] *,[${OWNED_ATTRIBUTE}],[${OWNED_ATTRIBUTE}] *{visibility:hidden!important;opacity:0!important;pointer-events:none!important}`;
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
    const accountRequests = new Set<string>();
    const lookupReasons = new Map<string, string>();
    const verifiedIds = new Map<string, string>();
    const verifiedUserIds = new Map<string, string>();
    const confirmedIds = new Set<string>();
    const submittedIds = new Set<string>();
    const failedIds = new Map<string, string>();
    const initialStatuses = new Map<HTMLElement, string | null>();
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
    let panel: HTMLElement | null = null;
    const pending = new Set(ids);
    const batch = new Map<string, HTMLElement>();
    let ambiguousFailure = false;
    let activeLookups = 0;
    let waiting = false;
    let extending = false;
    let receipt: "success" | "failure" | null = null;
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

    function accountFor(id: string): void {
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

    function snapshot(): void {
      initialStatuses.clear();
      for (const element of document.querySelectorAll<HTMLElement>(FEEDBACK_SELECTOR)) initialStatuses.set(element, element.textContent);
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
      const submitted = submittedIds.size;
      return {
        status: submitted ? "submitted" : "failed",
        message: `已提交自动分享（${submitted}/${ids.length} 个账号）${failureText()}${ambiguousFailure ? "；抖音提示发送失败，未指明好友" : ""}，请在抖音消息中核对发送结果。`,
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
            ...(reason ? { reason } : {}),
          };
        }) });
      }
    }

    function finishSummary(): void {
      if (!ambiguousFailure && failedIds.size === 0 && confirmedIds.size === ids.length) {
        finish({ status: "sent", message: `抖音已确认分享成功：${ids.join("、")}。` });
      } else if (!submittedIds.size || failedIds.size === ids.length) {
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
      if (finished || !pending.size) return;
      deadlineTimer = window.setTimeout(() => {
        if (waiting || finished) return;
        const id = targetStage;
        recordFailure(id, resolvedAccounts.has(id) ? "分享面板中未找到唯一好友"
          : `无法解析该抖音号（${lookupReasons.get(id) ?? "尚未返回搜索结果"}），且面板中无唯一身份匹配`);
        pending.delete(id);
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

    function acknowledgement(elements: Iterable<HTMLElement>): "success" | "failure" | null {
      let success = false;
      for (const element of elements) {
        const text = element.textContent?.trim() ?? "";
        if (!text || initialStatuses.get(element) === element.textContent) continue;
        if (/发送失败|分享失败/.test(text)) return "failure";
        if (/^(?:发送成功|分享成功|已发送)[！!。]?$/.test(text)) success = true;
      }
      return success ? "success" : null;
    }

    function receiptFromChanges(records: MutationRecord[]) {
      const changed = new Set<HTMLElement>();
      for (const record of records) {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        const feedback = target?.closest<HTMLElement>(FEEDBACK_SELECTOR);
        if (feedback) changed.add(feedback);
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches(FEEDBACK_SELECTOR)) changed.add(node);
          for (const child of node.querySelectorAll<HTMLElement>(FEEDBACK_SELECTOR)) changed.add(child);
        }
      }
      return acknowledgement(changed);
    }

    function observeReceipts(records: MutationRecord[]): void {
      const result = receiptFromChanges(records);
      if (result && receipt !== "failure") receipt = result;
      if (extending && (result || records.some((record) => panel?.contains(record.target)))) settleSend();
    }

    function settleSend(expired = false): void {
      if (finished || !waiting) return;
      const result = receipt ?? acknowledgement(document.querySelectorAll<HTMLElement>(FEEDBACK_SELECTOR));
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
        if ((batch.size === 1 && result === "success") || hasSharedLabel(contact?.sendButton ?? null)
          || (!button.isConnected && hasSharedLabel(button))) confirm(id);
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

    function skipCurrent(reason: string): void {
      const id = pending.values().next().value;
      if (!id) return finishSummary();
      recordFailure(id, reason);
      pending.delete(id);
      targetStage = "";
      window.clearTimeout(deadlineTimer);
      if (!pending.size) finishSummary();
      else void Promise.resolve().then(processPanel);
    }

    function cancel(): void {
      finish(submittedIds.size ? submittedResult() : { status: "cancelled", message: "已取消自动分享。" });
    }

    function onNavigation(event: KeyboardEvent): void {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Escape"].includes(event.key)) cancel();
    }

    function filterTarget(currentPanel: HTMLElement, id: string): void {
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

    function sendTarget(currentPanel: HTMLElement, id: string, refreshed: RecentContact): void {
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
      const send = refreshed.sendButton
        ?? currentPanel.querySelector<HTMLElement>('[data-e2e="share-send"]');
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
    function advance(): void {
      if (finished || waiting) return;
      if (signal.aborted || !isCurrentVideo()) { cancel(); return; }
      const id = pending.values().next().value;
      if (!id) { finishSummary(); return; }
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
      if (!panel.hasAttribute(OWNED_ATTRIBUTE)) panel.setAttribute(OWNED_ATTRIBUTE, "");
      searchMode ||= Boolean(findShareSearch(panel));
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
      if (!isCurrentVideo()) { cancel(); return; }
      if (batch.size) {
        waiting = true;
        window.clearTimeout(deadlineTimer);
        targetStage = "";
        settleTimer = window.setTimeout(settleSend, SEND_SETTLE_MS);
        return;
      }
      if (!pending.size) return finishSummary();
      if (!pending.has(id)) { beginTarget(pending.values().next().value!); return; }
      if (!resolvedAccounts.has(id) && !lookupReasons.has(id)) return;
      if (searchMode) filterTarget(panel, id);
      if (!searchMode || searchAll) cursor.advance(panel, ids.indexOf(id));
    }

    function processPanel(): void {
      if (finished || processing) return;
      processing = true;
      try { advance(); }
      catch { skipCurrent("无法操作原生分享面板"); }
      finally { processing = false; }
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
