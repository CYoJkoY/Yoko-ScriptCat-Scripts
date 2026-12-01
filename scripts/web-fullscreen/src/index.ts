import { SCRIPT_MARKER_ATTRIBUTE } from "./config";
import { installWebFullscreen } from "./install";

let installed = false;
let rootWatcher: MutationObserver | null = null;

/**
 * The script is matched on every page, not only where a video happens to be
 * present, so bootstrapping may not depend on page content. A document that is
 * still being built (blank frames, `document.write` pages) has no root element
 * yet; wait for it instead of giving up and leaving that page uncovered.
 */
function bootstrap(): void {
  if (installed) return;
  const root = document.documentElement;
  if (root === null) {
    if (rootWatcher === null && typeof MutationObserver === "function") {
      rootWatcher = new MutationObserver(bootstrap);
      rootWatcher.observe(document, { childList: true });
    }
    document.addEventListener("readystatechange", bootstrap);
    document.addEventListener("DOMContentLoaded", bootstrap);
    return;
  }
  installed = true;
  rootWatcher?.disconnect();
  rootWatcher = null;
  document.removeEventListener("readystatechange", bootstrap);
  document.removeEventListener("DOMContentLoaded", bootstrap);
  if (root.hasAttribute(SCRIPT_MARKER_ATTRIBUTE)) return;
  root.setAttribute(SCRIPT_MARKER_ATTRIBUTE, "");
  installWebFullscreen(document);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
} else {
  bootstrap();
}