// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { PLATFORMS } from "../scripts/ai-chat-turbo-engine/src/config";
import { createComposerUtils } from "../scripts/ai-chat-turbo-engine/src/core/composer";

function makeVisible<T extends HTMLElement>(element: T): T {
  Object.defineProperty(element, "getClientRects", {
    configurable: true,
    value: () => [{ width: 20, height: 20 }],
  });
  return element;
}

function wrap(element: HTMLElement, levels: number): HTMLElement {
  let node = element;
  for (let index = 0; index < levels; index++) {
    const parent = document.createElement("div");
    parent.append(node);
    node = parent;
  }
  return node;
}

function createEditor(): HTMLDivElement {
  const editor = document.createElement("div");
  editor.className = "ql-editor";
  editor.setAttribute("contenteditable", "true");
  editor.textContent = "hello";
  return editor;
}

function createSendControl(): HTMLDivElement {
  const control = document.createElement("div");
  control.id = "yuanbao-send-btn";
  control.setAttribute("aria-label", "发送");
  return makeVisible(control);
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("send control lookup", () => {
  it("uses a declared control that sits outside the composer container", () => {
    const editor = createEditor();
    const root = wrap(editor, 6);
    const control = createSendControl();
    root.append(control);
    document.body.append(root);

    const composer = createComposerUtils({ currentPlatform: PLATFORMS.yuanbao });

    expect(composer.findSendControl(editor)).toBe(control);
  });

  it("still prefers a declared control inside the same composer", () => {
    // The far composer comes first in document order, so a naive first match
    // would press the wrong control.
    const farEditor = createEditor();
    const farRoot = wrap(farEditor, 6);
    const far = createSendControl();
    farRoot.append(far);
    document.body.append(farRoot);

    const editor = createEditor();
    const root = wrap(editor, 2);
    const sibling = createSendControl();
    root.append(sibling);
    document.body.append(root);

    const composer = createComposerUtils({ currentPlatform: PLATFORMS.yuanbao });

    expect(composer.findSendControl(editor)).toBe(sibling);
  });

  it("picks the control of the panel that owns the editor", () => {
    // Both panels declare the same id and sit at the same relative depth, so
    // document order alone would hand the editor the other panel's control.
    const farEditor = createEditor();
    const farRoot = wrap(farEditor, 6);
    const far = createSendControl();
    farRoot.append(far);
    document.body.append(farRoot);

    const editor = createEditor();
    const root = wrap(editor, 6);
    const own = makeVisible(createSendControl());
    root.append(own);
    document.body.append(root);

    const composer = createComposerUtils({ currentPlatform: PLATFORMS.yuanbao });

    expect(composer.findSendControl(editor)).toBe(own);
  });

  it("does not borrow a declared control from an unrelated subtree", () => {
    // A submit button in a login dialog must never become the composer's send
    // control just because it is the first declared match in the document.
    const editor = createEditor();
    document.body.append(wrap(editor, 6));

    const dialog = document.createElement("div");
    dialog.append(createSendControl());
    document.body.append(dialog);

    const composer = createComposerUtils({ currentPlatform: PLATFORMS.yuanbao });

    expect(composer.findSendControl(editor)).toBe(null);
  });
});

describe("atomic text insertion", () => {
  it("writes one paragraph per line into a paragraph editor", () => {
    // Quill (Yuanbao's `ql-editor`) describes its document as one block per
    // line. A single `white-space: pre-wrap` div instead leaves the editor's
    // line model contradicting its DOM, which misplaces the next Shift+Enter
    // break and lets the next Backspace delete a whole blank line.
    const editor = createEditor();
    document.body.append(editor);
    const composer = createComposerUtils({
      currentPlatform: PLATFORMS.yuanbao,
    });

    composer.insertTextAtomic(editor, "第一段\n第二段");

    const paragraphs = Array.from(editor.children);
    expect(paragraphs.map((node) => node.tagName)).toEqual(["P", "P"]);
    expect(paragraphs.map((node) => node.textContent)).toEqual([
      "第一段",
      "第二段",
    ]);
  });

  it("keeps a blank line as the editor's own empty paragraph", () => {
    const editor = createEditor();
    document.body.append(editor);
    const composer = createComposerUtils({
      currentPlatform: PLATFORMS.yuanbao,
    });

    composer.insertTextAtomic(editor, "第一段\n\n第三段");

    const paragraphs = Array.from(editor.children);
    expect(paragraphs).toHaveLength(3);
    expect(paragraphs[1].innerHTML).toBe("<br>");
  });

  it("clears a paragraph editor to a single empty paragraph", () => {
    const editor = createEditor();
    document.body.append(editor);
    const composer = createComposerUtils({
      currentPlatform: PLATFORMS.yuanbao,
    });

    composer.insertTextAtomic(editor, "");

    expect(editor.children).toHaveLength(1);
    expect(editor.firstElementChild?.tagName).toBe("P");
    expect(editor.textContent).toBe("");
  });

  it("offers a paragraph editor paragraph markup, never raw newlines", () => {
    // Chrome's `insertHTML` runs through the host's own paste pipeline, so the
    // markup decides the blots the editor ends up with. Paragraphs map back to
    // paragraphs; a pre-wrap div with embedded newline characters would not.
    const editor = createEditor();
    document.body.append(editor);
    const commands: string[] = [];
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: (command: string, _show: boolean, value?: string) => {
        commands.push(`${command}:${value ?? ""}`);
        return false;
      },
    });

    try {
      const composer = createComposerUtils({
        currentPlatform: PLATFORMS.yuanbao,
      });
      composer.insertTextAtomic(editor, "第一段\n\n第三段");
    } finally {
      Reflect.deleteProperty(document, "execCommand");
    }

    const insertHtml = commands.find((call) => call.startsWith("insertHTML:"));
    expect(insertHtml).toBe("insertHTML:<p>第一段</p><p><br></p><p>第三段</p>");
  });

  it("collapses the caret to the end instead of leaving it selecting everything", () => {
    // A host that ignores the commands keeps the applier's select-all range;
    // its next Shift+Enter then breaks at the top of the document and the next
    // Backspace deletes the leading block.
    const editor = createEditor();
    document.body.append(editor);
    const composer = createComposerUtils({
      currentPlatform: PLATFORMS.yuanbao,
    });

    composer.insertTextAtomic(editor, "第一段\n第二段");

    const selection = window.getSelection();
    expect(selection?.rangeCount).toBe(1);
    expect(selection?.isCollapsed).toBe(true);
    expect(selection?.anchorNode).toBe(editor.lastElementChild);
  });

  it("recognizes a stop control and an ordinary send control", () => {
    const composer = createComposerUtils({
      currentPlatform: PLATFORMS.yuanbao,
    });
    const stop = document.createElement("button");
    stop.className = "SendButton_sendStop__Qj6Ko";
    stop.setAttribute("aria-label", "停止生成");
    const send = createSendControl();

    expect(composer.isStopControl(stop)).toBe(true);
    expect(composer.isStopControl(send)).toBe(false);
  });
});

describe("keyboard submit fallback", () => {
  function collectEnterPresses(input: HTMLElement): KeyboardEvent[] {
    const seen: KeyboardEvent[] = [];
    input.addEventListener("keydown", (event) => {
      seen.push(event as KeyboardEvent);
    });
    return seen;
  }

  it("does not replay a plain Enter where Enter already means send", () => {
    const editor = createEditor();
    document.body.append(editor);
    const seen = collectEnterPresses(editor);

    const composer = createComposerUtils({ currentPlatform: PLATFORMS.yuanbao });

    expect(composer.fallbackKeyboardSubmit(editor)).toBe(false);
    expect(seen).toHaveLength(0);
  });

  it("keeps the legacy Enter replay on platforms without the opt-in", () => {
    const editor = createEditor();
    document.body.append(editor);
    const seen = collectEnterPresses(editor);

    const composer = createComposerUtils({
      currentPlatform: PLATFORMS.chatgpt,
    });

    expect(composer.fallbackKeyboardSubmit(editor)).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0].key).toBe("Enter");
  });
});
