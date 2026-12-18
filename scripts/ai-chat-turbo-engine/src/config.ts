export const HUD_ID = "ai-turbo-extreme-hud";
export const STYLE_ID = "ai-turbo-engine-styles";
/**
 * Roots of the engine's own UI. Their subtrees hold the engine's rendering,
 * never a site message, so document-wide scans skip them. The text preview is
 * one of them: it paints a payload inside a `pre`, and a code scan that treats
 * that `pre` as a site code block folds it to a preview height, which leaves a
 * long file unscrollable.
 */
export const ENGINE_UI_SELECTOR = `#${HUD_ID}, #ai-turbo-vf-tray, #ai-turbo-vf-preview-modal, .ai-turbo-modal-backdrop, .ai-turbo-text-preview`;
export const CODE_COLLAPSE_HEIGHT = 300;
export const CODE_PREVIEW_HEIGHT = 200;
export const DEFAULT_MESSAGE_LIMIT = 60;
export const MESSAGE_LIMIT_MIN = 10;
export const MESSAGE_LIMIT_MAX = 999;
export const DEFAULT_TOKEN_LIMIT = 300_000;
export const TOKEN_LIMIT_MIN = 0;
export const TOKEN_LIMIT_MAX = 2_000_000;
export const SIDEBAR_PEEK_DELAY_MIN = 0;
export const SIDEBAR_PEEK_DELAY_MAX = 2000;
export const SIDEBAR_PEEK_SHOW_DELAY_MS = 180;
export const SIDEBAR_PEEK_HIDE_DELAY_MS = 160;
export const LOAD_WARNING_RATIO = 0.7;
export const LOAD_RING_RADIUS = 16.2;
export const LOAD_RING_CIRCUMFERENCE = 2 * Math.PI * LOAD_RING_RADIUS;
export const TURN_MARKER_ATTRIBUTES = new Set([
  "data-testid",
  "data-test-id",
  "data-turn",
  "data-turn-key",
  "data-message-author-role",
  "data-message-role",
  "data-conversation-role",
  "data-role",
  "data-content-search-unit-key",
  "data-content-search-turn-key",
  "data-thread-find-target",
  "data-conversation-transcript",
  "data-user-message-bubble",
  "data-chatgpt-agent-turn-start",
  "data-app-shell-main-surface",
]);
export const CHATGPT_SHELL_ROOT_SELECTOR =
  '[data-app-shell-main-surface] [data-thread-find-target="conversation"]';
export const CHATGPT_SHELL_TURN_SELECTOR =
  '[data-app-shell-main-surface] [data-thread-find-target="conversation"] [data-turn-key]';
export const CHATGPT_TRANSCRIPT_ROOT_SELECTOR = "ol[data-conversation-transcript]";
export const CHATGPT_TRANSCRIPT_MESSAGE_SELECTOR =
  "ol[data-conversation-transcript] > li[data-message-role]";
export const CHATGPT_CODE_CARD_BOUNDARY_SELECTOR = [
  "[data-turn-key]",
  '[data-testid^="conversation-turn-"]',
  "article[data-turn]",
  "section[data-turn]",
  'li[data-message-role="assistant"]',
  '[data-message-author-role="assistant"]',
].join(", ");
export const CHATGPT_CODE_HEADER_MARKER_SELECTOR = [
  ".code-block-decoration",
  '[data-testid*="code-block-header" i]',
  '[data-testid*="code-block-toolbar" i]',
  '[class*="code-block-header" i]',
  '[class*="code-header" i]',
  '[class*="code-toolbar" i]',
  'button[aria-label*="copy code" i]',
  'button[title*="copy code" i]',
  '[data-testid*="copy-code" i]',
  'button[aria-label*="复制代码"]',
  'button[title*="复制代码"]',
].join(", ");
export const CHATGPT_CODE_CARD_MAX_ANCESTORS = 10;
export const SEARCH_PREVIEW_LIMIT = 180;
export const SEARCH_LIMIT = 10;
export const STORAGE_KEY_POS = "ai_turbo_pill_pos";
/** Screen edge the HUD is docked to, absent when it floats freely. */
export const STORAGE_KEY_DOCK = "ai_turbo_hud_dock";
export const STORAGE_KEY_CONFIG = "ai_turbo_engine_config";
/** Cumulative per-conversation token ledger, keyed by chat route. */
export const STORAGE_KEY_TOKEN_LEDGER = "ai_turbo_token_ledger";
export const VIRTUAL_FILE_THRESHOLD = 1500;
/** Gap in px between the composer top edge and a sibling that belongs to it. */
export const COMPOSER_VISUAL_GAP = 48;
/** How many composer ancestors to walk when measuring visible bounds. */
export const COMPOSER_VISUAL_MAX_DEPTH = 5;
export const STREAMING_IDLE_DELAY = 1500;
export const THROTTLE_INTERVAL = 80;
/** Delay before incremental text re-indexing of changed turns. */
export const TEXT_INDEX_INTERVAL = 450;
/** Debounce for writing the cumulative token ledger to localStorage. */
export const TOKEN_LEDGER_SAVE_DELAY = 800;
/** A message that stopped changing for this long is final and marked settled. */
export const TOKEN_SETTLE_DELAY = 2000;
export const TOKEN_COUNT_START_DELAY = 1200;
export const TOKEN_COUNT_SLICE = 12;
/** Wall-clock budget for one incremental text extraction slice. */
export const TEXT_INDEX_FRAME_BUDGET = 8;
/** Throttle for code block re-scan after content mutations. */
export const CODE_SCAN_INTERVAL = 250;
/** Retry cadence for turn discovery while no turn is indexed yet. */
export const TURN_DISCOVERY_RETRY_INTERVAL = 1000;
export const CODE_FENCE = "\x60\x60\x60";

export const VF_TOKEN_START = "[[TURBO_VFILE_START:";
export const VF_TOKEN_END = ":TURBO_VFILE_END]]";
export const VF_REGEX =
  /\[\[TURBO_VFILE_START:([^|\r\n]+)\|(\d+)\|(\d+):TURBO_VFILE_END\]\]/;
export const HANDOFF_STORAGE_KEY = "ai_turbo_handoff_restore";
export const TAKEOVER_INTENT_STORAGE_KEY = "ai_turbo_new_chat_takeover";
export const PLAIN_HANDOFF_START = "[META]";
export const PLAIN_HANDOFF_END = "[END]";
export const PLAIN_HANDOFF_SECTIONS = [
  "[META]",
  "[TASK]",
  "[DECISIONS]",
  "[PROGRESS]",
  "[ROLE]",
  "[CONTEXT]",
  "[OPEN_ISSUES]",
  "[KEY_ENTITIES]",
  "[HANDOFF_NOTES]",
  "[END]",
];
export const PLAIN_HANDOFF_TOLERANCE = 1;
export const REASONING_SELECTOR = [
  "model-thoughts",
  ".thoughts-container",
  ".thoughts-content",
  "[data-test-id*='thought' i]",
  "[data-testid*='thought' i]",
  "[data-testid*='reasoning' i]",
  "[data-testid*='thinking' i]",
  "[class*='reasoning' i]",
  "[class*='thinking' i]",
  "[class*='thought-process' i]",
  "[aria-label*='reasoning' i]",
  "[aria-label*='thinking' i]",
  "[aria-label*='思考']",
  "[aria-label*='推理']",
  "[data-type='reasoning']",
].join(", ");

export const STORAGE_KEY_REASONING = "ai_turbo_reasoning_memory";
export const STORAGE_KEY_TOOL_MEMORY = "ai_turbo_tool_memory";
export const STORAGE_KEY_YUANBAO_SELECTION = "ai_turbo_yuanbao_selection";
export const STORAGE_KEY_RESTORE_CHOICE = "ai_turbo_restore_choice";
export const YUANBAO_MODEL_TRIGGER_SELECTOR =
  "[data-thinking-mode-switcher-trigger]";
export const YUANBAO_MODEL_ROW_SELECTOR = "[aria-label='选择模型']";
export const YUANBAO_MODEL_MENU_SELECTOR =
  "[role='menu'][aria-label='模型列表']";
export const YUANBAO_MODE_LABEL_SELECTOR = "[data-input-label='model']";
export const REASONING_CONTROL_PATTERN =
  /深度思考|深度推理|思考|推理|思维链|thinking|reasoning|think harder|effort|智商|extended thinking/i;
export const REASONING_CONTROL_SELECTOR = [
  "button",
  "input[type='checkbox']",
  "input[type='radio']",
  "[role='button']",
  "[role='switch']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='menuitemradio']",
  "[role='menuitem']",
  "[role='option']",
  "[aria-pressed]",
  "[aria-checked]",
  "[data-state]",
].join(", ");
// ChatGPT keeps the reasoning controls beside the prompt input. The custom
// marker is preferred; the reasoning module also locates native form roots.
export const CHATGPT_COMPOSER_SELECTOR = "[data-chatgpt-composer]";
export const CHATGPT_REASONING_MENU_SELECTOR =
  "[role='menu'], [role='listbox'], [role='radiogroup']";
export const CHATGPT_MENU_AUTOFOCUS = {
  mount: "focusScope.autoFocusOnMount",
  unmount: "focusScope.autoFocusOnUnmount",
} as const;
export const REASONING_MENU_SELECTOR =
  "[role='menu'], [role='listbox'], [role='dialog'], [role='radiogroup'], [data-radix-popper-content-wrapper], [data-floating-ui-portal]";
export const NAVIGATION_CHROME_SELECTOR = [
  "nav",
  "aside",
  "[role='navigation']",
  "#app-shell-sidebar",
  "[data-testid*='sidebar' i]",
  // ChatGPT's main column carries layout CSS variables such as
  // `--sidebar-width` in its class attribute, so a substring match would
  // treat the whole conversation area as navigation chrome. Only class
  // tokens that name the sidebar itself count.
  "[class~='sidebar' i]",
].join(", ");
// 弹层里可能被选中的项：只用于找回上次的选项，不依赖任何文案关键词
export const CHOICE_OPTION_SELECTOR =
  "[aria-checked], [aria-selected], [role='menuitemradio'], [role='radio'], [role='option'], [role='menuitem'], button, a";
// 只带单选语义的项：普通菜单项不算，避免把“工具菜单”当成强度选择
export const CHOICE_RADIO_SELECTOR =
  "[aria-checked], [aria-selected], [role='menuitemradio'], [role='radio']";

// Yuanbao composer "add tools" entry. It carries aria-expanded like the
// reasoning pickers, so the reasoning recorder must exclude it explicitly.
export const TOOL_TRIGGER_SELECTOR =
  '[data-new-input-control="add-tools-trigger"]';
export const TOOL_TRIGGER_CONTAINER_SELECTOR =
  '[data-new-input-control="add-tools"]';
// Yuanbao's real one-shot tools (AI writing, painting, search, ...) live in a
// separate row. The selected tool is mirrored as a removable chip in the
// composer, which is the only reliable source of the selected application id.
export const ATOMIC_ACTIONS_SELECTOR =
  '[data-new-input-control="atomic-actions"]';
export const ATOMIC_TOOL_ITEM_SELECTOR = `${ATOMIC_ACTIONS_SELECTOR} [data-application-id]`;
export const ATOMIC_TOOL_CHIP_SELECTOR =
  '[data-new-input-control="selected-atomic-action"][data-application-id]';
export const ATOMIC_TOOL_MENU_SELECTOR = `${ATOMIC_ACTIONS_SELECTOR} [role='menu']`;
export const TOOL_POPUP_SELECTOR = [
  "[role='menu']",
  "[role='listbox']",
  "[role='dialog']",
  "[role='radiogroup']",
  "[data-radix-popper-content-wrapper]",
  "[data-floating-ui-portal]",
].join(", ");
export const TOOL_ROW_SELECTOR = [
  "[role='menuitemcheckbox']",
  "[role='menuitemradio']",
  "[role='checkbox']",
  "[role='option']",
  "[aria-checked]",
  "[aria-pressed]",
  "[aria-selected]",
  "[data-state='checked']",
  "[data-state='unchecked']",
  "button",
].join(", ");

/** Rows that expose a switch state on the row itself. */
export const TOOL_TOGGLE_ROW_SELECTOR = [
  "[role='menuitemcheckbox']",
  "[role='menuitemradio']",
  "[role='checkbox']",
  "[role='option']",
  "[aria-checked]",
  "[aria-pressed]",
  "[aria-selected]",
  "[data-state='checked']",
  "[data-state='unchecked']",
].join(", ");

export function isToolControlElement(node: unknown): boolean {
  if (!(node instanceof Element)) return false;
  return Boolean(
    node.closest(TOOL_TRIGGER_SELECTOR) ||
      node.closest(TOOL_TRIGGER_CONTAINER_SELECTOR) ||
      node.closest(ATOMIC_ACTIONS_SELECTOR) ||
      node.closest(ATOMIC_TOOL_CHIP_SELECTOR),
  );
}

export const BLOCK_TEXT_TAGS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "DD",
  "DIV",
  "DL",
  "DT",
  "FIELDSET",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "SECTION",
  "TABLE",
  "TBODY",
  "TD",
  "TH",
  "THEAD",
  "TR",
  "UL",
]);

export interface PlatformDefinition {
  readonly name: string;
  readonly newChatShortcut: `/${string}`;
  /**
   * Hostname suffixes where this platform lives. The userscript header and
   * runtime detection both read this list, so a new site is declared once.
   */
  readonly hosts: readonly string[];
  /**
   * Platform-only selectors for the new chat button, tried before the shared
   * label-based list. Needed when a site renders the button as a bare
   * `div[role="button"]` with no accessible name, so the shared selectors
   * would either miss it or press a sibling carrying the same classes.
   */
  readonly newChatControlSelectors?: readonly string[];
  /**
   * Shared hosts that only serve one platform under a path prefix, such as
   * x.com/i/grok. Keys are hostname suffixes, values are required prefixes.
   */
  readonly hostPaths?: Readonly<Record<string, string>>;
  /**
   * Set when the blank route doubles as the composer, so a draft typed on it
   * survives a reload. Z.ai restores the textarea from its own storage key
   * and DeepSeek keeps the draft in memory across the same-URL navigation,
   * so both need the blank route re-entered rather than only claimed.
   */
  readonly blankRouteReset?: boolean;
  /**
   * Storage keys holding the site's own composer draft, dropped before the
   * blank route is re-entered. Empty on sites that keep the draft in memory.
   */
  readonly draftStorageKeys?: readonly string[];
  /** The site renders turns as custom elements that own their own frames. */
  readonly nativeTurnRoots?: boolean;
  /**
   * The site keeps conversation turns in a shell/transcript container whose
   * structure is worth resolving before the generic selector query.
   */
  readonly shellTurnRoots?: boolean;
  /** Code blocks expose a ChatGPT-style outer card with a header toolbar. */
  readonly codeCardChrome?: boolean;
  /** Streaming repaints the whole transcript, so host motion is paused. */
  readonly quietMotion?: boolean;
  readonly supportsToolMemory?: boolean;
  readonly sidebar?: SidebarPeekDefinition;
  readonly turnSelectors: readonly string[];
  readonly turnSelectorGroups?: readonly (readonly string[])[];
  readonly userTurnSelectors?: readonly string[];
  readonly userContentSelectors?: readonly string[];
  readonly codeSelectors: readonly string[];
  readonly contentSelectors: readonly string[];
  readonly inputSelectors: readonly string[];
  readonly sendButtonSelectors: readonly string[];
  /**
   * The site keeps a soft newline on a bare Enter. When set, a plain Enter in
   * the composer is treated as a send intent and the engine clicks the send
   * control instead, while `Shift+Enter` still falls through to the site for a
   * line break. Left unset on sites whose own Enter already sends.
   */
  readonly enterToSend?: boolean;
  /**
   * The host's editor keeps the clipboard's HTML flavour, so text copied from
   * the page pastes as a quote block (or with the source's bold/links). When
   * set, a paste in the composer is reduced to its plain-text flavour before
   * the host sees it. Left unset on hosts whose paste is already plain.
   */
  readonly pastePlainText?: boolean;
  /**
   * The host's paste handler drops file payloads that its drop uploader accepts.
   * When enabled, file pastes are bridged to that existing drop contract.
   */
  readonly bridgeClipboardFilesToDrop?: boolean;
  /**
   * Single-message character cap enforced by the composer. `null` when the
   * host does not declare or need a hard cap. The engine uses this only to
   * plan oversized virtual-file payloads, never to split ordinary typing.
   */
  readonly composerTextLimit?: number;
}

/**
 * Describes the native navigation rail used by the hover peek. The rail is
 * never cloned or rebuilt: the engine only marks it while it is collapsed and
 * lets CSS widen it to a capped width.
 */
export interface SidebarPeekDefinition {
  readonly selectors: readonly string[];
  readonly triggers?: readonly string[];
  readonly peekWidth?: number;
  readonly collapsedMaxWidth?: number;
  /**
   * Negative margin that cancels the width growth when the rail's parent
   * clips overflow, so the engine cannot measure the row itself.
   */
  readonly shift?: number;
  /**
   * Descendants whose inline hidden display declaration has to be lifted while
   * the rail peeks. The value is replaced with display: flex !important and the
   * original declaration is restored on leave.
   */
  readonly reveal?: readonly string[];
  /**
   * Set when the site keeps the whole rail at display: none instead of
   * shrinking it. The peek then treats a zero-width rail as collapsed and
   * lifts its inline display for the hovered moment.
   */
  readonly revealRail?: boolean;
  /**
   * Chrome outside the rail that overlaps it while the rail is hidden, such as
   * DeepSeek's floating toolbar. Each match is made transparent and
   * click-through for the hovered moment so the revealed rail keeps its own
   * controls and its header stays readable.
   */
  readonly suppress?: readonly string[];
  /**
   * Inner shells that keep the rail's content at the collapsed width. Each
   * match inside the rail is stretched to the peek width while the peek is
   * open and restored from its exact inline snapshot on leave, so a wide rail
   * without a wide scroller does not leave the panel half empty.
   */
  readonly shells?: readonly string[];
  /**
   * Sites that only render their history rows in the expanded state. The peek
   * presses the site's own expand control after showing the rail and presses
   * the collapse control when the pointer leaves, so the rows keep the site's
   * own data and listeners. The width cap still keeps the panel narrow.
   */
  readonly nativeExpand?: {
    readonly expand: string;
    readonly collapse: string;
  };
  /**
   * Drive the whole peek through the site's own control instead of writing
   * geometry. On by default whenever nativeExpand is declared: the panel the
   * user sees is then the site's own expanded rail, with its real rows, row
   * actions and animations. Set false only for a site whose control ignores
   * scripted presses and still needs the CSS widening as a fallback.
   */
  readonly nativeOnly?: boolean;
}

export const PLATFORMS = {
  chatgpt: {
    name: "ChatGPT",
    newChatShortcut: "/",
    hosts: ["chatgpt.com", "chat.openai.com"],
    /*
     * ChatGPT's sidebar id for the new chat button, declared here rather than
     * in the shared list because an element id is one site's own convention:
     * Z.ai reuses this exact id for its Home button, so a shared match would
     * navigate home instead of opening a conversation there. Keep it scoped
     * to this host so it can be dropped the day ChatGPT stops shipping it.
     */
    newChatControlSelectors: ["#sidebar-new-chat-button"],
    shellTurnRoots: true,
    codeCardChrome: true,
    sidebar: {
      selectors: ["aside.app-shell-left-panel"],
      triggers: [
        'button[aria-label="显示侧边栏"]',
        'button[aria-label*="Show sidebar" i]',
        'button[aria-label*="Expand sidebar" i]',
      ],
      // The expanded panel is mounted but its scroller keeps an inline
      // display: none !important until the site opens it itself.
      reveal: ["#app-shell-sidebar > div:nth-child(2) > div:first-child"],
      // The collapsed rail mounts the expanded list behind an inline
      // display:none and its renderer writes that rule back on the next
      // commit, so a reveal alone loses the list again. The peek presses the
      // site's own expand control: the site then owns the opened state and
      // the rows keep their data and listeners.
      nativeExpand: {
        expand:
          'button[aria-label="显示侧边栏"], button[aria-label*="Show sidebar" i], button[aria-label*="Expand sidebar" i]',
        collapse:
          'button[aria-label="隐藏侧边栏"], button[aria-label*="Hide sidebar" i], button[aria-label*="Close sidebar" i]',
      },
      // The rail host grows but the panel column keeps a collapsed width and
      // its own scroller clips the labels, so both are stretched with it.
      shells: ["#app-shell-sidebar", "#app-shell-sidebar > div:nth-child(2)"],
      peekWidth: 340,
      collapsedMaxWidth: 96,
    },
    turnSelectorGroups: [
      [CHATGPT_SHELL_TURN_SELECTOR],
      [CHATGPT_TRANSCRIPT_MESSAGE_SELECTOR],
      [
        '[data-testid^="conversation-turn-"]',
        "article[data-turn]",
        "section[data-turn]",
      ],
      [
        '[data-message-author-role="user"]',
        '[data-message-author-role="assistant"]',
        '[data-message-role="user"]',
        '[data-message-role="assistant"]',
        '[data-role="user"]',
        '[data-role="assistant"]',
      ],
      [
        '[data-content-search-unit-key$=":user"]',
        '[data-content-search-unit-key$=":assistant"]',
      ],
      ["[data-turn-key]"],
    ],
    turnSelectors: [
      CHATGPT_SHELL_TURN_SELECTOR,
      CHATGPT_TRANSCRIPT_MESSAGE_SELECTOR,
      '[data-testid^="conversation-turn-"]',
      "article[data-turn]",
      "section[data-turn]",
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
      '[data-message-role="user"]',
      '[data-message-role="assistant"]',
      '[data-role="user"]',
      '[data-role="assistant"]',
      '[data-content-search-unit-key$=":user"]',
      '[data-content-search-unit-key$=":assistant"]',
      "[data-turn-key]",
    ],
    userTurnSelectors: [
      '[data-message-author-role="user"]',
      '[data-role="user"]',
      '[data-content-search-unit-key$=":user"]',
      '[data-user-message-bubble="true"]',
      '[data-testid="collapsible-user-message-root"]',
      '[data-testid*="user-message"]',
      '[class*="user-message"]',
    ],
    userContentSelectors: [
      '[data-testid="collapsible-user-message-root"]',
      ".whitespace-pre-wrap",
      '[data-user-message-bubble="true"]',
      '[data-content-search-unit-key$=":user"]',
      '[data-message-author-role="user"]',
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".markdown",
      ".prose",
      '[class*="markdown"]',
      ".whitespace-pre-wrap",
      '[data-content-search-unit-key$=":assistant"]',
      '[data-message-author-role="assistant"]',
      '[data-testid="message-content"]',
    ],
    inputSelectors: [
      'form[data-chatgpt-composer] [contenteditable="true"][role="textbox"]',
      'form[data-chatgpt-composer] [contenteditable="true"]',
      '[data-chatgpt-composer] [contenteditable="true"]',
      'div.ProseMirror[contenteditable="true"][role="textbox"]',
      "#prompt-textarea",
      'textarea[name="prompt-textarea"]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      "textarea",
    ],
    sendButtonSelectors: [
      'form[data-chatgpt-composer] button[type="submit"]',
      'form[data-chatgpt-composer] button[data-testid*="send" i]',
      'form[data-chatgpt-composer] button[aria-label*="Send" i]',
      'form[data-chatgpt-composer] button[aria-label*="发送"]',
      '[data-chatgpt-composer] button[data-testid*="send" i]',
      '[data-chatgpt-composer] button[aria-label*="Send" i]',
      'button[data-testid="send-button"]',
      'button[data-testid="fruitjuice-send-button"]',
      'button[data-testid="composer-send-button"]',
      'button[data-testid*="send-button" i]',
      'button[data-testid*="send" i]',
      'button[aria-label="Send prompt"]',
      'button[aria-label*="Send prompt" i]',
      'button[aria-label*="Send message" i]',
      'button[aria-label*="Send" i]',
      'button[aria-label*="发送"]',
      'button[title*="Send" i]',
      'button[type="submit"]',
    ],
  },
  gemini: {
    name: "Gemini",
    newChatShortcut: "/app",
    hosts: ["gemini.google.com"],
    nativeTurnRoots: true,
    quietMotion: true,
    sidebar: {
      selectors: ["bard-sidenav", ".bard-sidenav", "side-navigation"],
      triggers: [
        '[data-test-id="side-nav-sparkle-button"]',
        '[data-test-id="side-nav-menu-button"]',
        ".side-nav-menu-button",
        'button[aria-label*="打开边栏"]',
        'button[aria-label*="收起边栏"]',
        'button[aria-label*="侧边栏"]',
      ],
      // Gemini builds its history rows only after the native open control is
      // pressed; a wider collapsed rail shows the labels but no rows.
      nativeExpand: {
        expand:
          'button[aria-label*="打开边栏"], button[aria-label*="Open sidebar" i]',
        collapse:
          'button[aria-label*="关闭边栏"], button[aria-label*="Close sidebar" i]',
      },
      // The history container and its scrollport are pinned to the collapsed
      // width; the native open control alone leaves both at the old size.
      shells: [
        "bard-sidenav",
        ".sidenav-with-history-container",
        ".overflow-container",
      ],
      // Matches the width the site paints after its own open control runs.
      // A narrower cap leaves the pointer band short while the panel animates
      // in, so a cursor already over the visible column reads as outside it.
      peekWidth: 288,
      collapsedMaxWidth: 96,
    },
    turnSelectorGroups: [
      ["user-query", "model-response"],
      ['[data-test-id="user-query"]', '[data-test-id="model-response"]'],
      [
        ".user-query",
        ".model-response",
        ".user-query-container",
        ".model-response-container",
      ],
    ],
    turnSelectors: [
      "user-query",
      "model-response",
      '[data-test-id="user-query"]',
      '[data-test-id="model-response"]',
      ".user-query",
      ".model-response",
      ".user-query-container",
      ".model-response-container",
    ],
    userTurnSelectors: [
      "user-query",
      '[data-test-id="user-query"]',
      ".user-query",
      ".user-query-container",
    ],
    codeSelectors: ["code-block", "pre"],
    contentSelectors: [
      ".query-text",
      ".user-query-text",
      "[class*='query-content']",
      ".model-response-text",
      "message-content",
      ".message-content",
      ".markdown",
      ".md-content",
      ".response-content",
    ],
    inputSelectors: [
      "rich-textarea .ql-editor",
      "rich-textarea div[contenteditable='true']",
      ".rich-textarea div[contenteditable='true']",
      "div[contenteditable='true'][role='textbox']",
      "div[contenteditable='true']",
      "textarea",
    ],
    sendButtonSelectors: [
      "button.send-button",
      'button[aria-label*="Send message"]',
      'button[aria-label*="发送消息"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
      'button[aria-label*="提交"]',
      ".send-button-container button",
      "rich-textarea + * button",
    ],
  },
  grok: {
    name: "Grok",
    newChatShortcut: "/",
    hosts: ["grok.com"],
    hostPaths: { "x.com": "/i/grok" },
    sidebar: {
      selectors: ["#app-sidebar", 'aside[aria-label="应用导航"]'],
      triggers: ['button[aria-label="切换侧边栏"]'],
      // Grok keeps a zero-width slot until its own toggle runs, and only the
      // expanded state renders the history rows. The peek presses that toggle
      // and presses it again on leave. The rail overlays the chat column
      // instead of pushing it, so no negative margin is needed.
      nativeExpand: {
        expand: 'button[aria-label="切换侧边栏"]',
        collapse: 'button[aria-label="切换侧边栏"]',
      },
      peekWidth: 254,
      collapsedMaxWidth: 96,
    },
    turnSelectors: [
      'div[data-testid*="message-container"]',
      'div[data-testid*="conversation-turn"]',
      'div[class*="message-bubble"]',
    ],
    codeSelectors: ["pre"],
    contentSelectors: ['div[class*="message-content"]', 'div[dir="auto"]'],
    inputSelectors: ["textarea", 'div[contenteditable="true"]'],
    sendButtonSelectors: [
      'button[aria-label*="Grok"]',
      'button[type="submit"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
    ],
  },
  deepseek: {
    name: "DeepSeek",
    newChatShortcut: "/",
    hosts: ["chat.deepseek.com"],
    /*
     * DeepSeek renders the new chat button as a bare div with no role,
     * aria-label, title or text at all, so no shared heuristic and no label
     * pass can name it. A trusted `click()` on it does open a blank
     * conversation, but a synthetic click, a synthetic pointer sequence and
     * a synthetic keypress were each measured to do nothing, so the route
     * reset below is the only path the engine can drive itself.
     */
    blankRouteReset: true,
    sidebar: {
      selectors: [
        "div.b8812f16.a2f3d50e",
        // Fallbacks for a hash rotation. The rail is the second column of the
        // app row and the only column that owns a direct ds-scroll-area child.
        // A bare nth-child path used to match the floating toolbar instead,
        // which is 114x40 and would have been widened as if it were the rail.
        // The loose variant also caught a transcript body and the small
        // scroller next to a message, so it also requires the rail's own
        // buttons: the toolbar and the chat column have none of both.
        "#root > div > div > div > div:nth-child(2):has(> .ds-scroll-area)",
        '#root div:has(> .ds-scroll-area):has(.ds-button):not(.ds-scroll-area):not(.ds-markdown):not(:has(textarea))',
      ],
      triggers: [
        ".ca6d4be1 .ds-button",
        '#root div[role="button"][aria-label*="边栏"]',
        '#root > div > div > div > div > div:first-child [role="button"]',
      ],
      // The compact top bar is drawn over the hidden rail; once the rail is
      // revealed the bar covers its logo and would swallow the first presses.
      suppress: [".ca6d4be1"],
      // The site keeps the whole rail at display: none, so the peek has to
      // bring it back and cancel the full native width with a fixed margin.
      revealRail: true,
      shift: -261,
      peekWidth: 261,
      collapsedMaxWidth: 96,
    },
    turnSelectors: [
      ".ds-message",
      "div[data-um-id]",
      "div.dad65929",
      "div._4f9bf79",
      "div.d29f3d7d",
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
      '[data-role="user"]',
      '[data-role="assistant"]',
    ],
    userTurnSelectors: [
      '[data-message-author-role="user"]',
      '[data-role="user"]',
      "div[data-um-id]",
      "div.d29f3d7d",
      '[data-testid*="user-message"]',
      '[class*="user-message"]',
    ],
    userContentSelectors: [
      "._9663006 .fbb737a4",
      ".ds-markdown",
      "div[data-um-id]",
      '[data-testid*="user-message"]',
      '[class*="user-message"]',
    ],
    codeSelectors: ["pre", "code-block"],
    contentSelectors: [
      ".ds-markdown",
      ".markdown",
      ".prose",
      '[class*="markdown"]',
      '[class*="answer"]',
    ],
    inputSelectors: [
      "#chat-input",
      'textarea[data-testid="chat-input"]',
      'textarea[placeholder*="Send a message" i]',
      "textarea[placeholder]",
      'div[contenteditable="true"][role="textbox"]',
      "textarea",
      '[contenteditable="true"]',
    ],
    sendButtonSelectors: [
      'button[data-testid="send-button"]',
      'button[aria-label="Send message"]',
      'button[data-testid*="send"]',
      'button[type="submit"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
    ],
  },
  copilot: {
    name: "Microsoft Copilot",
    newChatShortcut: "/",
    hosts: ["copilot.com", "copilot.microsoft.com"],
    // The rail is a Fluent NavDrawer that the site widens itself. Its width
    // rule sits in the `application` cascade layer with !important, so the
    // stylesheet override joins the site's first layer instead. The rail
    // stays mounted and keeps its own listeners while peeking. Its history
    // list is only rendered once the drawer's own control opens it, so the
    // peek presses that control instead of leaving an empty wide column.
    sidebar: {
      selectors: [
        'div.fai-CopilotNavDrawer[role="navigation"]',
        'div.fui-NavDrawer[role="navigation"]',
      ],
      triggers: [
        '[data-testid="nav-toggle-button"]',
        'button[aria-label="展开边栏"]',
        'button[aria-label="折叠边栏"]',
        'button[aria-label*="Expand sidebar" i]',
        'button[aria-label*="Collapse sidebar" i]',
      ],
      nativeExpand: {
        expand:
          'button[aria-label="展开边栏"], button[aria-label*="Expand sidebar" i]',
        collapse:
          'button[aria-label="折叠边栏"], button[aria-label*="Collapse sidebar" i]',
      },
      peekWidth: 256,
      collapsedMaxWidth: 96,
    },
    turnSelectors: [
      "div.fai-UserMessage",
      "div.fai-CopilotMessage",
    ],
    userTurnSelectors: [
      "div.fai-UserMessage",
    ],
    userContentSelectors: [
      'div.fai-UserMessage [data-testid="chatOutput"]',
      'div.fai-UserMessage [class*="user-message"]',
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".fai-CopilotMessage__content",
      ".markdown",
      ".prose",
      ".ac-textBlock",
    ],
    inputSelectors: [
      'span.fai-EditorInput__input[role="textbox"]',
      'span.fai-EditorInput__input[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      "textarea[placeholder]",
      "textarea",
    ],
    sendButtonSelectors: [
      'button[aria-label="发送"]',
      'button.fai-SendButton',
      'button[aria-label*="Send" i]',
      'button[aria-label*="发送"]',
      'button[data-testid*="send"]',
      'button[type="submit"]',
    ],
  },
  perplexity: {
    name: "Perplexity",
    newChatShortcut: "/",
    hosts: ["perplexity.ai", "www.perplexity.ai"],
    sidebar: {
      selectors: ["div.w-sideBarWidth"],
      triggers: [
        'button[aria-label="展开侧边栏"]',
        'button[aria-label="打开侧边栏"]',
        'button[aria-label*="Expand sidebar" i]',
        'button[aria-label*="Open sidebar" i]',
      ],
      // Perplexity mounts the session list only after its own control opens
      // the column; a widened shell keeps the compact markup and shows just
      // the navigation rows. Its control ignores scripted presses in the
      // builds that were measured, so the press is best effort: when the site
      // honours it the thread titles appear, and when it does not the rail
      // still widens without fighting the page.
      nativeExpand: {
        expand:
          'button[aria-label="展开侧边栏"], button[aria-label*="Expand sidebar" i]',
        collapse:
          'button[aria-label="收起侧边栏"], button[aria-label*="Collapse sidebar" i]',
      },
      // Measured again on the live site: the control stays closed after a
      // scripted click, so a peek that only pressed it left the rail at 56px
      // and did nothing. The CSS widening stays the visible path here, and the
      // press stays best effort for the builds that do honour it.
      nativeOnly: false,
      peekWidth: 240,
      collapsedMaxWidth: 88,
    },
    turnSelectors: [
      '[data-testid="chat-message"]',
      '[data-testid*="chat-message"]',
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
    ],
    userTurnSelectors: [
      '[data-testid*="user-message"]',
      '[data-message-author-role="user"]',
      '[class*="user-message"]',
      '[class*="human"]',
    ],
    userContentSelectors: [
      '[data-testid*="user-message"]',
      '[class*="user-message"]',
      ".whitespace-pre-wrap",
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".prose",
      ".markdown",
      '[class*="prose"]',
      '[class*="message-content"]',
    ],
    inputSelectors: [
      "textarea[placeholder]",
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      "textarea",
    ],
    sendButtonSelectors: [
      'button[data-testid*="send"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
      'button[type="submit"]',
    ],
  },
  poe: {
    name: "Poe",
    newChatShortcut: "/",
    hosts: ["poe.com"],
    sidebar: {
      selectors: ['aside[class*="SidebarLayout_sidebar"]'],
      triggers: [
        'button[aria-label="切换侧边栏折叠"]',
        'button[aria-label*="Toggle sidebar" i]',
      ],
      // Poe's row wrapper keeps the rail in a flex row that clips overflow,
      // so the growth is cancelled by a fixed margin instead of a
      // measurement.
      shift: -180,
      // The rail only renders its conversation list after the site's own
      // toggle runs; widening the shell alone leaves the navigation icons.
      nativeExpand: {
        expand:
          'button[aria-label="切换侧边栏折叠"], button[aria-label*="Toggle sidebar" i]',
        collapse:
          'button[aria-label="切换侧边栏折叠"], button[aria-label*="Toggle sidebar" i]',
      },
      peekWidth: 248,
      collapsedMaxWidth: 88,
    },
    turnSelectors: [
      ".Message",
      ".ChatMessage",
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
    ],
    userTurnSelectors: [
      '[data-message-author-role="user"]',
      '[data-testid*="user-message"]',
      '[class*="UserMessage"]',
      '[class*="humanMessage"]',
    ],
    userContentSelectors: [
      '[data-testid*="user-message"]',
      '[class*="UserMessage"]',
      ".Message",
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".markdown",
      ".MessageContent",
      '[class*="messageContent"]',
      '[class*="message-content"]',
    ],
    inputSelectors: [
      "textarea[placeholder]",
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      "textarea",
    ],
    sendButtonSelectors: [
      'button[data-testid*="send"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
      'button[type="submit"]',
    ],
  },
  doubao: {
    name: "Doubao",
    newChatShortcut: "/chat/",
    hosts: ["doubao.com", "www.doubao.com"],
    sidebar: {
      selectors: ["nav.panel-fvxXfj", "#chat-route-main nav"],
      triggers: [
        'button[aria-label="显示侧栏"]',
        'button[aria-label="收起侧栏"]',
        "[data-sidebar-hover-trigger]",
      ],
      // The rail stays in the DOM at full width, slid out of its zero-width
      // column, so the peek has to undo the transform, the transparency and
      // the clip on that column.
      revealRail: true,
      peekWidth: 280,
      collapsedMaxWidth: 96,
    },
    turnSelectors: [
      '[data-testid="send_message"]',
      '[data-testid="receive_message"]',
      '[data-testid="message_text_content"]',
      '[data-testid="message_content"]',
      '[data-testid*="message_content"]',
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
    ],
    userTurnSelectors: [
      '[data-testid="send_message"]',
      '[data-testid*="user-message"]',
      '[data-message-author-role="user"]',
      '[data-message-role="user"]',
      '[data-role="user"]',
      '[class*="user-message"]',
    ],
    userContentSelectors: [
      '[data-testid="message_text_content"]',
      '[data-testid="message_content"]',
      '[data-testid*="user-message"]',
      '[class*="user-message"]',
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      '[data-testid="message_text_content"]',
      '[data-testid="message_content"]',
      '[data-testid*="message_content"]',
      ".markdown",
      '[class*="message-content"]',
    ],
    inputSelectors: [
      '[data-testid="chat_input_input"]',
      "#chat-input",
      "textarea[placeholder]",
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      "textarea",
    ],
    sendButtonSelectors: [
      '[data-testid="chat_input_send_button"]',
      'button[data-testid*="send"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
      'button[type="submit"]',
    ],
  },
  yuanbao: {
    name: "Tencent Yuanbao / 腾讯元宝",
    newChatShortcut: "/chat/",
    hosts: ["yuanbao.tencent.com"],
    supportsToolMemory: true,
    /*
     * Yuanbao inserts a soft newline on a bare Enter, so a message typed in the
     * composer cannot be sent from the keyboard alone. Treat plain Enter as a
     * send intent and keep `Shift+Enter` for line breaks.
     */
    enterToSend: true,
    /*
     * Copying text out of a Yuanbao answer and pasting it back arrives as
     * `insertFromPasteAsQuotation` and Quill renders it as a 引用 block, and a
     * copy that carries markup pastes bold/link formats the user did not ask
     * for. The composer therefore always receives the plain-text flavour.
     */
    pastePlainText: true,
    bridgeClipboardFilesToDrop: true,
    // Measured on the live composer: a 50,000-character `insertText` stayed,
    // while 50,001 characters was rejected as over the input limit.
    composerTextLimit: 50000,
    /*
     * Yuanbao wraps its new chat control in a `div[role="button"]` and only
     * names it through `aria-label`, so the shared `button[aria-label*=...]`
     * heuristics miss it. The entry is mounted inside the rail only once the
     * history list has loaded: a collapsed rail keeps the skeleton and no
     * entry at all, so the shortcut falls back to the `/chat/` route then.
     *
     * The fallback route is not a blank conversation: `/chat/`, `/chat/new`
     * and `/chat?projectId=` each redirect to the most recent conversation,
     * so a route reset would silently reopen it. The site's own control is
     * therefore the only reliable path, and it does work from a script: a
     * plain `.click()` on this element resets the conversation in the store
     * and pushes the blank route, verified end to end with a real keyboard
     * from inside a loaded conversation. The control looks inert on a tab
     * that is already blank, because there is nothing left to reset, which
     * is what made earlier probing read it as dead.
     */
    newChatControlSelectors: [".yb-new-chat-entry__item"],
    sidebar: {
      selectors: [".yb-nav__content-wrapper"],
      triggers: [
        '[aria-label="打开侧栏"]',
        '.yb-nav [aria-label="收起侧栏"]',
        ".yb-nav [data-testid*=\"sidebar\"]",
      ],
      // Yuanbao hides the whole wrapper with a transform and visibility on a
      // layer whose width is already laid out, so nothing has to be shifted.
      // The hidden wrapper only carries a skeleton: the history list is
      // mounted once the site's own trigger runs, so revealRail keeps showing
      // the layer while nativeExpand asks the site for the real rows.
      revealRail: true,
      nativeExpand: {
        expand: '[aria-label="打开侧栏"]',
        collapse: '[aria-label="收起侧栏"]',
      },
      peekWidth: 260,
      collapsedMaxWidth: 96,
    },
    turnSelectors: [
      ".agent-chat__list__item--human",
      ".agent-chat__list__item--ai",
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
    ],
    userTurnSelectors: [
      ".agent-chat__list__item--human",
      ".agent-chat__bubble--human",
      '[data-message-author-role="user"]',
      '[data-role="user"]',
    ],
    userContentSelectors: [
      ".agent-chat__bubble--human .hyc-content-text",
      ".agent-chat__bubble--human .agent-chat__bubble__content",
      ".agent-chat__bubble__content",
      '[data-message-author-role="user"]',
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".hyc-common-markdown-style",
      ".hyc-content-md-done",
      ".hyc-content-md",
      ".agent-chat__speech-text",
      ".agent-chat__bubble__content",
      ".hyc-content-text",
      '[data-message-author-role="assistant"]',
    ],
    inputSelectors: [
      '.agent-dialogue__content--common__input .ql-editor[contenteditable="true"]',
      '#search-bar .ql-editor[contenteditable="true"]',
      '.ql-editor[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      "textarea",
    ],
    sendButtonSelectors: [
      "#yuanbao-send-btn",
      '.agent-dialogue__content--common__input button[type="submit"]',
      'button[aria-label*="发送"]',
      'button[aria-label*="Send"]',
      'button[type="submit"]',
    ],
  },
  qwen: {
    name: "Qwen Chat",
    newChatShortcut: "/",
    hosts: ["chat.qwen.ai"],
    sidebar: {
      selectors: ["#sidebar.sidebar"],
      triggers: [
        'button[aria-label="切换侧边栏"]',
        'button[aria-label="展开侧边栏"]',
        'button[aria-label*="sidebar" i]',
      ],
      // Qwen unmounts its history list when the rail collapses: the 60px
      // rail keeps only two icon buttons, so widening that box shows an empty
      // panel. The peek presses the site's own toggle, which renders the
      // rows, and presses the same toggle on leave.
      nativeExpand: {
        expand:
          'button[aria-label="切换侧边栏"], button[aria-label="展开侧边栏"], button[aria-label*="Toggle sidebar" i]',
        collapse:
          'button[aria-label="切换侧边栏"], button[aria-label="收起侧边栏"], button[aria-label*="Toggle sidebar" i]',
      },
      peekWidth: 240,
      collapsedMaxWidth: 96,
    },
    turnSelectors: [
      ".chat-user-message-container",
      ".chat-user-message",
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
      '[data-message-author="user"]',
      '[data-message-author="assistant"]',
      '[data-role="user"]',
      '[data-role="assistant"]',
      '[data-testid="chat-message"]',
      '[class*="questionItem"]',
      '[class*="answerItem"]',
    ],
    userTurnSelectors: [
      ".chat-user-message-container",
      ".chat-user-message",
      '[data-message-author-role="user"]',
      '[data-message-author="user"]',
      '[data-role="user"]',
      '[data-testid="user-message"]',
      '[class*="questionItem"]',
      '[class*="user-message"]',
    ],
    userContentSelectors: [
      ".chat-user-message",
      ".chat-user-message-container",
      '[class*="questionItem"]',
      '[data-message-author-role="user"]',
      '[data-message-author="user"]',
      '[data-role="user"]',
      ".whitespace-pre-wrap",
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".markdown-root",
      ".markdown-body",
      ".tongyi-markdown",
      ".markdown",
      ".prose",
      '[class*="answerItem"]',
      '[data-message-author-role="assistant"]',
      '[data-message-author="assistant"]',
      '[data-role="assistant"]',
    ],
    inputSelectors: [
      "textarea#chat-input",
      '#chat-input[contenteditable="true"]',
      "textarea.message-input-textarea",
      'textarea[placeholder*="Ask Qwen" i]',
      'textarea[placeholder*="message" i]',
      '[contenteditable="true"][role="textbox"]',
      "textarea",
      '[contenteditable="true"]',
    ],
    sendButtonSelectors: [
      ".message-input-right-button-send",
      'button[data-testid="send-button"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
      'button[type="submit"]',
    ],
  },
  qianwen: {
    name: "Qianwen / 千问",
    newChatShortcut: "/chat/",
    hosts: ["qianwen.com", "www.qianwen.com"],
    sidebar: {
      selectors: ["aside#new-nav-tab-wrapper"],
      triggers: [
        'button[aria-label="收起侧边栏"]',
        '[data-icon-type="qwpcicon-sidebarRight"]',
        'button[aria-label*="侧边栏"]',
      ],
      // Qianwen collapses the aside to w-0 and keeps the panel absolutely
      // positioned beside it; the fixed margin keeps the chat column's
      // measurements untouched.
      shift: -240,
      peekWidth: 240,
      collapsedMaxWidth: 8,
    },
    turnSelectors: [
      '[class*="questionItem"]',
      '[class*="answerItem"]',
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
      '[data-message-author="user"]',
      '[data-message-author="assistant"]',
      '[data-role="user"]',
      '[data-role="assistant"]',
    ],
    userTurnSelectors: [
      '[class*="questionItem"]',
      '[data-message-author-role="user"]',
      '[data-message-author="user"]',
      '[data-role="user"]',
      '[class*="user-message"]',
    ],
    userContentSelectors: [
      '[class*="questionItem"]',
      ".bubble-uo23is",
      '[data-message-author-role="user"]',
      '[data-message-author="user"]',
      '[data-role="user"]',
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".tongyi-markdown",
      ".markdown-body",
      ".markdown",
      ".prose",
      '[class*="answerItem"]',
      '[data-message-author-role="assistant"]',
      '[data-message-author="assistant"]',
      '[data-role="assistant"]',
    ],
    inputSelectors: [
      "textarea#chat-input",
      "textarea.message-input-textarea",
      '#chat-input[contenteditable="true"]',
      'textarea[placeholder*="问" i]',
      'textarea[placeholder*="消息" i]',
      '[contenteditable="true"][role="textbox"]',
      "textarea",
      '[contenteditable="true"]',
    ],
    sendButtonSelectors: [
      ".message-input-right-button-send",
      'button[data-testid="send-button"]',
      'button[aria-label*="发送"]',
      'button[aria-label*="Send"]',
      'button[type="submit"]',
    ],
  },
  glm: {
    name: "ChatGLM / 智谱清言",
    newChatShortcut: "/",
    hosts: ["chatglm.cn"],
    sidebar: {
      selectors: ["aside.el-aside.aside-container"],
      triggers: [".aside-header .operation-btn"],
      // The header holds two controls with the same class: the search button
      // sits first and the collapse toggle second, so pressing the first
      // painted match opened a search box and left the rail collapsed. The
      // history rows stay at zero height until that toggle runs.
      nativeExpand: {
        expand: ".aside-header .btn-area .operation-btn:not(.search-btn)",
        collapse: ".aside-header .btn-area .operation-btn:not(.search-btn)",
      },
      // The class carries two controls and the site swaps their handlers as
      // the panel opens. Widening the rail is the path that was verified here
      // (40 -> 260 with 40 history rows), so the peek keeps writing geometry
      // and treats the press as best effort rather than depending on it.
      nativeOnly: false,
      peekWidth: 260,
      collapsedMaxWidth: 88,
    },
    turnSelectors: [
      ".question-txt.dots",
      '[data-message-author="user"]',
      '[data-message-author="assistant"]',
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
      '[data-role="user"]',
      '[data-role="assistant"]',
      ".role-user",
      ".role-assistant",
      ".message-user",
      ".message-assistant",
    ],
    userTurnSelectors: [
      ".question-txt.dots",
      '[data-message-author="user"]',
      '[data-message-author-role="user"]',
      '[data-role="user"]',
      ".role-user",
      ".message-user",
      '[data-testid*="user-message"]',
    ],
    userContentSelectors: [
      ".question-txt.dots",
      ".message-user .markdown-body",
      ".message-user .markdown",
      ".role-user",
      ".message-user",
      '[data-message-author="user"]',
      '[data-role="user"]',
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".role-assistant .markdown-body",
      ".message-assistant .markdown-body",
      ".markdown-body",
      ".markdown",
      ".prose",
      '[class*="markdown"]',
      '[class*="answer"]',
      '[data-message-author="assistant"]',
      '[data-role="assistant"]',
    ],
    inputSelectors: [
      "#chat-input",
      'textarea[placeholder*="请输入"]',
      'textarea[placeholder*="消息"]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      "textarea",
    ],
    sendButtonSelectors: [
      'button[data-testid="send-button"]',
      'button[aria-label*="发送"]',
      'button[aria-label*="Send"]',
      'button[type="submit"]',
    ],
  },
  zai: {
    name: "Z.ai (GLM)",
    newChatShortcut: "/",
    // Z.ai serves the same chat app from both hosts: the sidebar markup and the
    // route to a blank conversation are identical, only the origin differs.
    hosts: ["chat.z.ai", "zchat.z.ai"],
    /*
     * The landing route is the new conversation and the composer on it, and
     * the draft lives in `chat-input-` rather than in the textarea: a reload
     * alone restores the typed text, so the key has to go first. The site
     * renders no new chat control at all, which leaves this reset as the only
     * route to a blank conversation.
     */
    blankRouteReset: true,
    draftStorageKeys: ["chat-input-", "chat-input"],
    sidebar: {
      selectors: ["#sidebar"],
      triggers: ['button[aria-label="切换侧边栏"]'],
      // Z.ai renders the row actions (rename, delete, pin) from its expanded
      // state only; a widened collapsed rail keeps the compact row markup and
      // loses those buttons. The peek therefore presses the site's own toggle
      // and lets the site lay the panel out, which is the same 238px column a
      // real press produces.
      nativeExpand: {
        expand: 'button[aria-label="切换侧边栏"]',
        collapse: 'button[aria-label="切换侧边栏"]',
      },
      peekWidth: 238,
      collapsedMaxWidth: 88,
    },
    turnSelectors: [
      ".chat-user",
      ".chat-assistant",
      '[data-message-author="user"]',
      '[data-message-author="assistant"]',
      '[data-role="user"]',
      '[data-role="assistant"]',
      ".message-user",
      ".message-assistant",
      ".role-user",
      ".role-assistant",
    ],
    userTurnSelectors: [
      ".chat-user",
      '[data-message-author="user"]',
      '[data-role="user"]',
      ".message-user",
      ".role-user",
      '[data-testid="user-message"]',
    ],
    userContentSelectors: [
      ".chat-user .flex.justify-end.pb-1",
      '[data-message-author="user"]',
      '[data-role="user"]',
      ".chat-user",
      ".message-user",
      ".role-user",
    ],
    codeSelectors: ["pre"],
    contentSelectors: [
      ".chat-assistant .markdown-body",
      ".chat-assistant .markdown-root",
      ".chat-assistant",
      ".markdown-body",
      ".markdown-root",
      ".markdown",
      ".prose",
      '[class*="markdown"]',
      '[data-message-author="assistant"]',
      '[data-role="assistant"]',
      ".message-assistant",
      ".role-assistant",
    ],
    inputSelectors: [
      'div[contenteditable="true"]#chat-input',
      'div[contenteditable="true"][data-testid*="input"]',
      "textarea#chat-input",
      'textarea[placeholder="Send a Message"]',
      'textarea[placeholder*="message" i]',
      'div[contenteditable="true"][role="textbox"]',
      "textarea",
      '[contenteditable="true"]',
    ],
    sendButtonSelectors: [
      'button[type="submit"]',
      'button[aria-label="Send"]',
      'button[data-testid="send-button"]',
      'button[aria-label*="send" i]',
      'button[aria-label*="发送"]',
    ],
  },
} satisfies Record<string, PlatformDefinition>;

export type PlatformKey = keyof typeof PLATFORMS;

/** Registry order is the detection order and the header match order. */
export const PLATFORM_ENTRIES = Object.entries(PLATFORMS) as Array<
  [PlatformKey, PlatformDefinition]
>;

/** True when the host is one of the domains or sits below one of them. */
export function hostnameMatches(
  hostname: string,
  domains: readonly string[],
): boolean {
  return domains.some(
    (domain) => hostname === domain || hostname.endsWith("." + domain),
  );
}

/**
 * Pick the platform for one location from the registry alone. Every branch is
 * data, so adding a site never edits detection code.
 *
 * Hosts are compared exactly: the registry lists the concrete origins that the
 * generated @match patterns cover, and no other host receives the script.
 */
export function findPlatformForLocation(
  hostname: string,
  pathname: string,
): PlatformDefinition | null {
  const host = hostname.toLowerCase();
  const path = pathname || "/";
  const declaresHost = (declared: readonly string[]): boolean =>
    declared.some((candidate) => candidate.toLowerCase() === host);

  for (const [, platform] of PLATFORM_ENTRIES) {
    for (const [suffix, prefix] of Object.entries(platform.hostPaths ?? {})) {
      if (suffix.toLowerCase() === host && path.startsWith(prefix)) {
        return platform;
      }
    }
    if (declaresHost(platform.hosts)) {
      return platform;
    }
  }

  return null;
}

/**
 * Userscript match patterns derived from the registry: every declared host
 * gets one pattern and detection resolves exactly those hosts, so the header
 * and the runtime cannot drift apart.
 */
export function buildPlatformMatchPatterns(): string[] {
  const patterns: string[] = [];
  const seen = new Set<string>();
  const add = (pattern: string): void => {
    if (seen.has(pattern)) return;
    seen.add(pattern);
    patterns.push(pattern);
  };

  for (const [, platform] of PLATFORM_ENTRIES) {
    for (const host of platform.hosts) add(`https://${host}/*`);
    for (const [host, prefix] of Object.entries(platform.hostPaths ?? {})) {
      add(`https://${host}${prefix}*`);
    }
  }
  return patterns;
}

export const PLATFORM_MATCH_PATTERNS: readonly string[] =
  buildPlatformMatchPatterns();
