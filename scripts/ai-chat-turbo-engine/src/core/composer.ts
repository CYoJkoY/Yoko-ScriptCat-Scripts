import { reportRecoverableError } from "./diagnostics";
import { COMPOSER_VISUAL_GAP, COMPOSER_VISUAL_MAX_DEPTH, HUD_ID } from "../config";
import { escapeHtml } from "./text";
import type { PlatformDefinition } from "../config";

export interface ComposerDeps {
  currentPlatform: PlatformDefinition;
}

export interface ComposerUtils {
  getChatInput(): HTMLElement | null;
  findSendControl(
    inputElement: HTMLElement | null,
    options?: { allowDisabled?: boolean },
  ): HTMLElement | null;
  triggerSendButton(control: unknown): boolean;
  fallbackKeyboardSubmit(inputElement: HTMLElement | null): boolean;
  isSendLikeButton(control: unknown): boolean;
  getInputContainer(input: HTMLElement): HTMLElement | null;
  getComposerVisualBounds(input: HTMLElement, anchor: HTMLElement): TextBounds;
  insertTextAtomic(inputElement: HTMLElement, text: string): void;
  isStopControl(control: unknown): boolean;
}

export interface TextBounds {
  top: number;
  left: number;
  right: number;
  width: number;
}

/**
 * Yuanbao renders its send control six levels away from the editor, and that
 * wrapper is the closest ancestor the two share. Ten leaves room for DOM
 * churn while still refusing controls that only meet the editor at the body,
 * such as a submit button in an unrelated dialog or another panel.
 */
export const DECLARED_CONTROL_MAX_DEPTH = 10;

/**
 * Editors that keep one block element per line, with a `<p><br></p>` standing
 * for a blank one. Yuanbao's composer is a Quill `ql-editor` (wrapped in
 * `rich-textarea`), and Gemini uses the same widget.
 */
const PARAGRAPH_EDITOR_SELECTOR = ".ql-editor, rich-textarea";

/** Ancestor steps from `input` up to the closest ancestor also holding
 * `control`; `Infinity` when the two only meet at the body or document. */
export function sharedAncestorDepth(
  input: Element,
  control: Element,
): number {
  let ancestor: Element | null = control;
  let controlSteps = 0;
  while (
    ancestor &&
    ancestor !== document.body &&
    ancestor !== document.documentElement
  ) {
    if (ancestor === input || ancestor.contains(input)) {
      let steps = 0;
      let walker: Element | null = input;
      while (walker && walker !== ancestor) {
        walker = walker.parentElement;
        steps++;
      }
      return steps + controlSteps;
    }
    ancestor = ancestor.parentElement;
    controlSteps++;
  }
  return Number.POSITIVE_INFINITY;
}

/** Depth of the nearest control declared by any of `selectors`, regardless of
 * whether it is currently clickable; `Infinity` when none is nearby. */
export function declaredSendControlDepth(
  input: Element,
  selectors: readonly string[],
): number {
  let best = Number.POSITIVE_INFINITY;
  for (const selector of selectors) {
    let matches: NodeListOf<Element>;
    try {
      matches = document.querySelectorAll(selector);
    } catch (error: unknown) {
      reportRecoverableError("query declared send selector", error);
      continue;
    }
    for (const candidate of matches) {
      const depth = sharedAncestorDepth(input, candidate);
      if (depth < best) best = depth;
    }
  }
  return best;
}

export function createComposerUtils(deps: ComposerDeps): ComposerUtils {
  const { currentPlatform } = deps;
  function getChatInput(): HTMLElement | null {
    const selectors = [
      ...(currentPlatform.inputSelectors || []),
      'form[data-chatgpt-composer] [contenteditable="true"][role="textbox"]',
      'div.ProseMirror[contenteditable="true"][role="textbox"]',
      "rich-textarea div[contenteditable='true']",
      'div[contenteditable="true"][role="textbox"]',
      "textarea",
      '[contenteditable="true"]',
    ];

    for (const selector of [...new Set(selectors)]) {
      const candidates = document.querySelectorAll(selector);
      for (const candidate of candidates) {
        if (
          !(candidate instanceof HTMLElement) ||
          !candidate.isConnected ||
          candidate.closest("#" + HUD_ID) ||
          (candidate.offsetParent === null &&
            candidate.getClientRects().length === 0)
        ) {
          continue;
        }
        if (
          candidate.matches(
            'input[type="hidden"], textarea[aria-hidden="true"]',
          ) ||
          candidate.getAttribute("aria-hidden") === "true"
        ) {
          continue;
        }
        return candidate;
      }
    }

    return null;
  }

  function isSendControlForInput(
    sendControl: unknown,
    inputElement: unknown,
  ): boolean {
    if (
      !(sendControl instanceof HTMLElement) ||
      !(inputElement instanceof HTMLElement)
    ) {
      return false;
    }

    const inputForm = inputElement.closest("form");
    const sendForm = sendControl.closest("form");
    if (inputForm && sendForm) {
      return inputForm === sendForm;
    }

    const composerSelectors = [
      "[data-chatgpt-composer]",
      ".input-area",
      ".input-area-container",
      "rich-textarea",
      "[class*='composer-parent']",
      "[class*='input-area']",
      "[class*='composer']",
      "[class*='input-container']",
      "fieldset",
    ];

    const sharesComposerContainer = composerSelectors.some((selector) => {
      const inputContainer = inputElement.closest(selector);
      return Boolean(
        inputContainer && inputContainer === sendControl.closest(selector),
      );
    });
    if (sharesComposerContainer) return true;

    // Some platforms render the input and send control as siblings without a
    // shared form or a consistently named composer wrapper.
    let ancestor = inputElement.parentElement;
    let depth = 0;
    while (ancestor && depth < 5 && ancestor !== document.body) {
      if (ancestor.contains(sendControl)) return true;
      ancestor = ancestor.parentElement;
      depth++;
    }

    return false;
  }

  function isSendLikeButton(btn: unknown): boolean {
    if (!(btn instanceof HTMLElement) || btn.tagName !== "BUTTON") return false;
    const label = [
      btn.getAttribute("aria-label") || "",
      btn.getAttribute("title") || "",
      btn.getAttribute("data-testid") || "",
      btn.getAttribute("data-tooltip") || "",
    ]
      .join(" ")
      .toLowerCase();
    // 排除停止/取消类按钮（ChatGPT 生成中会替换发送按钮为"Stop streaming"）
    if (/\bstop\b|停止|cancel|abort|中止|取消/.test(label)) return false;
    return /send|submit|发送|提交|prompt|ask/.test(label);
  }

  function isButtonUsable(btn: unknown): boolean {
    if (!(btn instanceof HTMLElement) || !btn.isConnected) return false;
    if (
      btn.closest(`#${HUD_ID}, #ai-turbo-vf-tray, #ai-turbo-vf-preview-modal`)
    )
      return false;
    const style = window.getComputedStyle(btn);
    if (style.display === "none" || style.visibility === "hidden") return false;
    return btn.getClientRects().length > 0;
  }

  function isButtonDisabled(btn: unknown): boolean {
    if (!(btn instanceof HTMLElement)) return true;
    if (btn.hasAttribute("disabled")) return true;
    if (btn instanceof HTMLButtonElement && btn.disabled === true) return true;
    if (btn instanceof HTMLInputElement && btn.disabled === true) return true;
    if (btn.getAttribute("aria-disabled") === "true") return true;
    return false;
  }

  function findSendControl(
    inputElement: HTMLElement | null,
    { allowDisabled = false }: { allowDisabled?: boolean } = {},
  ): HTMLElement | null {
    if (!inputElement) return null;

    const usable = (btn: unknown): boolean =>
      isButtonUsable(btn) && (allowDisabled || !isButtonDisabled(btn));

    // 1) 平台选择器：优先要求与输入框同属一个 composer 容器
    let declaredControl: HTMLElement | null = null;
    let declaredDepth = Number.POSITIVE_INFINITY;
    for (const sel of currentPlatform.sendButtonSelectors || []) {
      let matches: NodeListOf<Element>;
      try {
        matches = document.querySelectorAll(sel);
      } catch (error: unknown) {
        reportRecoverableError("query platform send selector", error);
        continue;
      }
      for (const btn of matches) {
        if (!usable(btn) || !(btn instanceof HTMLElement)) continue;
        if (isSendControlForInput(btn, inputElement)) return btn;
        // 记录离输入框最近的一个，避免页面上存在多个面板时误点别处的按钮
        const depth = sharedAncestorDepth(inputElement, btn);
        if (depth < declaredDepth) {
          declaredDepth = depth;
          declaredControl = btn;
        }
      }
    }
    // 1b) 站点显式声明的发送控件可能渲染在 composer 容器之外：元宝的
    // `#yuanbao-send-btn` 与编辑器相隔六层，容器启发式匹配不到它，而它并
    // 不是 `<button>`，后续的按钮兜底也不会命中。声明本身就是最可靠的
    // 信号，因此在没有同容器候选时采用最近的一个；只有它们连页面壳都不
    // 共享时（比如登录弹窗里的提交按钮）才放弃，避免把别处的控件当发送。
    if (declaredControl && declaredDepth <= DECLARED_CONTROL_MAX_DEPTH) {
      return declaredControl;
    }

    // 2) input 所在 form
    const form = inputElement.closest("form");
    if (form) {
      for (const btn of form.querySelectorAll(
        'button[type="submit"], button:not([type="button"]):not([type="reset"])',
      )) {
        if (usable(btn) && isSendLikeButton(btn) && btn instanceof HTMLElement)
          return btn;
      }
      for (const btn of form.querySelectorAll("button")) {
        if (usable(btn) && isSendLikeButton(btn) && btn instanceof HTMLElement)
          return btn;
      }
    }

    // 3) composer 容器
    const composerSelectors = [
      "[data-chatgpt-composer]",
      ".input-area-container",
      "[class*='composer']",
      "[class*='input-area']",
      "[class*='input-container']",
      "[class*='query-bar']",
      "rich-textarea",
      "fieldset",
    ];
    for (const sel of composerSelectors) {
      let container: Element | null = null;
      try {
        container = inputElement.closest(sel);
      } catch (error: unknown) {
        reportRecoverableError("query composer container", error);
      }
      if (!container) continue;
      for (const btn of container.querySelectorAll("button")) {
        if (usable(btn) && isSendLikeButton(btn) && btn instanceof HTMLElement)
          return btn;
      }
    }

    // 4) 从 input 向上 8 层找
    let ancestor = inputElement.parentElement;
    let depth = 0;
    while (
      ancestor &&
      depth < 8 &&
      ancestor !== document.body &&
      ancestor !== document.documentElement
    ) {
      for (const btn of ancestor.querySelectorAll("button")) {
        if (usable(btn) && isSendLikeButton(btn) && btn instanceof HTMLElement)
          return btn;
      }
      ancestor = ancestor.parentElement;
      depth++;
    }

    return null;
  }

  /** 完整模拟 pointer + mouse 序列，兼容 React onPointerDown / onMouseDown */
  function triggerSendButton(btn: unknown): boolean {
    if (!(btn instanceof HTMLElement)) return false;
    try {
      btn.focus({ preventScroll: true });
    } catch (error: unknown) {
      reportRecoverableError("focus send control", error);
    }

    const opts = {
      bubbles: true,
      cancelable: true,
      view: window,
      button: 0,
    };
    try {
      btn.dispatchEvent(
        new PointerEvent("pointerdown", {
          ...opts,
          buttons: 1,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
        }),
      );
    } catch (error: unknown) {
      reportRecoverableError("dispatch pointerdown", error);
    }
    try {
      btn.dispatchEvent(new MouseEvent("mousedown", { ...opts, buttons: 1 }));
    } catch (error: unknown) {
      reportRecoverableError("dispatch mousedown", error);
    }
    try {
      btn.dispatchEvent(
        new PointerEvent("pointerup", {
          ...opts,
          buttons: 0,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
        }),
      );
    } catch (error: unknown) {
      reportRecoverableError("dispatch pointerup", error);
    }
    try {
      btn.dispatchEvent(new MouseEvent("mouseup", { ...opts, buttons: 0 }));
    } catch (error: unknown) {
      reportRecoverableError("dispatch mouseup", error);
    }
    try {
      btn.click();
    } catch (error: unknown) {
      reportRecoverableError("click send control", error);
      return false;
    }
    return true;
  }

  function fallbackKeyboardSubmit(inputElement: HTMLElement | null): boolean {
    if (!inputElement) return false;
    try {
      inputElement.focus({ preventScroll: true });
    } catch (error: unknown) {
      reportRecoverableError("focus composer", error);
    }

    const form = inputElement.closest("form");
    if (form && typeof form.requestSubmit === "function") {
      try {
        form.requestSubmit();
        return true;
      } catch (error: unknown) {
        reportRecoverableError("submit composer form", error);
      }
    }

    // On an `enterToSend` platform a plain Enter is the very soft newline the
    // intercept promised to remove, so replaying it would silently undo the
    // send intent. Leaving the text in place is the honest failure.
    if (currentPlatform.enterToSend === true) return false;

    const enterOpts = {
      key: "Enter",
      code: "Enter",
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
      composed: true,
    };
    const enterEvt = new KeyboardEvent("keydown", enterOpts);
    try {
      Object.defineProperty(enterEvt, "keyCode", { get: () => 13 });
      Object.defineProperty(enterEvt, "which", { get: () => 13 });
    } catch (error: unknown) {
      reportRecoverableError("emulate legacy Enter key", error);
    }
    inputElement.dispatchEvent(enterEvt);
    inputElement.dispatchEvent(new KeyboardEvent("keyup", enterOpts));
    return true;
  }

  function getInputContainer(input: HTMLElement): HTMLElement | null {
    if (!input) return null;

    const candidates = [
      "form[data-chatgpt-composer]",
      "[data-chatgpt-composer]",
      "infinite-scroller > .input-area-container",
      "infinite-scroller > .input-area",
      "ms-autosize-textarea",
      "ms-chunk-input-container",
      ".input-area-container",
      "form",
      ".input-area",
      "[class*='composer-parent']",
      "[class*='composer']",
      "[class*='input-area']",
      "[class*='input-container']",
      "rich-textarea",
      "fieldset",
    ];

    const inputRect = input.getBoundingClientRect();
    if (!inputRect.width || !inputRect.height) {
      return input.parentElement;
    }

    let best: HTMLElement | null = null;
    let bestArea = Infinity;

    for (const selector of candidates) {
      let matched: Element | null = null;
      try {
        matched = input.closest(selector);
      } catch (error: unknown) {
        reportRecoverableError("query input container", error);
        continue;
      }
      if (!(matched instanceof HTMLElement) || matched === input) continue;

      const rect = matched.getBoundingClientRect();
      if (rect.height < 20 || rect.width < 40) continue;
      if (rect.top > inputRect.top + 2) continue;
      if (rect.bottom < inputRect.bottom - 2) continue;
      if (rect.width < inputRect.width * 0.75) continue;

      const area = rect.width * rect.height;
      if (area < bestArea) {
        bestArea = area;
        best = matched;
      }
    }

    return best || input.parentElement;
  }

  function getComposerVisualBounds(
    input: HTMLElement,
    anchor: HTMLElement | null,
  ): { top: number; left: number; right: number; width: number } {
    const baseRect = (anchor || input).getBoundingClientRect();
    const bounds = {
      top: baseRect.top,
      left: baseRect.left,
      right: baseRect.right,
      width: baseRect.width,
    };

    let node = anchor || input;
    let depth = 0;

    while (node && depth < COMPOSER_VISUAL_MAX_DEPTH) {
      const nodeRect = node.getBoundingClientRect();
      let cursorTop = Math.min(nodeRect.top, bounds.top);

      let sibling = node.previousElementSibling;
      let guard = 0;

      while (sibling && guard < 24) {
        guard++;

        if (
          sibling.id === "ai-turbo-vf-tray" ||
          sibling.id === HUD_ID ||
          sibling.id === "ai-turbo-vf-preview-modal"
        ) {
          sibling = sibling.previousElementSibling;
          continue;
        }

        const siblingRect = sibling.getBoundingClientRect();
        const isVisible = siblingRect.width > 0 && siblingRect.height > 0;
        if (!isVisible) {
          sibling = sibling.previousElementSibling;
          continue;
        }

        const siblingStyle = window.getComputedStyle(sibling);
        if (
          siblingStyle.position === "fixed" ||
          siblingStyle.position === "sticky"
        ) {
          sibling = sibling.previousElementSibling;
          continue;
        }

        if (
          sibling.matches('button, [role="button"]') &&
          !sibling.querySelector(
            'input, textarea, [contenteditable="true"], [role="textbox"]',
          )
        ) {
          sibling = sibling.previousElementSibling;
          continue;
        }

        if (siblingRect.top < 8) {
          break;
        }

        const maxSiblingHeight = Math.max(baseRect.height * 3, 320);
        if (siblingRect.height > maxSiblingHeight) {
          break;
        }

        const overlap =
          Math.min(bounds.right, siblingRect.right) -
          Math.max(bounds.left, siblingRect.left);
        const minOverlap = Math.min(bounds.width, siblingRect.width) * 0.35;
        const gap = cursorTop - siblingRect.bottom;

        if (overlap > minOverlap && gap >= -1 && gap <= COMPOSER_VISUAL_GAP) {
          bounds.top = Math.min(bounds.top, siblingRect.top);
          bounds.left = Math.min(bounds.left, siblingRect.left);
          bounds.right = Math.max(bounds.right, siblingRect.right);
          bounds.width = bounds.right - bounds.left;
          cursorTop = siblingRect.top;
          sibling = sibling.previousElementSibling;
          continue;
        }

        break;
      }

      const parent = node.parentElement;
      if (
        !parent ||
        parent === document.body ||
        parent === document.documentElement
      ) {
        break;
      }
      node = parent;
      depth++;
    }

    return bounds;
  }

  function insertTextAtomic(inputElement: HTMLElement, text: string): void {
    if (
      inputElement instanceof HTMLTextAreaElement ||
      inputElement instanceof HTMLInputElement
    ) {
      // 用原生 setter，确保 React 受控组件能感知变化
      const proto =
        inputElement instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) setter.call(inputElement, text);
      else inputElement.value = text;
      inputElement.dispatchEvent(new Event("input", { bubbles: true }));
      inputElement.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    inputElement.focus();
    selectComposerContent(inputElement);

    const hasExecCommand = typeof document.execCommand === "function";
    const expectedSignature = text.replace(/\s|\u200b/g, "");
    let inserted = false;

    /*
     * Clearing goes through `delete`, not an empty `insertText`: the delete
     * command is the one Quill handles itself, so it rebuilds its own single
     * empty paragraph and keeps its blot index in step with the DOM. That
     * index is what the next Backspace and Shift+Enter act on.
     */
    if (!text && hasExecCommand) {
      try {
        inserted = document.execCommand("delete");
      } catch (error: unknown) {
        reportRecoverableError("clear composer text", error);
      }
    }

    if (!inserted && hasExecCommand) {
      try {
        inserted = document.execCommand("insertText", false, text);
      } catch (error: unknown) {
        reportRecoverableError("insert composer text", error);
      }
    }

    const insertedText = readComposerContent(inputElement);
    if (!inserted || insertedText.replace(/\s|\u200b/g, "") !== expectedSignature) {
      if (hasExecCommand) {
        try {
          inserted = document.execCommand(
            "insertHTML",
            false,
            composerMarkup(inputElement, text),
          );
        } catch (error: unknown) {
          reportRecoverableError("insert composer HTML", error);
        }
      }
    }

    const htmlText = readComposerContent(inputElement);
    if (
      !inserted ||
      htmlText.replace(/\s|\u200b/g, "") !== expectedSignature
    ) {
      writeComposerDom(inputElement, text);
    }

    /*
     * Leave the caret collapsed at the end of what was written. The selection
     * above spans the whole editor, and a host that ignored the commands keeps
     * that span as its own range: the next Shift+Enter then breaks at the top
     * of the document (a newline above the line the user is on) and the next
     * Backspace deletes the leading block instead of one character.
     */
    placeCaretAtEnd(inputElement);

    // 派发 input 事件；如果 execCommand 成功，ProseMirror 通常已经派发过，
    // 这里补派一次保证 React 侧同步（幂等）。
    inputElement.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        cancelable: true,
        composed: true,
        inputType: "insertFromPaste",
        data: text,
      }),
    );
    inputElement.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** Select the whole editor so a write replaces its previous content. */
  function selectComposerContent(inputElement: HTMLElement): void {
    // 用 Range 选中整个编辑器内容（比 execCommand("selectAll") 更可靠）
    try {
      const range = document.createRange();
      range.selectNodeContents(inputElement);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    } catch (error: unknown) {
      reportRecoverableError("select composer text", error);
      try {
        document.execCommand("selectAll");
      } catch (fallbackError: unknown) {
        reportRecoverableError("select composer text fallback", fallbackError);
      }
    }
  }

  /**
   * Markup for the `insertHTML` fallback, in the shape the host renders.
   *
   * A paragraph editor maps `<p>` back to its own blots through its paste
   * pipeline, so the markup handed to the command already has the shape it
   * paints. A single `white-space: pre-wrap` div instead leaves one plain text
   * node holding raw newlines, and the editor's line model no longer matches
   * its DOM: a later Backspace then swallows a whole blank line and a later
   * Shift+Enter breaks above the line the caret is on.
   */
  function composerMarkup(inputElement: HTMLElement, text: string): string {
    if (!inputElement.closest(PARAGRAPH_EDITOR_SELECTOR)) {
      return `<div style="white-space:pre-wrap;">${escapeHtml(text)}</div>`;
    }
    if (!text) return "<p><br></p>";
    return text
      .split("\n")
      .map((line) => (line ? `<p>${escapeHtml(line)}</p>` : "<p><br></p>"))
      .join("");
  }

  /**
   * Fallback write for a host that refused every command.
   *
   * A paragraph editor gets one block per line, blank lines as `<p><br></p>`,
   * because that is the shape its own line model describes.
   */
  function writeComposerDom(inputElement: HTMLElement, text: string): void {
    inputElement.replaceChildren();

    if (!inputElement.closest(PARAGRAPH_EDITOR_SELECTOR)) {
      const block = document.createElement("div");
      block.style.whiteSpace = "pre-wrap";
      block.textContent = text;
      inputElement.append(block);
      return;
    }

    for (const line of text.split("\n")) {
      const paragraph = document.createElement("p");
      if (line) {
        paragraph.textContent = line;
      } else {
        paragraph.append(document.createElement("br"));
      }
      inputElement.append(paragraph);
    }
  }

  /**
   * Collapse the selection to the end of the editor's content. The caret is
   * placed inside the last block rather than on the editor node itself, because
   * a paragraph editor maps the block-level position to its own blot offsets
   * and a position on the container maps to nothing.
   */
  function placeCaretAtEnd(inputElement: HTMLElement): void {
    try {
      const range = document.createRange();
      const lastBlock = inputElement.lastElementChild;
      if (lastBlock) range.selectNodeContents(lastBlock);
      else range.selectNodeContents(inputElement);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    } catch (error: unknown) {
      reportRecoverableError("place composer caret", error);
    }
  }

  function readComposerContent(input: HTMLElement): string {
    return (
      (typeof input.innerText === "string" && input.innerText) ||
      input.textContent ||
      ""
    );
  }

  function isStopControl(control: unknown): boolean {
    if (!(control instanceof HTMLElement)) return false;
    const values = [
      control.getAttribute("aria-label"),
      control.getAttribute("title"),
      control.getAttribute("data-testid"),
      control.getAttribute("data-tooltip"),
      control.className,
    ];
    return values.some(
      (value) => typeof value === "string" && /stop|停止|中止|abort|cancel|取消/i.test(value),
    );
  }
  return {
    getChatInput,
    findSendControl,
    triggerSendButton,
    fallbackKeyboardSubmit,
    isSendLikeButton,
    getInputContainer,
    getComposerVisualBounds,
    insertTextAtomic,
    isStopControl,
  };
}
