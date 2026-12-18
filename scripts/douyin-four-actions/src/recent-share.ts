export interface RecentContact {
  readonly key: string;
  readonly douyinId: string | null;
  readonly element: HTMLElement;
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
  const explicitId = text.match(/(?:抖音号\s*[:：]\s*|@)([\w.-]{2,30})/i)?.[1];
  return explicitId?.toLowerCase() ?? null;
}

/**
 * Read the contacts the native share panel already renders, in display order.
 * It only selects existing controls: nothing is sent to a contact without a click.
 */
export function findRecentContacts(root: ParentNode, limit = 6): RecentContact[] {
  const contacts: RecentContact[] = [];
  const seen = new Set<string>();
  const sharePanel = root instanceof Document
    ? root.querySelector<HTMLElement>('[data-e2e="video-share-container"]')
    : root;
  if (!sharePanel) return contacts;
  for (const element of sharePanel.querySelectorAll<HTMLElement>(CONTACT_SELECTOR)) {
    if (element.closest("[data-yoko-recent-friends]")) continue;
    const hasAvatar = element.querySelector("img,[class*='avatar'],[class*='Avatar']") !== null;
    if (!hasAvatar) continue;
    const label = contactLabel(element);
    const key = label || element.outerHTML.slice(0, 160);
    if (!key || SKIP_LABEL.test(label) || seen.has(key)) continue;
    seen.add(key);
    contacts.push({ key, douyinId: contactDouyinId(element), element });
    if (contacts.length === limit) break;
  }
  return contacts;
}
