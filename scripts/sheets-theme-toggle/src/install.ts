import { type ThemeMode } from "./config";
import { applyTheme, releaseTheme } from "./core/apply";
import { installCanvasTheme } from "./core/canvasTheme";
import { createThemePreference } from "./core/preference";
import { ensureThemeStyle, removeThemeStyle } from "./core/style";
import { createSystemDarkQuery, resolveThemeMode, toggleThemeMode } from "./core/theme";
import { createThemeButton, updateThemeButton } from "./ui/button";
import { createThemeMount } from "./ui/mount";

const THEME_TRANSITION_MS = 260;
const RELOAD_AFTER_TRANSITION_MS = THEME_TRANSITION_MS + 40;

/**
 * Reload the editor once the theme transition has finished. Sheets keeps
 * painting the grid after a switch, so a single in-place repaint can still be
 * overwritten; a reload rebuilds every canvas from scratch, which is the only
 * state the user has seen stay clean. The preference is already stored, so the
 * reloaded page starts in the chosen mode.
 */
function reloadAfterTransition(view: Window | null, timer: number | null): number | null {
  if (view === null) return null;
  if (timer !== null) view.clearTimeout(timer);
  return view.setTimeout(() => {
    view.location.reload();
  }, RELOAD_AFTER_TRANSITION_MS);
}

export interface SheetsThemeController {
  /** The mode currently painted, after the system preference was resolved. */
  mode(): ThemeMode;
  /** Paint and remember a mode; the next page load starts from it. */
  setMode(mode: ThemeMode): void;
  dispose(): void;
}

export interface SheetsThemeOptions {
  readonly doc?: Document;
  /** Global object that exposes the GM_* storage functions, if any. */
  readonly scope?: object;
}

/**
 * Paint the stored (or system) theme, inject the toggle button and keep both in
 * sync. The theme is applied before the chrome exists so the first paint of the
 * editor already carries the right colours; the button follows the toolbar.
 */
export function installSheetsTheme(options: SheetsThemeOptions = {}): SheetsThemeController {
  const doc = options.doc ?? document;
  const preference = createThemePreference(options.scope ?? globalThis);
  const system = createSystemDarkQuery(doc.defaultView);
  let mode: ThemeMode = resolveThemeMode(preference.read(), system.matches);

  ensureThemeStyle(doc);
  applyTheme(doc, mode);

  // The grid is painted into a canvas, so the chrome's CSS cannot reach it; the
  // canvas theme recolours that surface (and only its neutral pixels).
  const canvasTheme = installCanvasTheme({ doc, ...(options.scope === undefined ? {} : { scope: options.scope }) });
  canvasTheme.setMode(mode);

  const button = createThemeButton(doc, mode);
  let reloadTimer: number | null = null;
  const paint = (next: ThemeMode, persist: boolean): void => {
    const changed = mode !== next;
    mode = next;
    applyTheme(doc, mode);
    canvasTheme.setMode(mode);
    updateThemeButton(button, mode);
    if (persist) preference.write(mode);
    if (!changed) return;
    canvasTheme.animateTransition();
    reloadTimer = reloadAfterTransition(doc.defaultView, reloadTimer);
  };

  const onClick = (): void => paint(toggleThemeMode(mode), true);
  button.addEventListener("click", onClick);

  // A system switch only matters while the user has not picked a mode; once a
  // preference exists, the stored value stays authoritative across reloads.
  const unsubscribe = system.subscribe(() => {
    if (preference.read() !== null) return;
    paint(resolveThemeMode(null, system.matches), false);
  });

  const mount = createThemeMount({
    doc,
    button,
    isParseComplete: () => doc.readyState !== "loading",
  });
  mount.ensureMounted();

  // `load` fires at the window, not at the document; DOMContentLoaded is the
  // event that moves `readyState` past "loading", which is what the mount waits
  // for before it may pin the fallback button.
  const onParseDone = (): void => mount.ensureMounted();
  const waitsForParse = doc.readyState === "loading";
  if (waitsForParse) doc.addEventListener("DOMContentLoaded", onParseDone, { once: true });

  return {
    mode: () => mode,
    setMode: (next) => paint(next, true),
    dispose: () => {
      button.removeEventListener("click", onClick);
      if (waitsForParse) doc.removeEventListener("DOMContentLoaded", onParseDone);
      unsubscribe();
      mount.dispose();
      button.remove();
      if (reloadTimer !== null) doc.defaultView?.clearTimeout(reloadTimer);
      reloadTimer = null;
      canvasTheme.dispose();
      releaseTheme(doc);
      removeThemeStyle(doc);
    },
  };
}
