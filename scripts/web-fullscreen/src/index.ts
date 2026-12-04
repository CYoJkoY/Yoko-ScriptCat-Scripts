import { SCRIPT_MARKER_ATTRIBUTE } from "./config";
import { startWhenVideoAppears } from "./core/startWhenVideoAppears";
import { installWebFullscreen } from "./install";

let installed = false;
let waitingForVideo = false;
let rootWatcher: MutationObserver | null = null;

/**
 * Keep only a small DOM watcher on pages without video. Start the fullscreen
 * installer after a video appears, including videos rendered after navigation
 * or inside an open shadow root.
 */
function bootstrap(): void {
  if (installed || waitingForVideo) return;
  const root = document.documentElement;
  if (root === null) {
    if (rootWatcher === null) {
      rootWatcher = new MutationObserver(bootstrap);
      rootWatcher.observe(document, { childList: true });
    }
    document.addEventListener("readystatechange", bootstrap);
    document.addEventListener("DOMContentLoaded", bootstrap);
    return;
  }
  document.removeEventListener("readystatechange", bootstrap);
  document.removeEventListener("DOMContentLoaded", bootstrap);
  rootWatcher?.disconnect();
  rootWatcher = null;
  if (root.hasAttribute(SCRIPT_MARKER_ATTRIBUTE)) return;
  waitingForVideo = true;
  startWhenVideoAppears(document, () => {
    installed = true;
    waitingForVideo = false;
    document.documentElement?.setAttribute(SCRIPT_MARKER_ATTRIBUTE, "");
    installWebFullscreen(document);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
} else {
  bootstrap();
}
