// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  // Node 26 exposes Storage globals that shadow jsdom's, so provide deterministic
  // in-memory areas before the preference module captures them.
  const createArea = (): Storage => {
    const values = new Map<string, string>();
    return {
      get length(): number {
        return values.size;
      },
      clear: (): void => {
        values.clear();
      },
      getItem: (key: string): string | null => values.get(key) ?? null,
      key: (index: number): string | null => Array.from(values.keys())[index] ?? null,
      removeItem: (key: string): void => {
        values.delete(key);
      },
      setItem: (key: string, value: string): void => {
        values.set(key, value);
      },
    };
  };
  Object.defineProperty(window, "localStorage", { configurable: true, value: createArea() });
  Object.defineProperty(window, "sessionStorage", { configurable: true, value: createArea() });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: (): void => undefined,
      removeListener: (): void => undefined,
      addEventListener: (): void => undefined,
      removeEventListener: (): void => undefined,
      dispatchEvent: (): boolean => true,
    }),
  });
});

import { STORAGE_KEYS } from "../scripts/heybox-up/src/config";
import { pageSyncTasks, runPageSyncTasks } from "../scripts/heybox-up/src/core/page-sync";
import { applyFeedWidth, applyReaderLineHeight, localStore } from "../scripts/heybox-up/src/state";
import { NAV_ANIM_CLASS, NAV_STATIC_CLASS, watchTopNav } from "../scripts/heybox-up/src/ui/navigation";
import { createThemeEntry, releaseTheme, themeEntry, watchTheme } from "../scripts/heybox-up/src/ui/theme";

const FEED_PCT = "--heybox-up-feed-pct";
const LINE_HEIGHT = "--heybox-up-reading-line-height";

function readVar(name: string): string {
  return document.documentElement.style.getPropertyValue(name);
}

function resetDocument(): void {
  document.documentElement.className = "";
  document.documentElement.removeAttribute("style");
  document.body.className = "";
  document.body.innerHTML = "";
  history.replaceState(null, "", "/");
}

/** Clears registered tasks and syncs the shared route tracker to "/". */
function resetSync(): void {
  pageSyncTasks.clear();
  runPageSyncTasks();
}

function goTo(path: string): void {
  history.replaceState(null, "", path);
  runPageSyncTasks();
}

/**
 * Drops every stored preference through the adapter so its in-memory cache is
 * cleared too; clearing window.localStorage alone leaves the cache intact.
 */
function clearPreferences(): void {
  for (const key of Object.values(STORAGE_KEYS)) localStore.remove(key);
}

beforeEach(() => {
  resetDocument();
  clearPreferences();
  resetSync();
});

afterEach(() => {
  resetDocument();
  clearPreferences();
  pageSyncTasks.clear();
});

describe("HeyBox Up settings replay after an official homepage start", () => {
  it("applies the stored column width and line height on the first adapted route", () => {
    localStore.write(STORAGE_KEYS.feedWidth, "72");
    localStore.write(STORAGE_KEYS.readerLineHeight, "2");

    watchTheme();
    expect(readVar(FEED_PCT)).toBe("");
    expect(readVar(LINE_HEIGHT)).toBe("");

    goTo("/app/bbs/home");
    expect(readVar(FEED_PCT)).toBe("72");
    expect(readVar(LINE_HEIGHT)).toBe("2");

    // Returning to the untouched homepage drops the adapted layout again.
    goTo("/");
    expect(readVar(FEED_PCT)).toBe("");
    expect(readVar(LINE_HEIGHT)).toBe("");
  });

  it("keeps the stored width and line height across an adapted route change", () => {
    localStore.write(STORAGE_KEYS.feedWidth, "64");
    localStore.write(STORAGE_KEYS.readerLineHeight, "1.9");

    goTo("/app/bbs/home");
    watchTheme();
    expect(readVar(FEED_PCT)).toBe("64");

    goTo("/app/bbs/link/123");
    expect(readVar(FEED_PCT)).toBe("64");
    expect(readVar(LINE_HEIGHT)).toBe("1.9");
  });

  it("restores a disabled nav-motion choice on the first adapted route", () => {
    localStore.write(STORAGE_KEYS.navMotion, "0");

    watchTopNav();
    expect(document.documentElement.classList.contains(NAV_STATIC_CLASS)).toBe(false);

    goTo("/app/bbs/home");
    expect(document.documentElement.classList.contains(NAV_STATIC_CLASS)).toBe(true);
    expect(document.documentElement.classList.contains(NAV_ANIM_CLASS)).toBe(false);
  });

  it("keeps the animated nav glyphs when motion is still enabled", () => {
    watchTopNav();
    goTo("/app/bbs/home");
    expect(document.documentElement.classList.contains(NAV_ANIM_CLASS)).toBe(true);
    expect(document.documentElement.classList.contains(NAV_STATIC_CLASS)).toBe(false);
  });
});

describe("HeyBox Up settings controls write through to the page", () => {
  beforeEach(() => {
    goTo("/app/bbs/home");
    releaseTheme();
    createThemeEntry();
    const host = themeEntry?.host;
    if (host === undefined) throw new Error("Expected the theme entry host");
    document.body.append(host);
  });

  it("applies a preset column width chip immediately", () => {
    const chip = themeEntry?.settingsMenu.querySelector<HTMLButtonElement>('[data-width="72"]');
    if (chip === null || chip === undefined) throw new Error("Expected the 72% width chip");
    chip.click();
    expect(readVar(FEED_PCT)).toBe("72");
    expect(localStore.read(STORAGE_KEYS.feedWidth)).toBe("72");
  });

  it("applies a committed body line height immediately", () => {
    const input = themeEntry?.settingsMenu.querySelector<HTMLInputElement>('input[aria-label="正文行距倍数"]');
    if (input === null || input === undefined) throw new Error("Expected the line height input");
    input.value = "2";
    input.dispatchEvent(new Event("change"));
    expect(readVar(LINE_HEIGHT)).toBe("2");
    expect(localStore.read(STORAGE_KEYS.readerLineHeight)).toBe("2");
  });

  it("clears the inline layout variables when the theme is released", () => {
    applyFeedWidth(70);
    applyReaderLineHeight(1.8);
    expect(readVar(FEED_PCT)).toBe("70");
    releaseTheme();
    expect(readVar(FEED_PCT)).toBe("");
    expect(readVar(LINE_HEIGHT)).toBe("");
  });
});
