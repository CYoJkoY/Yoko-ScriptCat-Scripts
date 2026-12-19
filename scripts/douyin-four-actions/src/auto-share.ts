import { findRecentContacts } from "./recent-share";

const PANEL_SELECTOR = '[data-e2e="video-share-container"]';
const PENDING_CLASS = "yoko-douyin-background-share";
const OWNED_ATTRIBUTE = "data-yoko-background-share";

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
  ids: readonly string[],
  signal: AbortSignal,
  isCurrentVideo: () => boolean,
): Promise<ShareResult> {
  if (!ids.length) return Promise.resolve({ status: "skipped", message: "尚未设置自动分享抖音号，可通过左下角「四连设置」配置。" });
  if (signal.aborted) return Promise.resolve({ status: "cancelled", message: "已取消自动分享。" });
  if (document.querySelector(PANEL_SELECTOR)) {
    return Promise.resolve({ status: "failed", message: "请先通过原生分享按钮关闭现有分享面板，再重试四连。" });
  }
  installBackgroundStyle();
  return new Promise((resolve) => {
    let panel: HTMLElement | null = null;
    let finished = false;
    let submitted = false;
    let selected = false;
    const initialStatuses = new Map([...document.querySelectorAll<HTMLElement>('[role="status"],[role="alert"]')]
      .map((element) => [element, element.textContent]));
    const observer = new MutationObserver(processPanel);
    let timer = window.setTimeout(() => finish({
      status: "failed", message: "自动分享超时：未能匹配全部抖音号或找到可用发送按钮，请检查四连设置。",
    }), 8000);
    function finish(result: ShareResult): void {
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
      panel ??= document.querySelector<HTMLElement>(PANEL_SELECTOR);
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
    function cancel(): void {
      finish(submitted
        ? { status: "submitted", message: "已提交发送，无法撤回；请在抖音消息中核对结果。" }
        : { status: "cancelled", message: "已取消自动分享。" });
    }
    function onNavigation(event: KeyboardEvent): void {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Escape"].includes(event.key)) cancel();
    }
    function processPanel(): void {
      try {
        advance();
      } catch {
        finish(submitted
          ? { status: "submitted", message: "已提交发送，请在抖音消息中核对结果。" }
          : { status: "failed", message: "无法操作原生分享面板，请稍后重试。" });
      }
    }
    function advance(): void {
      if (finished) return;
      if (!isCurrentVideo()) { cancel(); return; }
      if (submitted) {
        const feedback = [...document.querySelectorAll<HTMLElement>('[role="status"],[role="alert"]')]
          .filter((element) => initialStatuses.get(element) !== element.textContent)
          .map((element) => element.textContent ?? "");
        if (feedback.some((text) => /发送失败|分享失败/.test(text))) {
          finish({ status: "failed", message: "抖音提示发送失败，请稍后重试。" });
        } else if (feedback.some((text) => /发送成功|分享成功|已发送/.test(text))) {
          finish({ status: "sent", message: `抖音已确认分享成功：${ids.join("、")}。` });
        }
        return;
      }
      const currentPanel = document.querySelector<HTMLElement>(PANEL_SELECTOR);
      if (panel && currentPanel !== panel) { cancel(); return; }
      if (!currentPanel) return;
      panel = currentPanel;
      panel.setAttribute(OWNED_ATTRIBUTE, "");
      if (!selected) {
        const contacts = findRecentContacts(panel, Number.MAX_SAFE_INTEGER);
        const matches = ids.map((id) => contacts.find((contact) => contact.douyinId === id));
        if (matches.some((contact) => !contact)) return;
        selected = true;
        for (const id of ids) {
          if (finished || signal.aborted || !isCurrentVideo()) { cancel(); return; }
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
      const send = panel.querySelector<HTMLElement>('[data-e2e="share-friend-send"],.xu0OjnsQ,[data-e2e="share-send"]');
      if (!send || send.matches(":disabled,[aria-disabled='true']")) return;
      for (const element of document.querySelectorAll<HTMLElement>('[role="status"],[role="alert"]')) {
        initialStatuses.set(element, element.textContent);
      }
      submitted = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => finish({ status: "submitted", message: "已提交自动分享，请在抖音消息中核对发送结果。" }), 3000);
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
