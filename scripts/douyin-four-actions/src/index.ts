import { formatCount, parseCount } from "./count";
import { autoShare } from "./auto-share";
import { ensureShareSettings, readShareIds, showShareNotice } from "./share-settings";
import { SCRIPT_VERSION } from "../version";

const BUTTON_CLASS = "yoko-douyin-four-actions";
const ACTIVE_CLASS = `${BUTTON_CLASS}--active`;
const LABELS = {
  like: ["点赞", "已点赞", "like", "liked"],
  recommend: ["推荐", "已推荐", "recommend"],
  favorite: ["收藏", "已收藏", "favorite", "favourite", "collect", "collected"],
  share: ["分享", "share"],
} as const;

type ActionName = keyof typeof LABELS;
type ActionElements = Partial<Record<ActionName, HTMLElement>> & { like: HTMLElement };

const actionNames = Object.keys(LABELS) as ActionName[];
const countedActions = ["like", "favorite", "share"] as const;
const COMPLETION_PREFIX = "yoko-douyin-four-actions-completed:";
const COMPLETION_LIMIT = 1000;
const temporaryVideos = new Set<Element | string>();
const buttonVideos = new WeakMap<HTMLButtonElement, Element | string>();
let sharing: AbortController | null = null;
const ACTIVE_VIDEO_SELECTOR = '[data-e2e="feed-active-video"], [data-e2e="sliderVideo"]';
const COUNT_SELECTOR = '[data-e2e*="count" i],[class*="count" i]';
const HIDDEN_SELECTOR = '[hidden],[aria-hidden="true"],[style*="display: none"],[style*="visibility: hidden"]';

export function isSameVideo(currentLike: HTMLElement | undefined, originalVideo: Element | null): boolean {
  if (!currentLike) return false;
  if (!originalVideo) return false;
  return currentLike.closest(ACTIVE_VIDEO_SELECTOR) === originalVideo;
}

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
  return [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.textContent,
  ].some((label) => {
    if (!label || RECOMMEND_EXCLUDE.test(label)) return false;
    return /^(?:(?:已)?推荐|recommend)(?:[\s:：]*\d[\d,.]*(?:\s*[万亿千km])?)?$/i.test(label.trim());
  });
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
        if (matches[action] === undefined && (action === "recommend" ? isRecommendControl(element) : matchesAction(element, action))) {
          matches[action] = element;
        }
      }
    }
    if (matches.recommend === undefined && candidate.activeVideo) {
      const recommendation = candidate.activeVideo.querySelector<HTMLElement>(douyinActions.recommend) ?? [
        ...candidate.activeVideo.querySelectorAll<HTMLElement>(
          'button,[role="button"],[data-e2e],[aria-label],[title]',
        ),
      ].filter((element) => !element.closest(HIDDEN_SELECTOR) && isRecommendControl(element)).at(-1);
      if (recommendation) matches.recommend = recommendation;
    }
    if (matches.like) return matches as ActionElements;
  }
  return null;
}

function labeledCount(text: string, action: ActionName): number | null {
  const label = new RegExp(`^(?:${[...LABELS[action]].sort((left, right) => right.length - left.length).join("|")})[\\s:：]*`, "i");
  return parseCount(text.trim().replace(label, ""));
}

function uniqueCount(values: readonly (number | null)[]): number | null {
  const counts = new Set(values.filter((value) => value !== null));
  return counts.size === 1 ? counts.values().next().value ?? null : null;
}

function countFor(element: HTMLElement, action: ActionName, boundary: Element | null): number | null {
  if (element.closest(HIDDEN_SELECTOR)) return null;
  const read = (node: Element): number | null => labeledCount(node.textContent ?? "", action);
  const visible = (node: Element): boolean => !node.closest(HIDDEN_SELECTOR);
  const explicit = uniqueCount([...element.querySelectorAll(COUNT_SELECTOR)].filter(visible).map(read));
  if (explicit !== null) return explicit;
  const own = labeledCount(element.getAttribute("aria-label") ?? "", action)
    ?? uniqueCount([read(element), ...[...element.querySelectorAll("span,div")].filter(visible).map(read)]);
  if (own !== null) return own;
  const wrapper = element.parentElement;
  if (!wrapper || wrapper === boundary || !boundary?.contains(wrapper)) return null;
  return uniqueCount([...wrapper.children].filter((node) => node !== element && visible(node)
    && !node.matches('button,[role="button"],a') && !node.querySelector('button,[role="button"],a')).map(read));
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
    .${BUTTON_CLASS}__count{font-size:14px;font-weight:700;line-height:18px;white-space:nowrap}
    .${BUTTON_CLASS}--active{color:#fff;filter:brightness(1.2)}
    .${BUTTON_CLASS}--active .${BUTTON_CLASS}__icon{filter:drop-shadow(0 0 4px #fff)}
    .${BUTTON_CLASS}--partial{color:#ffd76e}
    .${BUTTON_CLASS}--partial .${BUTTON_CLASS}__icon{opacity:.65;filter:none}
    .${BUTTON_CLASS}:focus-visible{outline:2px solid #fff;outline-offset:3px;border-radius:4px}
  `;
  (document.head ?? document.documentElement).append(style);
}

function nearestVideoRoot(element: HTMLElement): Element {
  return element.closest<HTMLElement>(ACTIVE_VIDEO_SELECTOR) ?? element.parentElement?.closest<HTMLElement>(
    '[data-e2e*="video"],[data-e2e*="Video"],article,[class*="video-info"],[class*="VideoInfo"]',
  ) ?? element.parentElement ?? element;
}

function playbackIdentity(source: string): string {
  let url: URL;
  try {
    url = new URL(source, document.baseURI);
  } catch {
    return `source:${source}`;
  }
  if (!["http:", "https:"].includes(url.protocol)) return `source:${source}`;
  const videoId = url.searchParams.get("aweme_id") || url.searchParams.get("item_id")
    || url.searchParams.get("video_id") || url.searchParams.get("vid");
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

function videoIdentity(element: HTMLElement): Element | string {
  const root = nearestVideoRoot(element);
  const video = root.querySelector<HTMLVideoElement>("video");
  for (const attribute of ["data-aweme-id", "data-video-id", "data-item-id", "data-vid"]) {
    const value = root.getAttribute(attribute) || video?.getAttribute(attribute)
      || root.querySelector(`[${attribute}]`)?.getAttribute(attribute);
    if (value) return `video:${value}`;
  }
  const source = video?.getAttribute("src") || video?.querySelector("source")?.getAttribute("src") || video?.currentSrc;
  const playback = source ? playbackIdentity(source) : null;
  if (playback?.startsWith("video:")) return playback;
  const url = new URL(location.href);
  const id = url.searchParams.get("modal_id")
    ?? url.searchParams.get("aweme_id")
    ?? url.searchParams.get("video_id")
    ?? url.pathname.match(/\/video\/(\d+)/)?.[1];
  if (id) return `video:${id}`;
  return playback ?? root;
}

function trimCompletions(storage: Storage): void {
  if (storage.length <= COMPLETION_LIMIT) return;
  const records: { key: string; time: number }[] = [];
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

function isCompleted(video: Element | string): boolean {
  if (temporaryVideos.has(video)) return true;
  if (typeof video !== "string" || video.startsWith("source:")) return false;
  try {
    return Number(window.localStorage.getItem(COMPLETION_PREFIX + video)) > 0;
  } catch {
    return false;
  }
}

function persistCompletedVideo(video: Element | string): void {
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

function rememberTemporary(video: Element | string): void {
  temporaryVideos.delete(video);
  temporaryVideos.add(video);
  const oldest = temporaryVideos.values().next();
  if (temporaryVideos.size > COMPLETION_LIMIT && !oldest.done) temporaryVideos.delete(oldest.value);
}

function markCompleted(button: HTMLButtonElement): void {
  button.classList.remove(`${BUTTON_CLASS}--partial`);
  button.classList.add(ACTIVE_CLASS);
  button.title = "已执行点赞、P键推荐、收藏；抖音已确认分享成功";
  button.setAttribute("aria-label", button.title);
}

function updateCount(button: HTMLButtonElement, actions: ActionElements): void {
  const counts = countedActions.map((action) => {
    const element = actions[action];
    return element ? countFor(element, action, button.parentElement) : null;
  });
  const countElement = button.querySelector<HTMLElement>(`.${BUTTON_CLASS}__count`);
  const formatted = counts.every((count) => count !== null) ? formatCount(Math.min(...counts)) : "—";
  if (countElement && countElement.textContent !== formatted) {
    countElement.textContent = formatted;
    countElement.title = formatted === "—" ? "抖音未显示完整的点赞、收藏、分享计数" : `点赞、收藏、分享的最小计数：${formatted}`;
  }
}

function installFor(actions: ActionElements): void {
  ensureShareSettings();
  const like = actions.like;
  const likeWrapper = like.parentElement;
  const actionBar = likeWrapper?.parentElement;
  if (!likeWrapper || !actionBar) return;
  const existing = actionBar.querySelector<HTMLButtonElement>(`.${BUTTON_CLASS}`);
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
      result = currentActions.share
        ? await autoShare(currentActions.share, readShareIds(), controller.signal,
          () => {
            const currentLike = findActions(document)?.like;
            return isSameVideo(currentLike, originalVideo) && !!currentLike && videoIdentity(currentLike) === currentVideo;
          }, () => findActions(document)?.share)
        : { status: "failed", message: "未找到当前视频的分享按钮，请稍后重试。" };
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
      buttonConnected: button.isConnected,
    });
    if (recommendTriggered && result.status === "sent") {
      persistCompletedVideo(currentVideo);
      showShareNotice("四连成功", undefined, 1500);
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

function scan(): void {
  ensureShareSettings();
  const actions = findActions(document);
  if (actions) installFor(actions);
}

function start(): void {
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
    attributeFilter: ["aria-hidden", "aria-label", "class", "data-e2e", "hidden", "style", "title", "src", "data-aweme-id", "data-video-id", "data-item-id", "data-vid"],
  });
  window.addEventListener("popstate", scan);
  document.addEventListener("loadedmetadata", scan, true);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start, { once: true });
} else {
  start();
}

export { findActions, installFor };

