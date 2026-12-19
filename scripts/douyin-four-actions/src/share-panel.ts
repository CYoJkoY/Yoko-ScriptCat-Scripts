import { findShareSearch } from "./share-search";

export const PANEL_SELECTOR = '[data-e2e="video-share-container"]';

function available(element: HTMLElement): boolean {
  return !element.closest('[hidden],[aria-hidden="true"]') && getComputedStyle(element).display !== "none";
}

export function findSharePanel(): HTMLElement | null {
  for (const title of document.querySelectorAll<HTMLElement>("div,span,p,h2,h3")) {
    if (title.children.length || title.textContent?.trim() !== "分享给朋友" || !available(title)) continue;
    let ancestor: HTMLElement | null = title.parentElement;
    let fallback: HTMLElement | null = null;
    for (let depth = 0; ancestor && ancestor !== document.body && depth < 10; depth++, ancestor = ancestor.parentElement) {
      if (!available(ancestor)) break;
      const bounds = ancestor.getBoundingClientRect();
      if (bounds.width > 600) break;
      if (bounds.width > 250 && bounds.height > 100) {
        fallback ??= ancestor;
        if (findShareSearch(ancestor)) return ancestor;
      }
    }
    if (fallback) return fallback;
  }
  return [...document.querySelectorAll<HTMLElement>(PANEL_SELECTOR)].find((element) =>
    available(element) && (element.children.length > 0 || Boolean(element.textContent?.trim())),
  ) ?? null;
}

export function openSharePanel(share: HTMLElement): void {
  const target = share.querySelector<HTMLElement>('[data-e2e="video-share-icon-container"]') ?? share;
  const bounds = target.getBoundingClientRect();
  const init = { bubbles: true, relatedTarget: document.body, clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 };
  if (typeof PointerEvent !== "undefined") target.dispatchEvent(new PointerEvent("pointerover", { ...init, pointerType: "mouse" }));
  target.dispatchEvent(new MouseEvent("mouseover", init));
  target.dispatchEvent(new MouseEvent("mouseenter", { ...init, bubbles: false }));
  if (!findSharePanel()) share.click();
}
