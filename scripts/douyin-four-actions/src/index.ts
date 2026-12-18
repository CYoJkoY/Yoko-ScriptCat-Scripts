import { formatCount, parseCount } from "./count";
import { findRecentContacts } from "./recent-share";

const BUTTON_CLASS = "yoko-douyin-four-actions";
const ACTIVE_CLASS = `${BUTTON_CLASS}--active`;
const RECENT_ATTRIBUTE = "data-yoko-recent-friends";
const SHARE_SETTINGS_KEY = "yoko-douyin-four-actions-share-ids";
const LABELS = {
  like: ["点赞", "已点赞", "like", "liked"],
  recommend: ["推荐", "已推荐", "recommend"],
  favorite: ["收藏", "已收藏", "favorite", "favourite", "collect", "collected"],
  share: ["分享", "share"],
} as const;

type ActionName = keyof typeof LABELS;
type ActionElements = Partial<Record<ActionName, HTMLElement>> & { like: HTMLElement };

const actionNames = Object.keys(LABELS) as ActionName[];
const completedVideos = new WeakSet<Element>();

function normalize(value: string): string {
  return value.replace(/[\s·:：]/g, "").toLowerCase();
}

function labelOf(element: HTMLElement): string {
  return [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.dataset["e2e"],
    element.dataset["testid"],
    element.textContent,
  ].filter(Boolean).join(" ");
}

function matchesAction(element: HTMLElement, action: ActionName): boolean {
  const label = labelOf(element);
  if (!label || label.length > 48) return false;
  if (action === "like" && /dislike|unlike|不喜欢/.test(label)) return false;
  return LABELS[action].some((term) => label.includes(normalize(term)));
}

const RECOMMEND_EXCLUDE = /相关|不感兴趣|减少|举报|推荐给|更多/;

/**
 * A recommend control must be an exact short label on a real control. Related
 * content headings such as "相关推荐" are text, not an action, and clicking
 * them would navigate away instead of recommending the video.
 */
function isRecommendControl(element: HTMLElement): boolean {
  if (element.closest(`.${BUTTON_CLASS}`) || element.closest("a[href]")) return false;
  if (/guide/i.test(element.dataset["e2e"] ?? "")) return false;
  const label = normalize([
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.textContent,
  ].filter(Boolean).join(" "));
  if (!label || label.length > 24 || RECOMMEND_EXCLUDE.test(label)) return false;
  return /^(?:已)?推荐(?:\d[\d.万亿]*)?$/.test(label) || label === "recommend";
}

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement
    && (target.isContentEditable || target.closest("input,textarea,select,[role='textbox']") !== null);
}

function triggerRecommendShortcut(): boolean {
  if (isEditableTarget(document.activeElement)) return false;
  const event = new KeyboardEvent("keydown", {
    key: "p",
    code: "KeyP",
    bubbles: true,
    cancelable: true,
  });
  document.dispatchEvent(event);
  return true;
}

function readShareIds(): string[] {
  try {
    return (window.localStorage.getItem(SHARE_SETTINGS_KEY) ?? "")
      .split(/[\s,，;；]+/)
      .map((id) => id.replace(/^@/, "").trim().toLowerCase())
      .filter((id) => /^[\w.-]{2,30}$/.test(id));
  } catch {
    return [];
  }
}

function writeShareIds(value: string): boolean {
  const ids = [...new Set(value.split(/[\s,，;；]+/)
    .map((id) => id.replace(/^@/, "").trim().toLowerCase())
    .filter((id) => /^[\w.-]{2,30}$/.test(id)))];
  try {
    window.localStorage.setItem(SHARE_SETTINGS_KEY, ids.join(","));
    return true;
  } catch {
    return false;
  }
}

function findActions(root: ParentNode): ActionElements | null {
  const douyinActions: Record<ActionName, string> = {
    like: '[data-e2e="video-player-digg"]',
    recommend: '[data-e2e="video-player-recommend"]',
    favorite: '[data-e2e="video-player-collect"]',
    share: '[data-e2e="video-player-share"]',
  };
  const likeElements = [...root.querySelectorAll<HTMLElement>(douyinActions.like)];
  const candidates = likeElements.map((like) => {
    const actionBar = like.parentElement?.parentElement;
    const activeVideo = like.closest('[data-e2e="feed-active-video"], [data-e2e="sliderVideo"]');
    const hidden = like.closest('[hidden], [aria-hidden="true"], [style*="display: none"], [style*="visibility: hidden"]') !== null;
    return { like, actionBar, activeVideo, hidden };
  }).filter((candidate) => candidate.actionBar && !candidate.hidden)
    .sort((left, right) => Number(right.activeVideo !== null) - Number(left.activeVideo !== null));

  for (const candidate of candidates) {
    const matches = {} as Partial<Record<ActionName, HTMLElement>>;
    matches.like = candidate.like;
    for (const action of actionNames.slice(1)) {
      const element = candidate.actionBar?.querySelector<HTMLElement>(douyinActions[action]);
      if (element) matches[action] = element;
    }
    const fallbackCandidates = candidate.actionBar?.querySelectorAll<HTMLElement>(
      'button,[role="button"],[data-e2e],[aria-label],[title]',
    ) ?? [];
    for (const element of fallbackCandidates) {
      if (element.closest(`.${BUTTON_CLASS}`)) continue;
      for (const action of actionNames.slice(1)) {
        if (matches[action] === undefined && matchesAction(element, action)) {
          matches[action] = element;
        }
      }
    }
    if (matches.recommend === undefined && candidate.activeVideo) {
      const recommendationCandidates = [
        ...candidate.activeVideo.querySelectorAll<HTMLElement>(
          'button,[role="button"],[data-e2e],[aria-label],[title]',
        ),
      ].filter(isRecommendControl);
      const recommendation = recommendationCandidates.at(-1);
      if (recommendation) matches.recommend = recommendation;
    }
    if (matches.like) return matches as ActionElements;
  }
  return null;
}

function countFor(element: HTMLElement): number {
  const explicit = element.querySelector<HTMLElement>(
    '[data-e2e*="count"],[class*="count"],[class*="Count"]',
  );
  const text = explicit?.textContent ?? element.parentElement?.textContent ?? element.textContent ?? "";
  return parseCount(text) ?? 0;
}

function isActive(element: HTMLElement, action: ActionName): boolean {
  if (element.getAttribute("aria-pressed") === "true") return true;
  if (hasActiveState(element)) {
    return true;
  }
  const label = labelOf(element);
  if (LABELS[action].some((term) => term.startsWith("已") && label.includes(normalize(term)))) {
    return true;
  }
  return /(?:^|[-_\s])(active|selected|liked|collected)(?:$|[-_\s])/i.test(element.className)
    || element.dataset["state"] === "active";
}

/** Douyin marks a completed action with data-e2e-state on the control or its child. */
function hasActiveState(element: Element): boolean {
  const isActiveState = (value: string | null): boolean =>
    /^video-player-is-/.test(value ?? "") && !/no-/.test(value ?? "");
  return isActiveState(element.getAttribute("data-e2e-state"))
    || [...element.querySelectorAll("[data-e2e-state]")].some((child) => isActiveState(child.getAttribute("data-e2e-state")));
}

function createIcon(): SVGSVGElement {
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

function styleButton(): void {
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

function shareWithRecentFriend(share: HTMLElement): void {
  share.click();
  let autoShareStarted = false;
  const observer = new MutationObserver(renderRecentContacts);
  const timer = window.setTimeout(() => observer.disconnect(), 10_000);
  function renderRecentContacts(): void {
    const panelRoot = document.querySelector<HTMLElement>('[data-e2e="video-share-container"]');
    if (!panelRoot) return;
    renderShareSettings(panelRoot);
    const contacts = findRecentContacts(panelRoot);
    const configuredIds = readShareIds();
    if (configuredIds.length > 0 && !autoShareStarted && panelRoot.dataset["yokoAutoShareAttempted"] !== "true") {
      const matches = contacts.filter((contact) => contact.douyinId !== null && configuredIds.includes(contact.douyinId));
      if (matches.length > 0) {
        const sharePanel = panelRoot;
        autoShareStarted = true;
        sharePanel.dataset["yokoAutoShareAttempted"] = "true";
        for (const match of matches) match.element.click();
        const sendObserver = new MutationObserver(sendToSelectedContacts);
        const sendTimer = window.setTimeout(() => {
          sendObserver.disconnect();
          const status = sharePanel.querySelector<HTMLElement>(`.${BUTTON_CLASS}-share-settings__status`);
          if (status) status.textContent = "已选择匹配好友，请在抖音原生面板完成发送";
        }, 5000);
        function sendToSelectedContacts(): void {
          const send = sharePanel.querySelector<HTMLElement>(
            '[data-e2e="share-friend-send"],.xu0OjnsQ,[data-e2e="share-send"]',
          );
          if (!send || sharePanel.dataset["yokoShareSent"] === "true") return;
          sharePanel.dataset["yokoShareSent"] = "true";
          sendObserver.disconnect();
          window.clearTimeout(sendTimer);
          send.click();
          const status = sharePanel.querySelector<HTMLElement>(`.${BUTTON_CLASS}-share-settings__status`);
          const ids = matches.map((match) => match.douyinId).join("、");
          if (status) status.textContent = `已向抖音号 ${ids} 发送`;
        }
        sendObserver.observe(panelRoot, { childList: true, subtree: true });
        sendToSelectedContacts();
        return;
      }
      if (contacts.length > 0) {
        const status = panelRoot.querySelector<HTMLElement>(`.${BUTTON_CLASS}-share-settings__status`);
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

function renderShareSettings(panelRoot: HTMLElement): void {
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
    status.textContent = writeShareIds(input.value)
      ? "设置已保存；下次打开分享面板时自动匹配并发送。"
      : "保存失败，请检查浏览器的站点存储设置。";
  });
  panelRoot.prepend(settings);
}

function nearestVideoRoot(element: HTMLElement): Element {
  return element.closest<HTMLElement>(
    '[data-e2e*="video"],[data-e2e*="Video"],article,[class*="video-info"],[class*="VideoInfo"]',
  ) ?? element.parentElement ?? element;
}

function updateCount(button: HTMLButtonElement, actions: ActionElements): void {
  const counts = actionNames
    .map((action) => actions[action])
    .filter((element): element is HTMLElement => element !== undefined)
    .map(countFor);
  const count = counts.length ? Math.min(...counts) : 0;
  const countElement = button.querySelector<HTMLElement>(`.${BUTTON_CLASS}__count`);
  const formatted = formatCount(count);
  if (countElement && countElement.textContent !== formatted) countElement.textContent = formatted;
}

function installFor(actions: ActionElements): void {
  const like = actions.like;
  const likeWrapper = like.parentElement;
  const actionBar = likeWrapper?.parentElement;
  if (!likeWrapper || !actionBar) return;
  const existing = actionBar.querySelector<HTMLButtonElement>(`.${BUTTON_CLASS}`);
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

function scan(): void {
  const actions = findActions(document);
  if (actions) installFor(actions);
}

function start(): void {
  scan();
  const observer = new MutationObserver(scan);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-hidden", "class", "data-e2e", "hidden", "style"],
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start, { once: true });
} else {
  start();
}

export { findActions, installFor };

