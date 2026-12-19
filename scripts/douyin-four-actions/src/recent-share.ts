import { findSharePanel } from "./share-panel";

export interface RecentContact {
  readonly key: string;
  readonly douyinId: string | null;
  readonly element: HTMLElement;
  readonly identityConflict?: boolean;
  readonly nickname: string;
  readonly secUid: string | null;
  readonly sendButton: HTMLElement | null;
  readonly userId: string | null;
}

const SKIP_LABEL = /^(更多|展开|收起|取消|关闭|搜索|全部|返回|发送|分享|完成|上一步)$/;
const CONTACT_SELECTOR = 'button,[role="button"],[role="option"],[tabindex],a[href]';

function contactLabel(element: HTMLElement): string {
  const labels = [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.querySelector<HTMLElement>("img")?.getAttribute("alt"),
    element.textContent,
  ];
  return labels.map((label) => label?.replace(/\s+/g, " ").trim() ?? "").find(Boolean) ?? "";
}

function contactDouyinId(element: HTMLElement): string | null {
  const dataId = element.getAttribute("data-douyin-id");
  if (dataId && /^[\w.-]{2,30}$/.test(dataId)) return dataId.toLowerCase();
  const text = [
    element.textContent,
    element.querySelector<HTMLElement>("a[href]")?.getAttribute("href"),
  ].filter(Boolean).join(" ");
  const explicitId = text.match(/抖音号\s*[:：]\s*([\w.-]{2,30})/i)?.[1];
  return explicitId?.toLowerCase() ?? null;
}

function contactNickname(element: HTMLElement): string {
  const own = [...element.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent?.trim() ?? "")
    .find(Boolean);
  const nested = [...element.querySelectorAll<HTMLElement>("span,div,p")]
    .filter((node) => !node.children.length && !node.closest("button,[role='button']"))
    .map((node) => node.textContent?.trim() ?? "")
    .find((value) => value && !SKIP_LABEL.test(value) && !/^\d[\d,.]*\s*(?:万|亿|千|k|m)?$/i.test(value));
  return own ?? nested ?? element.querySelector("img")?.getAttribute("alt")?.trim() ?? "";
}

function contactUserId(element: HTMLElement): string | null {
  const owner = element.matches("[data-userid]") ? element : element.querySelector<HTMLElement>("[data-userid]");
  return owner?.getAttribute("data-userid")?.trim() || null;
}

interface UserIdentity { douyinId: string | null; identityConflict?: boolean; secUid: string | null }

function identityFromProps(value: unknown, depth = 0): UserIdentity | null {
  if (!value || typeof value !== "object" || depth > 3) return null;
  const record = value as Record<string, unknown>;
  const uniqueId = record["unique_id"] ?? record["uniqueId"];
  const shortId = record["short_id"] ?? record["shortId"];
  const secUid = record["sec_uid"] ?? record["secUid"];
  const account = typeof uniqueId === "string" && uniqueId ? uniqueId : shortId;
  if (typeof secUid === "string" && secUid) {
    return { secUid, douyinId: typeof account === "string" && /^[\w.-]{2,30}$/.test(account) ? account.toLowerCase() : null };
  }
  const nestedUsers = Object.values(record).filter((entry) => entry && typeof entry === "object"
    && ("sec_uid" in entry || "secUid" in entry));
  if (nestedUsers.length === 1) return identityFromProps(nestedUsers[0], depth + 1);
  if (nestedUsers.length > 1) return null;
  for (const key of ["user", "userInfo", "user_info", "contact", "friend", "data", "item", "info", "profile"]) {
    const identity = identityFromProps(record[key], depth + 1);
    if (identity) return identity;
  }
  return null;
}

function contactIdentity(row: HTMLElement): UserIdentity {
  let secUid: string | null = null;
  const profile = row.matches('a[href*="/user/"]') ? row : row.querySelector<HTMLAnchorElement>('a[href*="/user/"]');
  if (profile) {
    const url = new URL(profile.getAttribute("href")!, location.href);
    if (url.origin === location.origin) secUid = url.pathname.match(/^\/user\/([^/]+)\/?$/)?.[1] ?? null;
  }
  for (const element of [row, ...row.querySelectorAll<HTMLElement>("*")]) {
    const properties = element as unknown as Record<string, unknown>;
    const propsKey = Object.getOwnPropertyNames(element).find((key) => key.startsWith("__reactProps$"));
    const direct = propsKey ? identityFromProps(properties[propsKey]) : null;
    if (direct) return checkedIdentity(row, direct, secUid);
    const fiberKey = Object.getOwnPropertyNames(element).find((key) => key.startsWith("__reactFiber$"));
    let fiber = fiberKey ? properties[fiberKey] as Record<string, unknown> | null : null;
    for (let depth = 0; fiber && depth < 12; depth++, fiber = fiber["return"] as Record<string, unknown> | null) {
      if (fiber["stateNode"] instanceof Element && !row.contains(fiber["stateNode"])) break;
      const identity = identityFromProps(fiber["memoizedProps"]);
      if (identity) return checkedIdentity(row, identity, secUid);
    }
  }
  return { douyinId: contactDouyinId(row), secUid };
}

function checkedIdentity(row: HTMLElement, identity: UserIdentity, profileSecUid: string | null): UserIdentity {
  const explicit = contactDouyinId(row);
  if ((explicit && identity.douyinId && explicit !== identity.douyinId)
    || (profileSecUid && identity.secUid && profileSecUid !== identity.secUid)) {
    return { douyinId: null, identityConflict: true, secUid: null };
  }
  return { douyinId: explicit ?? identity.douyinId, secUid: identity.secUid };
}

export function hasSharedLabel(element: HTMLElement | null): boolean {
  return /^(已分享|已发送|捎句话)$/.test(element?.textContent?.trim() ?? "");
}

function rowSend(row: HTMLElement): HTMLElement | null {
  return [...row.querySelectorAll<HTMLElement>('button,[role="button"],div,span')].find((element) =>
    /^(分享|发送|已分享|已发送|捎句话)$/.test(element.textContent?.trim() ?? "") && (element.matches('button,[role="button"]') || !element.children.length),
  ) ?? null;
}

/**
 * Read the contacts the native share panel already renders, in display order.
 * It only selects existing controls: nothing is sent to a contact without a click.
 */
export function findRecentContacts(root: ParentNode, limit = 6): RecentContact[] {
  const contacts: RecentContact[] = [];
  const seen = new Set<string>();
  const sharePanel = root instanceof Document
    ? findSharePanel()
    : root;
  if (!sharePanel) return contacts;
  const candidates = new Set<HTMLElement>();
  for (const avatar of sharePanel.querySelectorAll<HTMLElement>("img,[class*='avatar'],[class*='Avatar']")) {
    for (let row = avatar.parentElement, depth = 0; row && row !== sharePanel && depth < 6; row = row.parentElement, depth++) {
      if (row.querySelectorAll("img").length > 1) break;
      if (rowSend(row)) { candidates.add(row); break; }
    }
  }
  for (const control of sharePanel.querySelectorAll<HTMLElement>(CONTACT_SELECTOR)) {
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
      key, ...identity, element, nickname: contactNickname(element),
      sendButton: rowSend(element), userId: contactUserId(element),
    });
    if (contacts.length === limit) break;
  }
  return contacts;
}

export async function resolveContactId(contact: RecentContact, signal: AbortSignal): Promise<string | null> {
  if (contact.douyinId) return contact.douyinId;
  if (!contact.secUid) return null;
  const url = new URL("/aweme/v1/web/user/profile/other/", location.origin);
  url.search = new URLSearchParams({ device_platform: "webapp", aid: "6383", sec_user_id: contact.secUid }).toString();
  try {
    const response = await fetch(url, { credentials: "same-origin", signal });
    if (!response.ok) return null;
    const data = await response.json() as { status_code?: number; user?: Record<string, unknown> };
    const user = data.user;
    if (data.status_code !== 0 || user?.["sec_uid"] !== contact.secUid) return null;
    const account = user["unique_id"] || user["short_id"];
    return typeof account === "string" && /^[\w.-]{2,30}$/.test(account) ? account.toLowerCase() : null;
  } catch {
    return null;
  }
}
