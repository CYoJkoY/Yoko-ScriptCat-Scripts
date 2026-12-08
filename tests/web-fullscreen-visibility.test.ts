// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUTTON_ATTRIBUTE } from "../scripts/web-fullscreen/src/config";
import { installWebFullscreen } from "../scripts/web-fullscreen/src/install";
import { retainButtonVisibility } from "../scripts/web-fullscreen/src/ui/visibility";

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function mountNativePlayer(): { video: HTMLVideoElement; button: HTMLElement } {
  const video = document.createElement("video");
  video.controls = true;
  document.body.append(video);
  vi.spyOn(video, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 640, 360));
  cleanups.push(installWebFullscreen(document));
  const button = document.querySelector<HTMLElement>(`[${BUTTON_ATTRIBUTE}]`);
  if (button === null) throw new Error("The floating button is missing");
  return { video, button };
}

function crossPointer(
  source: HTMLElement,
  destination: HTMLElement | null,
): void {
  source.dispatchEvent(new MouseEvent("pointerout", {
    bubbles: true,
    relatedTarget: destination,
  }));
  destination?.dispatchEvent(new MouseEvent("pointerover", {
    bubbles: true,
    relatedTarget: source,
  }));
}

describe("web fullscreen button visibility", () => {
  it("hides initially and follows pointer entry and exit without a rescan", () => {
    const { video, button } = mountNativePlayer();
    expect(button.style.opacity).toBe("0");
    expect(button.style.pointerEvents).toBe("none");

    crossPointer(document.body, video);
    expect(button.style.opacity).toBe("");
    expect(button.style.pointerEvents).toBe("");

    crossPointer(video, document.body);
    expect(button.style.opacity).toBe("0");
    expect(button.style.pointerEvents).toBe("none");

    window.dispatchEvent(new Event("resize"));
    expect(button.style.opacity).toBe("0");
  });

  it("keeps the floating button clickable when crossing from the video", () => {
    const { video, button } = mountNativePlayer();
    crossPointer(document.body, video);
    crossPointer(video, button);
    expect(button.style.opacity).toBe("");
    expect(button.style.pointerEvents).toBe("");

    button.click();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    crossPointer(button, video);
    expect(button.style.opacity).toBe("");
    crossPointer(video, null);
    expect(button.style.opacity).toBe("0");
  });

  it("shows for keyboard focus and hides when focus leaves", () => {
    const { button } = mountNativePlayer();
    const matches = button.matches.bind(button);
    vi.spyOn(button, "matches").mockImplementation((selector) =>
      selector === ":focus-visible" ? document.activeElement === button : matches(selector)
    );
    button.focus();
    expect(button.style.opacity).toBe("");
    button.blur();
    expect(button.style.opacity).toBe("0");
  });

  it("does not let mouse focus keep the button visible after pointer exit", () => {
    const { video, button } = mountNativePlayer();
    const matches = button.matches.bind(button);
    vi.spyOn(button, "matches").mockImplementation((selector) =>
      selector === ":focus-visible" ? false : matches(selector)
    );
    crossPointer(document.body, video);
    crossPointer(video, button);
    button.focus();
    crossPointer(button, document.body);
    expect(document.activeElement).toBe(button);
    expect(button.style.opacity).toBe("0");
  });

  it("hides on window blur and does not retain listeners after disposal", () => {
    const { video, button } = mountNativePlayer();
    crossPointer(document.body, video);
    window.dispatchEvent(new Event("blur"));
    expect(button.style.opacity).toBe("0");
    cleanups.pop()?.();
    expect(button.isConnected).toBe(false);
    crossPointer(document.body, video);
    crossPointer(video, button);
    expect(button.style.opacity).toBe("");
    window.dispatchEvent(new Event("blur"));
    expect(button.style.opacity).toBe("");
  });

  it("tracks each video independently", () => {
    const first = mountNativePlayer();
    const secondVideo = document.createElement("video");
    const secondButton = document.createElement("button");
    document.body.append(secondVideo, secondButton);
    cleanups.push(retainButtonVisibility(secondVideo, secondButton, window));
    crossPointer(document.body, first.video);
    expect(first.button.style.opacity).toBe("");
    expect(secondButton.style.opacity).toBe("0");
    crossPointer(first.video, secondVideo);
    expect(first.button.style.opacity).toBe("0");
    expect(secondButton.style.opacity).toBe("");
  });

  it("also hides a custom control after activation and internal pointer crossings", async () => {
    document.body.innerHTML = `
      <div class="player">
        <video></video>
        <div class="controls"><button aria-label="Fullscreen"></button></div>
      </div>
    `;
    const root = document.querySelector<HTMLElement>(".player");
    const video = document.querySelector("video");
    const anchor = document.querySelector("button");
    if (root === null || video === null || anchor === null) {
      throw new Error("The custom player fixture is incomplete");
    }
    vi.spyOn(video, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 640, 360));
    cleanups.push(installWebFullscreen(document));
    crossPointer(document.body, video);
    await new Promise((resolve) => setTimeout(resolve, 220));
    const button = root.querySelector<HTMLElement>(`[${BUTTON_ATTRIBUTE}]`);
    if (button === null) throw new Error("The custom button is missing");
    crossPointer(video, anchor);
    expect(button.style.opacity).toBe("");
    crossPointer(anchor, button);
    expect(button.style.opacity).toBe("");
    crossPointer(button, document.body);
    expect(button.style.opacity).toBe("0");
  });
});
