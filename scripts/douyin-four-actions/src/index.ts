import { parseCount } from "./count";
import { findRecentContacts } from "./recent-share";

const BUTTON_CLASS = "yoko-douyin-four-actions";
const ACTIVE_CLASS = `${BUTTON_CLASS}--active`;
const RECENT_ATTRIBUTE = "data-yoko-recent-friends";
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
  return normalize([
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.dataset["e2e"],
    element.dataset["testid"],
    element.textContent,
  ].filter(Boolean).join(" "));
}

function matchesAction(element: HTMLElement, action: ActionName): boolean {
  const label = labelOf(element);
  if (!label || label.length > 48) return false;
  if (action === "like" && /dislike|unlike|不喜欢/.test(label)) return false;
  return LABELS[action].some((term) => label.includes(normalize(term)));
}

function findActions(root: ParentNode): ActionElements | null {
  const matches = {} as Partial<Record<ActionName, HTMLElement>>;
  const douyinActions: Record<ActionName, string> = {
    like: '[data-e2e="video-player-digg"]',
    recommend: '[data-e2e="video-player-recommend"]',
    favorite: '[data-e2e="video-player-collect"]',
    share: '[data-e2e="video-player-share"]',
  };
  for (const action of actionNames) {
    const element = root.querySelector<HTMLElement>(douyinActions[action]);
    if (element) matches[action] = element;
  }

  const candidates = root.querySelectorAll<HTMLElement>(
    'button,[role="button"],[data-e2e],[aria-label],[title]',
  );
  for (const element of candidates) {
    if (element.closest(`.${BUTTON_CLASS}`)) continue;
    for (const action of actionNames) {
      if (matches[action] === undefined && matchesAction(element, action)) {
        matches[action] = element;
      }
    }
  }

  const like = matches.like;
  if (!like) return null;

  const actionBar = like.parentElement?.parentElement;
  if (actionBar) {
    for (const action of actionNames) {
      const element = matches[action];
      if (element && !actionBar.contains(element)) delete matches[action];
    }
  }
  return matches as ActionElements;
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
  const label = labelOf(element);
  if (LABELS[action].some((term) => term.startsWith("已") && label.includes(normalize(term)))) {
    return true;
  }
  return /(?:^|[-_\s])(active|selected|liked|collected)(?:$|[-_\s])/i.test(element.className)
    || element.dataset["state"] === "active";
}

function createIcon(): SVGSVGElement {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("class", `${BUTTON_CLASS}__icon`);
  const path = document.createElementNS(namespace, "path");
  path.setAttribute("d", "M12 21s-8.5-5.2-8.5-11.1A4.9 4.9 0 0 1 12 7.2a4.9 4.9 0 0 1 8.5 2.7C20.5 15.8 12 21 12 21Z");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.8");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  icon.append(path);
  return icon;
}

function styleButton(): void {
  if (document.getElementById(`${BUTTON_CLASS}-style`)) return;
  const style = document.createElement("style");
  style.id = `${BUTTON_CLASS}-style`;
  style.textContent = `
    .${BUTTON_CLASS}{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:0;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}
    .${BUTTON_CLASS}__icon{display:block;width:28px;height:28px;overflow:visible}
    .${BUTTON_CLASS}__count{font-size:12px;line-height:16px;white-space:nowrap}
    .${BUTTON_CLASS}--active{color:#fe2c55}
    .${BUTTON_CLASS}--active .${BUTTON_CLASS}__icon path{fill:currentColor}
    .${BUTTON_CLASS}:focus-visible{outline:2px solid currentColor;outline-offset:3px;border-radius:4px}
    .${BUTTON_CLASS}-recent{position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:6px;max-width:min(92vw,560px);padding:10px;border-radius:14px;background:#161823;color:#fff;box-shadow:0 8px 28px #0008;font:13px/1.4 system-ui,sans-serif}
    .${BUTTON_CLASS}-recent__title{flex-basis:100%;margin:0 2px 2px;color:#ffffffb3;font-size:12px}
    .${BUTTON_CLASS}-recent__friend{max-width:140px;padding:6px 10px;border:0;border-radius:999px;background:#ffffff1a;color:inherit;font:inherit;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .${BUTTON_CLASS}-recent__friend:hover,.${BUTTON_CLASS}-recent__friend:focus-visible{background:#fe2c55}
  `;
  (document.head ?? document.documentElement).append(style);
}

function shareWithRecentFriend(share: HTMLElement): void {
  share.click();
  let tries = 0;
  const timer = window.setInterval(() => {
    tries += 1;
    const strip = document.querySelector<HTMLElement>(`[${RECENT_ATTRIBUTE}]`);
    const contacts = findRecentContacts(document);
    if (strip !== null && contacts.length > 0) {
      window.clearInterval(timer);
      return;
    }
    if (tries > 30) {
      window.clearInterval(timer);
      strip?.remove();
      return;
    }
    if (strip !== null || contacts.length === 0) return;
    const panel = document.createElement("div");
    panel.className = `${BUTTON_CLASS}-recent`;
    panel.setAttribute(RECENT_ATTRIBUTE, "");
    const title = document.createElement("p");
    title.className = `${BUTTON_CLASS}-recent__title`;
    title.textContent = "最近好友 · 直接分享";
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
    document.body.append(panel);
    window.clearInterval(timer);
    const close = (): void => {
      if (panel.isConnected) panel.remove();
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (!panel.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
  }, 200);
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
  const formatted = count.toLocaleString("zh-CN");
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
    for (const action of actionNames) {
      const element = currentActions[action];
      if (!element) continue;
      if (action === "share") {
        shareWithRecentFriend(element);
      } else if (!isActive(element, action)) {
        element.click();
      }
    }
    completedVideos.add(videoRoot);
    button.classList.add(ACTIVE_CLASS);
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
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start, { once: true });
} else {
  start();
}

export { findActions, installFor };

