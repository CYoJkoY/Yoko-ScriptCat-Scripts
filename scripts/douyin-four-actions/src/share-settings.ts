import { SCRIPT_VERSION } from "../version";

const SETTINGS_KEY = "yoko-douyin-four-actions-share-ids";
const HOST_ID = "yoko-douyin-four-actions-settings";
const NATIVE_NOTICE_STYLE_ID = "yoko-douyin-native-notice-style";
export const NATIVE_NOTICE_SELECTOR = '[role="status"],[role="alert"],[class*="toast" i],[data-e2e*="toast" i]';
let noticeTimer = 0;
let noticeCheckTimer = 0;
let nativeNoticeObserver: MutationObserver | undefined;
let fallbackNoticeTimer = 0;
let fallbackNotice: HTMLElement | undefined;

const nativeNoticePattern = /^(?:收藏成功|已收藏|取消收藏成功|分享成功|已分享|分享失败|发送成功|发送失败)(?:[！!。]|$)/;

function hideNativeNotice(element: HTMLElement, allowLeafFallback = false): void {
  const text = element.textContent?.trim() ?? "";
  if (!text || text.length > 80 || !nativeNoticePattern.test(text)) return;
  let target: HTMLElement | null = null;
  let ancestor: HTMLElement | null = element;
  for (let depth = 0; ancestor && ancestor !== document.body && depth < 7; depth++, ancestor = ancestor.parentElement) {
    const semanticToast = ancestor.matches(NATIVE_NOTICE_SELECTOR);
    const bounds = ancestor.getBoundingClientRect();
    const positionedToast = ["fixed", "absolute"].includes(getComputedStyle(ancestor).position)
      && bounds.width >= 80 && bounds.width <= 600 && bounds.height >= 20 && bounds.height <= 160;
    if (semanticToast || positionedToast) target = ancestor;
  }
  if (!target && allowLeafFallback && element.children.length === 0 && element !== document.body) target = element;
  if (!target) return;
  if (target.hasAttribute("data-yoko-native-notice")) return;
  target.setAttribute("data-yoko-native-notice", "");
}

function installNativeNoticeStyle(): void {
  if (document.getElementById(NATIVE_NOTICE_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = NATIVE_NOTICE_STYLE_ID;
  style.textContent = '[data-yoko-native-notice]{visibility:hidden!important;opacity:0!important;pointer-events:none!important}';
  (document.head ?? document.documentElement).append(style);
}

function observeNativeNotices(): void {
  if (nativeNoticeObserver || !document.body) return;
  installNativeNoticeStyle();
  nativeNoticeObserver = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData" && record.target.parentElement) hideNativeNotice(record.target.parentElement);
      if (record.type === "childList" && record.target instanceof HTMLElement) hideNativeNotice(record.target);
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        hideNativeNotice(node, true);
        for (const child of node.querySelectorAll<HTMLElement>(NATIVE_NOTICE_SELECTOR)) {
          hideNativeNotice(child);
        }
      }
    }
  });
  nativeNoticeObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}

function parseIds(value: string): string[] {
  return [...new Set(value.split(/[\s,，;；]+/)
    .map((id) => id.replace(/^@/, "").trim().toLowerCase()).filter(Boolean))];
}

export function readShareIds(): string[] {
  try {
    return parseIds(window.localStorage.getItem(SETTINGS_KEY) ?? "")
      .filter((id) => /^[\w.-]{2,30}$/.test(id));
  } catch {
    return [];
  }
}

export function ensureShareSettings(): ShadowRoot | HTMLElement {
  const existing = document.getElementById(HOST_ID);
  if (existing) return existing.shadowRoot ?? existing;
  const host = document.createElement("div");
  host.id = HOST_ID;
  let root: ShadowRoot | HTMLElement;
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
  const launcher = root.querySelector<HTMLButtonElement>(".launcher")!;
  const overlay = root.querySelector<HTMLElement>(".overlay")!;
  const form = root.querySelector<HTMLFormElement>("form")!;
  const recipients = root.querySelector<HTMLElement>(".recipients")!;
  const inputs = (): HTMLInputElement[] => [...recipients.querySelectorAll<HTMLInputElement>("input")];
  const addRow = (value = ""): HTMLInputElement => {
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
  const feedback = root.querySelector<HTMLElement>(".feedback")!;
  let previousFocus: HTMLElement | null = null;
  const close = (): void => {
    overlay.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    if (previousFocus?.isConnected) previousFocus.focus();
    else launcher.focus();
  };
  const open = (): void => {
    if (!overlay.hidden) return;
    previousFocus = (focusRoot.activeElement ?? document.activeElement) as HTMLElement | null;
    recipients.replaceChildren();
    const ids = readShareIds();
    for (const id of ids.length ? ids : [""]) addRow(id);
    feedback.textContent = "";
    overlay.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    inputs()[0].focus();
  };
  root.querySelector(".add-id")!.addEventListener("click", () => addRow().focus());
  launcher.addEventListener("click", open);
  root.querySelector(".open-settings")!.addEventListener("click", open);
  root.querySelector(".cancel-settings")!.addEventListener("click", close);
  const notice = root.querySelector<HTMLElement>(".notice")!;
  if (root !== host && typeof notice.showPopover === "function") notice.setAttribute("popover", "manual");
  notice.addEventListener("toggle", () => {
    if (notice.classList.contains("visible") && notice.hasAttribute("popover") && !notice.matches(":popover-open")) {
      notice.removeAttribute("popover");
    }
  });
  root.querySelector(".dismiss")!.addEventListener("click", () => hideShareNotice(notice));
  overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
  overlay.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      const controls = [...form.querySelectorAll<HTMLElement>("input,button")];
      const destination = event.shiftKey ? controls.at(-1)! : controls[0];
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

function hideShareNotice(notice: HTMLElement): void {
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

function openShareNotice(notice: HTMLElement): void {
  if (!notice.hasAttribute("popover")) return;
  try {
    if (notice.matches(":popover-open")) return;
    notice.showPopover();
    if (!notice.matches(":popover-open")) notice.removeAttribute("popover");
  } catch {
    notice.removeAttribute("popover");
  }
}

function presentNotice(message: string, cancel?: () => void): HTMLElement {
  const root = ensureShareSettings();
  const notice = root.querySelector<HTMLElement>(".notice")!;
  const status = root.querySelector<HTMLElement>(".notice [role='status']")!;
  if (status.textContent !== message) status.textContent = message;
  const cancelButton = root.querySelector<HTMLButtonElement>(".cancel-share")!;
  cancelButton.hidden = cancel === undefined;
  cancelButton.onclick = cancel ?? null;
  openShareNotice(notice);
  notice.classList.add("visible");
  notice.setAttribute("aria-hidden", "false");
  return notice;
}

function visibleAtTopRight(notice: HTMLElement): boolean {
  const rect = notice.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.top < 0 || rect.top > 32 || Math.abs(innerWidth - rect.right) > 32) return false;
  if (notice.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false;
  const hit = document.elementFromPoint(rect.left + 12, rect.top + 12);
  return hit?.id === HOST_ID || notice.contains(hit);
}

export function showShareNotice(message: string, cancel?: () => void, duration = 0): void {
  window.clearTimeout(noticeTimer);
  window.clearTimeout(noticeCheckTimer);
  window.clearTimeout(fallbackNoticeTimer);
  fallbackNotice?.remove();
  fallbackNotice = undefined;
  const deadline = duration ? Date.now() + duration : 0;
  let notice: HTMLElement | undefined;
  const fallback = (error: unknown): void => {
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
    if (duration) noticeTimer = window.setTimeout(() => { if (notice) hideShareNotice(notice); }, duration);
  } catch (error) {
    fallback(error);
  }
}

function showFallbackNotice(message: string, cancel: (() => void) | undefined, deadline: number, error: unknown): void {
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
          if (fallbackNotice === notice) fallbackNotice = undefined;
        }, 240);
      }, Math.max(0, deadline - Date.now()));
    }
  } catch (fallbackError) {
    console.error("[Douyin Four Actions] 独立成功提示也无法显示。", fallbackError);
  }
}
