// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const environment = vi.hoisted(() => ({ pathname: "/app/bbs/home", wide1200: true, wide1500: true }));

vi.hoisted(() => {
  Object.defineProperty(window, "location", {
    configurable: true,
    writable: true,
    value: {
      get pathname() { return environment.pathname; },
      set pathname(next: string) { environment.pathname = next; },
      href: "https://www.xiaoheihe.cn/app/bbs/home",
    },
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: (query === "(min-width: 1200px)" && environment.wide1200)
        || (query === "(min-width: 1500px)" && environment.wide1500)
        || (query === "(max-width: 1199px)" && !environment.wide1200),
      media: "",
      onchange: null,
      addListener: (): void => undefined,
      removeListener: (): void => undefined,
      addEventListener: (): void => undefined,
      removeEventListener: (): void => undefined,
      dispatchEvent: (): boolean => true,
    }),
  });
  const memory = new Map<string, string>();
  const storage = {
    get length() { return memory.size; },
    clear(): void { memory.clear(); },
    getItem(key: string): string | null { return memory.get(key) ?? null; },
    key(index: number): string | null { return Array.from(memory.keys())[index] ?? null; },
    removeItem(key: string): void { memory.delete(key); },
    setItem(key: string, value: string): void { memory.set(key, String(value)); },
  };
  for (const name of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(window, name, { configurable: true, value: storage });
    Object.defineProperty(globalThis, name, { configurable: true, value: storage });
  }
});

import { RAIL_ID, watchCommentRail } from "../scripts/heybox-up/src/ui/rail";
import { STORAGE_KEYS } from "../scripts/heybox-up/src/config";
import { setDesktopRailPreference } from "../scripts/heybox-up/src/state";
import { pageSyncTasks } from "../scripts/heybox-up/src/core/page-sync";

const FEED_MARKUP = '<div id="page-bbs-community"><div class="bbs-home__content-list">'
  + '<div class="bbs-home__content-item"><a href="/app/bbs/link/800">A</a>'
  + '<button class="bbs-new-style-bottom__comment">8</button></div>'
  + '<div class="bbs-home__content-item"><a href="/app/bbs/link/801">B</a>'
  + '<button class="bbs-new-style-bottom__comment">3</button></div>'
  + "</div></div>";

function railHost(): HTMLElement {
  const host = document.querySelector<HTMLElement>("div#" + RAIL_ID);
  if (host === null) throw new Error("rail not mounted");
  return host;
}

const fetchMock = vi.fn(async (): Promise<Response> => new Response(JSON.stringify({
  status: "ok",
  result: { comments: [], link: { comment_num: 0 }, total_floor_num: 0 },
}), { status: 200, headers: { "content-type": "application/json" } }));

let stopWatching: () => void = () => undefined;

function boot(): void {
  vi.stubGlobal("fetch", fetchMock);
  vi.useFakeTimers();
  pageSyncTasks.clear();
  document.body.innerHTML = FEED_MARKUP;
  stopWatching = watchCommentRail();
  vi.advanceTimersByTime(0);
}

function setRailVisibility(hotRanking: boolean, shortcuts: boolean): void {
  localStorage.setItem(STORAGE_KEYS.desktopHotRanking, hotRanking ? "1" : "0");
  localStorage.setItem(STORAGE_KEYS.desktopShortcuts, shortcuts ? "1" : "0");
}

beforeEach(() => {
  environment.pathname = "/app/bbs/home";
  environment.wide1200 = true;
  environment.wide1500 = true;
  localStorage.clear();
  fetchMock.mockClear();
});

afterEach(() => {
  stopWatching();
  stopWatching = () => undefined;
  pageSyncTasks.clear();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  document.body.className = "";
  localStorage.clear();
});

describe("home comment preview vs desktop right rail", () => {
  it("starts collapsed on wide desktops so the hot-ranking rail stays visible", () => {
    // Defaults enable both rail modules, so the rail owns the right column.
    boot();
    expect(railHost().dataset["state"]).toBe("collapsed");
    expect(document.body.classList.contains("heybox-up-rail-open")).toBe(false);
  });

  it("still auto-opens on narrow viewports where the rail is not shown", () => {
    environment.wide1200 = false;
    environment.wide1500 = false;
    boot();
    expect(railHost().dataset["state"]).toBe("open");
    expect(document.body.classList.contains("heybox-up-rail-open")).toBe(true);
  });

  it("auto-opens once every right-rail module is switched off", () => {
    setRailVisibility(false, false);
    boot();
    expect(railHost().dataset["state"]).toBe("open");
    expect(document.body.classList.contains("heybox-up-rail-open")).toBe(true);
  });

  it("keeps auto-open when only shortcuts is on below 1500px", () => {
    // The shortcut block is scoped to 1500px, so it leaves the 1200-1499
    // right column empty and the preview may reclaim it.
    environment.wide1500 = false;
    setRailVisibility(false, true);
    boot();
    expect(railHost().dataset["state"]).toBe("open");
  });

  it("folds an auto-opened preview back when the hot-ranking rail is switched on", () => {
    setRailVisibility(false, false);
    boot();
    expect(railHost().dataset["state"]).toBe("open");

    setDesktopRailPreference("hotRanking", true);
    vi.advanceTimersByTime(0);

    expect(railHost().dataset["state"]).toBe("collapsed");
    expect(document.body.classList.contains("heybox-up-rail-open")).toBe(false);
  });

  it("leaves a manually expanded preview alone when the rail toggles", () => {
    boot();
    expect(railHost().dataset["state"]).toBe("collapsed");

    const tab = railHost().shadowRoot?.querySelector<HTMLButtonElement>("button.tab");
    if (!tab) throw new Error("tab missing");
    tab.click();
    expect(railHost().dataset["state"]).toBe("open");

    setDesktopRailPreference("shortcuts", true);
    vi.advanceTimersByTime(0);

    expect(railHost().dataset["state"]).toBe("open");
  });
});
