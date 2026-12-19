import { findRecentContacts, hasSharedLabel, resolveContactId, type RecentContact } from "./recent-share";
import { findSharePanel, openSharePanel, PANEL_SELECTOR } from "./share-panel";
import { ShareListCursor } from "./share-list";
import { findShareSearch, resolveShareAccount, ShareContactSearch, type ShareAccount } from "./share-search";

const PENDING_CLASS = "yoko-douyin-background-share";
const OWNED_ATTRIBUTE = "data-yoko-background-share";
const POLL_INTERVAL_MS = 250;
const SEND_ACK_TIMEOUT_MS = 250;
const LIST_PATIENCE_MS = 45_000;

export interface ShareResult {
  readonly status: "sent" | "submitted" | "failed" | "cancelled" | "skipped";
  readonly message: string;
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
    const verifiedIds = new Map<string, string>();
    const confirmedIds = new Set<string>();
    const requestedIds = new Set<string>();
    const resolvedAccounts = new Map<string, ShareAccount>();
    const initialStatuses = new Map<HTMLElement, string | null>();
    const discovered = new Map<string, RecentContact>();
    const ambiguous = new Set<string>();
    const cursor = new ShareListCursor();
    const search = new ShareContactSearch();
    let searchMode = false;
    let searchIndex = 0;
    let searchStage = "";
    let panel: HTMLElement | null = null;
    let finished = false;
    let processing = false;
    let submitted = 0;
    let confirmed = 0;
    let waiting = false;
    let planned: RecentContact[] | null = null;
    let direct = false;
    let next = 0;
    let currentSend: HTMLElement | null = null;
    let missing = [...ids];
    let contactsFound = false;
    let identitiesFound = false;
    let rechecking = false;
    let reopenIndex = -1;
    let reopenAttempts = 0;
    let reopenAt = 0;
    let searchingList = false;
    let lastSignature = "";
    let waitLimit = 8000;

    function account(id: string): ShareAccount | undefined {
      return resolvedAccounts.get(id);
    }

    function matchesTarget(contact: RecentContact, id: string): boolean {
      const target = account(id);
      if (!target) return contact.douyinId === id
        || Boolean(contact.secUid && verifiedIds.get(contact.secUid) === id);
      if (contact.identityConflict) return false;
      const stableFields = [
        [target.userId, contact.userId],
        [target.secUid, contact.secUid],
        [target.douyinId, contact.douyinId],
      ] as const;
      const presentFields = stableFields.filter(([expected, actual]) => expected && actual);
      if (presentFields.some(([expected, actual]) => expected !== actual)) return false;
      if (presentFields.length) return true;
      return Boolean(contact.nickname) && contact.nickname === target.nickname;
    }
    const observer = new MutationObserver(processPanel);
    let timer = window.setTimeout(finishWaiting, waitLimit);
    const poll = window.setInterval(processPanel, POLL_INTERVAL_MS);

    function initialFailure(): ShareResult {
      if (searchMode) return {
        status: "failed",
        message: `自动分享失败：原生分享面板搜索抖音号 ${ids[searchIndex]} 后，未找到身份唯一且可分享的好友。请核对抖音号及私信权限，未发送给任何账号。`,
      };
      const message = !panel ? "自动分享失败：原生分享面板未打开。请先悬停原版分享按钮，确认已登录且能看到好友。"
        : !contactsFound ? "自动分享失败：面板中没有可用好友。请先手动向目标好友分享一次，再重试。"
            : !identitiesFound ? "自动分享失败：无法核对好友抖音号，账号资料可能不可用。请确认已登录并先手动分享给该好友。"
              : `自动分享失败：最近分享列表中未找到抖音号 ${missing.join("、")}。请核对账号并先手动向该好友分享一次。`;
      return { status: "failed", message };
    }

    function contactSignature(contacts: readonly RecentContact[]): string {
      return contacts.map((contact) => `${contact.key}:${identify(contact) ?? ""}:${contact.sendButton ? 1 : 0}`).join("|");
    }

    function armDeadline(): void {
      if (finished) return;
      waitLimit = LIST_PATIENCE_MS;
      window.clearTimeout(timer);
      timer = window.setTimeout(finishWaiting, LIST_PATIENCE_MS);
    }

    function identify(contact: RecentContact): string | null {
      if (contact.douyinId) return contact.douyinId;
      const secId = contact.secUid ? verifiedIds.get(contact.secUid) ?? null : null;
      if (secId) return secId;
      return [...resolvedAccounts.keys()].filter((id) => matchesTarget(contact, id)).length === 1
        ? [...resolvedAccounts.keys()].find((id) => matchesTarget(contact, id)) ?? null
        : null;
    }

    function confirmAccount(id: string): void {
      if (confirmedIds.has(id)) return;
      confirmedIds.add(id);
      confirmed++;
    }

    function lookupUnknown(contacts: readonly RecentContact[]): Promise<void[]> | null {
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

    function exactContact(contacts: readonly RecentContact[], id: string): RecentContact | undefined {
      const matches = contacts.filter((contact) => matchesTarget(contact, id));
      if (matches.length !== 1) return undefined;
      const target = matches[0];
      const resolved = account(id);
      if (target.secUid && resolved?.secUid && target.secUid !== resolved.secUid) return undefined;
      if (target.userId && resolved?.userId && target.userId !== resolved.userId) return undefined;
      if (target.douyinId && target.douyinId !== id) return undefined;
      if (target.secUid && contacts.some((contact) => contact !== target && contact.secUid === target.secUid)) return undefined;
      if (target.userId && contacts.some((contact) => contact !== target && contact.userId === target.userId)) return undefined;
      return target;
    }

    function snapshot(): void {
      initialStatuses.clear();
      for (const element of document.querySelectorAll<HTMLElement>('[role="status"],[role="alert"]')) initialStatuses.set(element, element.textContent);
    }
    function finish(result: ShareResult): void {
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
      panel ??= findSharePanel();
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
    function submittedResult(): ShareResult {
      return { status: "submitted", message: `已提交自动分享（${submitted}/${ids.length} 个账号），请在抖音消息中核对发送结果。` };
    }
    function finishWaiting(): void {
      if (!planned) { finish(initialFailure()); return; }
      const waited = Math.round(waitLimit / 1000);
      finish(rechecking ? {
        status: "failed",
        message: `等待分享面板刷新超时：${waited} 秒内没有变化，无法核对抖音号 ${ids[next]}，已停止发送（已提交 ${submitted}/${ids.length} 个账号）。`,
      } : submittedResult());
    }
    function cancel(): void {
      finish(submitted ? submittedResult() : { status: "cancelled", message: "已取消自动分享。" });
    }
    function onNavigation(event: KeyboardEvent): void {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Escape"].includes(event.key)) cancel();
    }
    function processPanel(): void {
      if (finished || processing) return;
      processing = true;
      void advance().catch(() => finish(submitted ? submittedResult() : {
        status: "failed", message: "无法操作原生分享面板，请稍后重试。",
      })).finally(() => { processing = false; });
    }
    function acknowledgement(): "success" | "failure" | null {
      const feedback = [...document.querySelectorAll<HTMLElement>('[role="status"],[role="alert"]')]
        .filter((element) => initialStatuses.get(element) !== element.textContent)
        .map((element) => element.textContent ?? "");
      if (feedback.some((text) => /发送失败|分享失败/.test(text))) return "failure";
      if (feedback.some((text) => /发送成功|分享成功|已发送/.test(text))) return "success";
      if (direct && hasSharedLabel(currentSend)) return "success";
      if (direct && waiting) {
        const livePanel = findSharePanel();
        const liveContact = livePanel ? exactContact(findRecentContacts(livePanel, Number.MAX_SAFE_INTEGER), ids[next - 1]) : undefined;
        if (liveContact?.key === planned?.[next - 1]?.key && hasSharedLabel(liveContact?.sendButton ?? null)) return "success";
      }
      return null;
    }
    async function advance(): Promise<void> {
      if (finished) return;
      if (signal.aborted || !isCurrentVideo()) { cancel(); return; }
      if (waiting) {
        const feedback = acknowledgement();
        if (feedback === "failure") {
          finish({ status: "failed", message: `抖音提示发送失败（已提交 ${submitted}/${ids.length} 个账号），请在消息中核对。` });
          return;
        }
        if (!feedback) return;
        if (direct) confirmAccount(ids[next - 1]);
        else ids.forEach(confirmAccount);
        waiting = false;
        armDeadline();
      }
      if (planned && next === (direct ? ids.length : 1)) {
        finish(confirmed === ids.length
          ? { status: "sent", message: `抖音已确认分享成功：${ids.join("、")}。` }
          : submittedResult());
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
          reopenAt = Date.now() + 1000;
          openSharePanel(trigger);
          currentPanel = findSharePanel();
        }
      }
      if (!currentPanel) { rechecking = direct; return; }
      panel = currentPanel;
      panel.setAttribute(OWNED_ATTRIBUTE, "");
      if (direct && next > 0 && !confirmedIds.has(ids[next - 1])) {
        const previous = exactContact(findRecentContacts(panel, Number.MAX_SAFE_INTEGER), ids[next - 1]);
        if (previous?.key === planned?.[next - 1]?.key && hasSharedLabel(previous?.sendButton ?? null)) confirmAccount(ids[next - 1]);
      }
      searchMode ||= Boolean(findShareSearch(panel));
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
            if (signal.aborted || !isCurrentVideo()) { cancel(); return; }
            if (resolved) resolvedAccounts.set(id, resolved);
            else {
              finish({ status: "failed", message: `自动分享失败：无法在抖音搜索中唯一定位抖音号 ${id}，请核对账号后重试，未发送给任何账号。` });
              return;
            }
          } else return;
        }
        const state = search.prepare(panel, account(id)!.nickname);
        if (state !== "ready") return;
      }
      let contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
      const signature = contactSignature(contacts);
      if (signature !== lastSignature) {
        lastSignature = signature;
        if (planned && rechecking && !searchMode) armDeadline();
      }
      if (!planned || (direct && !exactContact(contacts, ids[next]))) {
        rechecking = direct;
        const pending = lookupUnknown(contacts);
        if (pending) {
          await pending;
          if (finished) return;
          if (signal.aborted || !isCurrentVideo()) { cancel(); return; }
          currentPanel = findSharePanel();
          if (!currentPanel) return;
          panel = currentPanel;
          panel.setAttribute(OWNED_ATTRIBUTE, "");
          if (searchMode) {
            const target = account(ids[planned ? next : searchIndex]);
            if (!target || search.prepare(panel, target.nickname) !== "ready") return;
          }
          contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
          if (contacts.some((contact) => contact.secUid && !identify(contact) && !requestedIds.has(contact.secUid))) return;
        }
      }
      if (!planned) {
        contactsFound ||= contacts.length > 0;
        identitiesFound ||= contacts.some(identify);
        if (searchMode) {
          const id = ids[searchIndex];
          const match = exactContact(contacts, id);
          if (!match?.sendButton) return;
          if ([...discovered.values()].some((contact) => contact.key === match.key || (match.userId && contact.userId === match.userId))) {
            finish({ status: "failed", message: `搜索结果的账号身份冲突，无法核对抖音号 ${id}，未发送给任何账号。` });
            return;
          }
          discovered.set(id, match);
          if (match.secUid) verifiedIds.set(match.secUid, id);
          searchIndex++;
          if (searchIndex === ids.length) {
            planned = ids.map((account) => discovered.get(account)!);
            direct = true;
          }
          return;
        }
        const visibleMatches = ids.map((id) => exactContact(contacts, id));
        for (const [index, id] of ids.entries()) {
          const match = visibleMatches[index];
          const previous = discovered.get(id);
          const associatedId = match?.secUid ? verifiedIds.get(match.secUid) : undefined;
          if (associatedId && associatedId !== id) {
            ambiguous.add(associatedId);
            discovered.delete(associatedId);
            ambiguous.add(id);
            discovered.delete(id);
          }
          if ((!match && contacts.some((contact) => identify(contact) === id))
            || (match && previous && match.secUid !== previous.secUid)) {
            ambiguous.add(id);
            discovered.delete(id);
          }
          if (match?.sendButton && !ambiguous.has(id)) {
            discovered.set(id, match);
            if (match.secUid) verifiedIds.set(match.secUid, id);
          }
        }
        const matches = visibleMatches.every(Boolean) && !ambiguous.size ? visibleMatches
          : ids.map((id) => discovered.get(id));
        missing = ids.filter((_, index) => !matches[index]);
        if (missing.length) {
          if (cursor.advance(panel, -1) && !searchingList) {
            searchingList = true;
            armDeadline();
          }
          return;
        }
        planned = matches as RecentContact[];
        direct = planned.every((contact) => contact.sendButton !== null);
        if (!direct && planned.some((contact) => contact.sendButton)) {
          finish({ status: "failed", message: "分享面板结构不一致，已停止发送。请使用原版分享按钮核对好友列表。" });
          return;
        }
        if (!direct) {
          const unexpected = contacts.some((contact) => !planned!.includes(contact)
            && contact.element.matches('[aria-selected="true"],[aria-pressed="true"]'));
          if (unexpected) { finish({ status: "failed", message: "分享面板还选中了其他好友，已停止自动发送。" }); return; }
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
      if (finished || signal.aborted || !isCurrentVideo()) { cancel(); return; }
      if (!direct && !planned.every((target) => contacts.some((contact) =>
        contact.key === target.key && contact.douyinId === target.douyinId
          && (contact.douyinId !== null || contact.secUid === target.secUid),
      ))) {
        finish({ status: "failed", message: "分享面板刷新后无法再次核对已选好友身份，已停止发送。" });
        return;
      }
      const target = direct ? exactContact(contacts, ids[next]) : undefined;
      rechecking = direct && !target;
      if (rechecking) { if (!searchMode) cursor.advance(panel, next); return; }
      if (searchMode && target?.key !== planned[next].key) {
        finish({ status: "failed", message: `搜索结果身份发生变化，无法核对抖音号 ${ids[next]}，已停止发送（已提交 ${submitted}/${ids.length} 个账号）。` });
        return;
      }
      if (searchMode && (!target || !exactContact(contacts, ids[next]))) {
        finish({ status: "failed", message: `搜索结果身份发生变化，无法核对抖音号 ${ids[next]}，已停止发送（已提交 ${submitted}/${ids.length} 个账号）。` });
        return;
      }
      const send = direct ? target?.sendButton : panel.querySelector<HTMLElement>('[data-e2e="share-friend-send"],.xu0OjnsQ,[data-e2e="share-send"]');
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
