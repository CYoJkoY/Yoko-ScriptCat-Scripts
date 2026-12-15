import { createTurnUtils } from "./core/turns";
import { createTurnTextIndex } from "./core/turn-index";
import {
  MESSAGE_OVERHEAD_TOKENS,
  canSettleMessage,
  createIncrementalTokenCounter,
  messageMark,
  type IncrementalTokenCounter,
} from "./core/message-tokens";
import {
  linkMessageMark,
  loadTokenLedger,
  pruneTokenLedger,
  recordMessageTokens,
  resolveMessageMark,
  saveTokenLedger,
  sumConversationTokens,
  type TokenLedger,
} from "./storage/token-ledger";
import { createMotionQuiet } from "./core/motion-quiet";
import { createSidebarPeek } from "./core/sidebar-peek";
import { classifyMutations } from "./core/mutation-classify";
import { createNavigationTracker } from "./core/navigation";
import {
  createEngineState,
  loadSavedConfig,
  saveCurrentConfig,
  type EngineState,
} from "./state";
import { createCodeBlockUtils } from "./ui/code-blocks";
import { createReasoningUtils } from "./core/reasoning";
import { createToolMemoryUtils } from "./core/tool-memory";
import { createRestoreCoordinator } from "./core/restore-coordination";
import { createToolPopupScope } from "./core/tool-scope";
import { createComposerUtils } from "./core/composer";
import { createSendInterceptUtils, type SendInterceptUtils } from "./core/send";
import { createTraySendTracker } from "./core/tray-send-tracker";
import { createHandoffUtils } from "./core/handoff";
import {
  consumeTakeoverIntent,
  rememberTakeoverIntent,
  forgetTakeoverIntent,
} from "./core/takeover-intent";
import {
  bindNewChatShortcut,
  isTakeoverGesture,
  type NewChatPage,
} from "./core/new-chat";
import { createNewChatLockUtils } from "./core/new-chat-lock";
import { createHudUtils, type HudUtils } from "./ui/hud";
import { createChatCapsuleUtils } from "./ui/chat-capsules";
import { closeTextPreview } from "./ui/text-preview";
import {
  createVirtualFileUtils,
  type VirtualFileUtils,
} from "./ui/virtual-files";
import { injectEngineStyles } from "./ui/styles";
import {
  CODE_SCAN_INTERVAL,
  HUD_ID,
  STYLE_ID,
  TEXT_INDEX_FRAME_BUDGET,
  TEXT_INDEX_INTERVAL,
  TOKEN_LEDGER_SAVE_DELAY,
  TOKEN_SETTLE_DELAY,
  TOKEN_COUNT_START_DELAY,
  TOKEN_COUNT_SLICE,
  TURN_MARKER_ATTRIBUTES,
  THROTTLE_INTERVAL,
  TURN_DISCOVERY_RETRY_INTERVAL,
  type PlatformDefinition,
} from "./config";
import {
  detectPlatform,
  isAuthOrRedirectRoute,
  isEngineActive,
  isEngineDormant,
  setEngineActive,
} from "./core/auth";

export function initializeEngine(): void {
  // The build substitutes the version its own header carries, so the panel
  // cannot drift from the artifact it shipped in. Asking the userscript
  // manager instead reported 0.0.0 on every page: this script runs with
  // `@grant none`, and that leaves no GM_info on the page to read.
  const VERSION = __SCRIPT_VERSION__;

  const detectedPlatform = detectPlatform();
  if (detectedPlatform === null) return;
  // Bind the narrowed platform once so closures keep the non-null type.
  const currentPlatform: PlatformDefinition = detectedPlatform;
  const state: EngineState = createEngineState();
  const newChatLock = createNewChatLockUtils();
  // Page-lifetime listener: registered once at document-start, before boot, and
  // intentionally never removed so login routes stay covered. The unbinder is
  // only needed if injection is ever repeated for the same window.
  //
  // A fallback press is the only press where the browser has already handled
  // the key itself. That keyup carries no transient user activation, so the
  // fullscreen request cannot happen there. Store the intent and arm the lock
  // on the next real gesture instead; the site keeps its own behaviour either
  // way, and the lock only decides whether later presses can stay in the page.
  const page: NewChatPage = {
    document,
    storage: window.localStorage,
    location: window.location,
  };
  let takeoverArmed = false;
  takeoverArmed = consumeTakeoverIntent();
  bindNewChatShortcut(window, page, {
    onNewChat: () => {
      // The site resets the conversation in place, so the same invalidation a
      // SPA route change performs must run here too; the URL does not move.
      resetTurnIndexForNavigation();
      handoff.notifyConversationChanged([]);
      reasoning.noteConversationBoundary();
      toolMemory.scheduleRestore();
      requestUpdate();
    },
    armReservedKeyTakeover: () => {
      if (state.newChatShortcutLock !== true) return;
      takeoverArmed = true;
    },
    rememberTakeoverIntent: () => {
      if (state.newChatShortcutLock !== true) return;
      rememberTakeoverIntent();
    },
  });
  // Gemini keeps whole conversations mounted, so its native message blocks get
  // CSS render isolation on top of the shared engine stylesheet.
  const injectStyles = (): void =>
    injectEngineStyles({
      geminiNativeRender: currentPlatform.nativeTurnRoots === true,
    });

  /**
   * Claim the reserved key on the first gesture after a fallback press.
   *
   * Chromium requires transient user activation for `requestFullscreen()`, and
   * a `keyup` event carries none. Pointer and key gestures both restore that
   * activation; `Escape` is skipped so leaving the takeover fullscreen cannot
   * immediately re-enter it.
   */
  const armReservedKeyTakeover = (event: Event): void => {
    if (takeoverArmed === false || isTakeoverGesture(event) === false) return;
    takeoverArmed = false;
    if (state.newChatShortcutLock !== true) return;
    void newChatLock.activate();
  };
  const {
    clearRenderedCache,
    extractTurnText,
    filterOutNested,
    getActiveTurnSelectors,
    getTurnRole,
    getTurns,
    invalidateActiveTurnSelectorGroup,
    invalidateTurnCache,
    isGeminiThoughtElement,
    isUserTurn,
  } = createTurnUtils(currentPlatform);

  // Gemini slides its history sidebar by animating width; engine resyncs wait
  // for that motion to settle so they never compete with it.
  const motionQuiet = createMotionQuiet({
    onQuietEnd: () => {
      if (isEngineDormant()) return;
      fullTurnSyncRequested = true;
      requestUpdate();
    },
  });
  const sidebarPeek = createSidebarPeek({
    sidebar: currentPlatform.sidebar ?? null,
    enabled: () => state.sidebarPeekEnabled,
    showDelayMs: () => state.sidebarPeekDelayMs,
    hideDelayMs: () => state.sidebarPeekHideDelayMs,
  });
  const turnTextIndex = createTurnTextIndex({ extract: extractTurnText });
  const navigationTracker = createNavigationTracker(window.location);
  /*
   * Cumulative tokens are kept per conversation and per message mark. The
   * ledger is read once per boot and written back debounced, so reopening a
   * chat restores its totals instead of recounting what is still on screen.
   */
  const tokenLedger: TokenLedger = loadTokenLedger();
  // This runs in a page, not in Node: timer handles are numbers. The alias
  // keeps that explicit even when a Node-flavoured type program includes the
  // file, where the global `setTimeout` would otherwise return `Timeout`.
  type TimerHandle = number;
  let tokenLedgerSaveTimer: TimerHandle | null = null;
  let tokenCountTimer: TimerHandle | null = null;
  let tokenCountFrame: number | null = null;
  let tokenCountJob: Generator<void> | null = null;
  let tokenCountAgain = false;
  let tokenCountNotBefore = 0;
  // 用户手动恢复过的轮次：即使仍在保留轮次之外也不再脱水，避免阅读被打断
  const restoredTurns = new Set<Element>();
  // 由引擎施加过脱水的轮次；恢复（含点击）时据此补扫该轮的代码块
  const dehydratedTurns = new Set<Element>();
  let isSubmitting = false;

  let observer: MutationObserver | null = null;
  let scheduleTimer: TimerHandle | null = null;
  let textIndexTimer: TimerHandle | null = null;
  let textIndexFrame: number | null = null;
  // Capsule mounting is deferred with a frame budget: opening a long history
  // marks every turn as new at once, and a synchronous scan would serialize
  // the whole conversation before first paint.
  let capsuleFrame: number | null = null;
  const pendingCapsuleTurns = new Set<Element>();
  let codeScanTimer: TimerHandle | null = null;
  let turnDiscoveryTimer: TimerHandle | null = null;
  let lastUpdateTime = 0;
  let lastCodeScanTime = 0;
  let fullTurnSyncRequested = true;
  let selfMutationDepth = 0;
  let globalListenersBound = false;
  let historyPatched = false;
  let routeWatcherBound = false;
  let viewportListenersBound = false;
  let loadListenerBound = false;

  /**
   * Route key of the ledger: host, path, and query identify one chat. Two
   * tabs on the same chat share the entry, and recording a mark twice is
   * idempotent, so they cannot inflate each other's totals.
   */
  function tokenScope(): string {
    const location = window.location;
    return location.hostname + location.pathname + location.search;
  }

  function restoreTokenTotals(): void {
    const totals = sumConversationTokens(tokenLedger[tokenScope()]);
    state.tokenInput = totals.inputTokens;
    state.tokenOutput = totals.outputTokens;
  }

  function saveTokenLedgerNow(): void {
    if (tokenLedgerSaveTimer !== null) {
      window.clearTimeout(tokenLedgerSaveTimer);
      tokenLedgerSaveTimer = null;
    }
    pruneTokenLedger(tokenLedger);
    saveTokenLedger(tokenLedger);
  }

  /**
   * Debounce the ledger write. `force` also drops every provisional entry
   * first, which is what the page-exit handlers want: an unfinished answer
   * is re-measured on the next visit, while every settled message stays.
   */
  function scheduleTokenLedgerSave(force = false): void {
    if (force) {
      for (const element of Array.from(provisionalMarks.keys())) {
        dropProvisionalMark(element);
      }
      pendingTokenSettles.clear();
      saveTokenLedgerNow();
      return;
    }
    if (tokenLedgerSaveTimer !== null) return;
    tokenLedgerSaveTimer = window.setTimeout(() => {
      tokenLedgerSaveTimer = null;
      saveTokenLedgerNow();
    }, TOKEN_LEDGER_SAVE_DELAY);
  }

  type ElementTagName = keyof HTMLElementTagNameMap;

  function el<Tag extends ElementTagName = "div">(
    tag: Tag,
    attrs: Readonly<Record<string, string | EventListener>> = {},
    children: readonly (string | Node)[] = [],
  ): HTMLElementTagNameMap[Tag] {
    const elem = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "className") {
        if (typeof value === "string") elem.className = value;
      } else if (key === "style" && typeof value === "string") {
        elem.style.cssText = value;
      } else if (key.startsWith("on") && typeof value === "function") {
        elem.addEventListener(key.slice(2).toLowerCase(), value);
      } else {
        elem.setAttribute(key, String(value));
      }
    }
    for (const child of children) {
      if (typeof child === "string") {
        elem.appendChild(document.createTextNode(child));
      } else if (child instanceof Node) {
        elem.appendChild(child);
      }
    }
    return elem;
  }

  const reasoningStatusNode = el("div", { className: "reasoning-status", role: "status" }, []);
  const reasoningDiagnosticsNode = el("div", { className: "reasoning-diagnostics" }, []);
  const toolStatusNode = el("div", { className: "reasoning-status", role: "status" }, []);

  const composer = createComposerUtils({ currentPlatform });

  const codeBlocks = createCodeBlockUtils({
    currentPlatform,
    state,
    el,
    withSelfMutation,
    filterOutNested,
    isGeminiThoughtElement,
    requestUpdate: () => requestUpdate(),
  });

  function withSelfMutation<T>(task: () => T): T {
    selfMutationDepth++;
    try {
      return task();
    } finally {
      selfMutationDepth--;
    }
  }

  const chatCapsules = createChatCapsuleUtils({
    el,
    withSelfMutation,
    state,
  });

  // 从完整消息容器中提取文本；不再只取第一个 Markdown 子节点或截断到 800 字符。
  const toolScope = createToolPopupScope();
  const restoreCoordinator = createRestoreCoordinator();

  const reasoning = createReasoningUtils({
    el,
    state,
    toolScope,
    withSelfMutation,
    triggerSendButton: (control) => composer.triggerSendButton(control),
    requestUpdate: () => requestUpdate(),
    markRestoredTurn: (turnElement) => restoredTurns.add(turnElement),
    requestFullTurnSync: () => {
      fullTurnSyncRequested = true;
    },
    restoreCoordinator,
  });

  const toolMemory = createToolMemoryUtils({
    el,
    state,
    triggerSendButton: (control) => composer.triggerSendButton(control),
    restoreCoordinator,
  });

  const virtualFiles: VirtualFileUtils = createVirtualFileUtils({
    el,
    withSelfMutation,
    composer,
    state,
    currentPlatform,
    isEngineDormant,
    composerTextLimit: currentPlatform.composerTextLimit ?? null,
    updateHudDashboard: () => hud?.updateHudDashboard(),
    suspendObservers: () => {
      observer?.disconnect();
      codeBlocks.disconnectCodeLayoutObserver();
    },
  });

  // The transcript is the only send signal every host shares: the composer is
  // cleared and a user turn appended without any event the tray can observe.
  const traySendTracker = createTraySendTracker({
    isUserTurn,
    isTrayVisible: () => virtualFiles.isTrayVisible(),
    onMessageSent: () => virtualFiles.handleMessageSent(),
  });

  const sendIntercept: SendInterceptUtils = createSendInterceptUtils({
    currentPlatform,
    composer,
    state,
    isEngineDormant,
    prepareSend: (inputElement) => virtualFiles.fuseAndSubmit(inputElement),
    writeNextPart: (input, text, index) =>
      virtualFiles.writeNextPart(input, text, index),
    sentCount: () => traySendTracker.sentCount(),
    waitForPartSent: (token, timeoutMs, done) =>
      traySendTracker.waitForSendAfter(token, timeoutMs, done),
    finishSendSequence: (sent, total) =>
      virtualFiles.finishSendSequence(sent, total),
    resumeObservers: () => {
      observeDom();
      codeBlocks.observeCodeLayout();
    },
    hasActiveFiles: () => virtualFiles.activeFileCount() > 0,
    hasConversionOffer: () => virtualFiles.hasConversionOffer(),
    dismissConversionOffer: () => virtualFiles.dismissConversionOffer(),
    isSubmitting: () => isSubmitting,
    setSubmitting: (value) => {
      isSubmitting = value;
    },
  });

  const handoff = createHandoffUtils({
    currentPlatform,
    composer,
    sendIntercept,
    turns: {
      getTurns,
      extractTurnText,
      getTurnRole,
    },
    isSubmitting: () => isSubmitting,
    setSubmitting: (value) => {
      isSubmitting = value;
    },
    flushTextIndex: () => flushTextIndex({ force: true }),
  });

  let hud: HudUtils | null = null;

  hud = createHudUtils({
    el,
    state,
    currentPlatform,
    version: VERSION,
    reasoningStatusNode,
    reasoningDiagnosticsNode,
    toolStatusNode,
    codeBlocks,
    reasoning,
    toolMemory,
    handoff,
    newChatLock,
    isEngineDormant,
    requestUpdate: () => requestUpdate(),
    requestFullTurnSync: () => {
      fullTurnSyncRequested = true;
    },
    saveConfig: () => saveCurrentConfig(state),
    markRestoredTurn: (turnElement) => restoredTurns.add(turnElement),
    flushTextIndex: () => flushTextIndex({ force: true }),
    activeFileCount: () => virtualFiles.activeFileCount(),
    clearFiles: () => virtualFiles.clearFiles(),
    syncSidebarPeek: () => sidebarPeek.syncEnabled(),
    injectStyles,
  });

  function scheduleTrayPosition(): void {
    virtualFiles.schedulePosition();
  }


  const IGNORED_MUTATION_TARGET_SELECTOR =
    "#" +
    HUD_ID +
    ", .ai-turbo-code-bar, #ai-turbo-vf-tray, .ai-turbo-chat-capsule, #ai-turbo-vf-preview-modal";

  function isIgnoredMutationTarget(target: Element): boolean {
    return Boolean(target.closest(IGNORED_MUTATION_TARGET_SELECTOR));
  }

  /**
   * Align the text index and turn counters with the current DOM without
   * extracting text. Extraction runs on the frame-budgeted queue below, so
   * this stays cheap enough to run on every structural sync.
   */
  function reconcileTurnIndex(): Element[] {
    const turns = getTurns();
    const liveTurns = new Set(turns);

    for (const restoredTurn of restoredTurns) {
      if (!liveTurns.has(restoredTurn)) restoredTurns.delete(restoredTurn);
    }
    for (const dehydratedTurn of dehydratedTurns) {
      if (!liveTurns.has(dehydratedTurn)) dehydratedTurns.delete(dehydratedTurn);
    }

    const addedTurns = turns.filter((turn) => !turnTextIndex.hasTurn(turn));
    turnTextIndex.reconcile(turns);

    if (addedTurns.length > 0) {
      for (const turnElement of addedTurns) {
        pendingCapsuleTurns.add(turnElement);
      }
      requestCapsuleFrame();
    }
    chatCapsules.sweep(turns);

    state.totalTurns = turns.length;
    state.indexedTurns = turnTextIndex.getRecords();
    return turns;
  }

  // 读写分离脱水：只读新脱水轮次的高度，再统一写入类名与缓存变量
  function syncTurnIndex(): Element[] {
    const turns = reconcileTurnIndex();
    const cutoff = state.pruneEnabled
      ? Math.max(0, turns.length - state.keepTurns)
      : 0;

    const toDehydrate: HTMLElement[] = [];
    const toHydrate: HTMLElement[] = [];

    turns.forEach((turnElement, index) => {
      const shouldDehydrate =
        state.pruneEnabled && index < cutoff && !restoredTurns.has(turnElement);
      const isDehydrated = turnElement.classList.contains(
        "ai-turbo-dehydrated",
      );

      if (shouldDehydrate && !isDehydrated) {
        if (turnElement instanceof HTMLElement) toDehydrate.push(turnElement);
        return;
      }

      /* Manual restores remove the class outside this pass; notice them too. */
      const leftDehydration =
        !isDehydrated && dehydratedTurns.has(turnElement);
      if ((!shouldDehydrate && isDehydrated) || leftDehydration) {
        if (turnElement instanceof HTMLElement) toHydrate.push(turnElement);
      }
    });

    const heights = toDehydrate.map(
      (turnElement) => turnElement.offsetHeight || 120,
    );

    withSelfMutation(() => {
      for (let index = 0; index < toDehydrate.length; index++) {
        toDehydrate[index].style.setProperty(
          "--turbo-cached-h",
          String(heights[index]) + "px",
        );
        toDehydrate[index].classList.add("ai-turbo-dehydrated");
      }
      for (const turnElement of toHydrate) {
        turnElement.classList.remove("ai-turbo-dehydrated");
        turnElement.style.removeProperty("--turbo-cached-h");
      }
    });

    for (const turnElement of toDehydrate) {
      dehydratedTurns.add(turnElement);
      codeBlocks.suspendTurnCodeBlocks(turnElement);
    }
    for (const turnElement of toHydrate) {
      dehydratedTurns.delete(turnElement);
      codeBlocks.requestCodeScanForTurn(turnElement);
    }

    state.hiddenCount = turns.reduce(
      (count, turnElement) =>
        count + Number(turnElement.classList.contains("ai-turbo-dehydrated")),
      0,
    );

    if (turnTextIndex.pendingCount() > 0) requestTextIndexSoon();

    return turns;
  }

  /**
   * A conversation swap keeps no tray from the previous chat: the pending
   * files belonged to that composer. The count baseline restarts on the next
   * pass, which is the one that reads the freshly mounted transcript.
   */
  function resetVirtualFilesForNavigation(): void {
    virtualFiles.clearFiles();
    traySendTracker.reset();
  }

  function findIndexedTurnAncestor(mutationNode: Node): Element | null {
    let ancestor =
      mutationNode instanceof Element
        ? mutationNode
        : mutationNode.parentElement;

    while (ancestor) {
      if (turnTextIndex.hasTurn(ancestor)) return ancestor;
      ancestor = ancestor.parentElement;
    }

    return null;
  }

  /*
   * A message is final once its text stayed the same for TOKEN_SETTLE_DELAY
   * and a later message exists: the last message of a chat may still be
   * generating, and a slow model can pause far longer than that delay. A
   * streaming answer keeps one stable mark while it grows: its provisional
   * count is replaced by an incremental counter, and only the final value is
   * settled and never replaced again.
   */
  interface ProvisionalMessage {
    scope: string;
    mark: string;
    text: string;
    counter: IncrementalTokenCounter;
  }
  const provisionalMarks = new Map<Element, ProvisionalMessage>();
  const pendingTokenSettles = new Map<string, TimerHandle>();

  function settleKey(scope: string, mark: string): string {
    return scope + "\n" + mark;
  }

  function dropProvisionalMark(element: Element): void {
    const provisional = provisionalMarks.get(element);
    if (provisional === undefined) return;
    provisionalMarks.delete(element);
    const key = settleKey(provisional.scope, provisional.mark);
    const timer = pendingTokenSettles.get(key);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      pendingTokenSettles.delete(key);
    }
  }

  /**
   * Stable identity of one message. A site-provided message id survives
   * history pruning and re-renders; the role plus a content fingerprint is
   * the fallback. DOM position is never part of the identity.
   */
  function messageIdentity(
    element: Element,
    role: "user" | "assistant",
    text: string,
  ): string {
    const messageId = (
      element.getAttribute("data-message-id") ||
      element.querySelector("[data-message-id]")?.getAttribute("data-message-id") ||
      element.closest("[data-message-id]")?.getAttribute("data-message-id") ||
      ""
    ).trim();
    if (messageId) return "id:" + messageId;
    return messageMark(role, text);
  }

  /**
   * Promote a provisional entry to final once its text stopped changing and
   * another message followed it. Settled entries are never replaced again,
   * which is what makes the total cumulative rather than a DOM recount.
   */
  function scheduleMessageSettle(scope: string, mark: string): void {
    const key = settleKey(scope, mark);
    const previousTimer = pendingTokenSettles.get(key);
    if (previousTimer !== undefined) window.clearTimeout(previousTimer);
    pendingTokenSettles.set(
      key,
      window.setTimeout(() => {
        pendingTokenSettles.delete(key);
        const entry = tokenLedger[scope]?.entries[mark];
        if (
          entry !== undefined &&
          !entry.settled &&
          canSettleMessage({
            followedByAnotherMessage: isFollowedByAnotherMessage(mark),
            stillOnPage: isMarkStillOnPage(mark),
          })
        ) {
          entry.settled = true;
          delete entry.text;
          entry.ts = Date.now();
          scheduleTokenLedgerSave();
        }
        requestTextIndexSoon();
      }, TOKEN_SETTLE_DELAY),
    );
  }

  /** The trailing message of the chat is never settled by a timer. */
  function findMarkIndex(mark: string): number {
    const records = turnTextIndex.getRecords();
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      if (!record?.text) continue;
      if (provisionalMarks.get(record.element)?.mark !== mark) continue;
      return index;
    }
    return -1;
  }

  function isFollowedByAnotherMessage(mark: string): boolean {
    const index = findMarkIndex(mark);
    if (index === -1) return false;
    return turnTextIndex
      .getRecords()
      .slice(index + 1)
      .some((later) => later.text.length > 0);
  }

  function isMarkStillOnPage(mark: string): boolean {
    return findMarkIndex(mark) !== -1;
  }

  /** Fold every indexed message into the cumulative token ledger. */
  function* countIndexedTokens(): Generator<void> {
    const scope = tokenScope();
    const liveElements = new Set<Element>();
    for (const record of turnTextIndex.getRecords()) {
      liveElements.add(record.element);
      const text = record.text;
      if (!text) continue;
      const role = getTurnRole(record.element);
      const identity = messageIdentity(record.element, role, text);
      if (tokenLedger[scope]?.entries[identity]?.settled === true) continue;
      const provisional = provisionalMarks.get(record.element);
      const mark = identity.startsWith("id:")
        ? identity
        : provisional?.scope === scope &&
            !tokenLedger[scope]?.entries[provisional.mark]?.settled &&
            provisional.mark.startsWith(role === "user" ? "u:" : "a:") &&
            (text.startsWith(provisional.text) || provisional.text.startsWith(text))
          ? provisional.mark
          : resolveMessageMark(tokenLedger, scope, identity, text);
      if (tokenLedger[scope]?.entries[mark]) {
        if (linkMessageMark(tokenLedger, scope, identity, mark)) scheduleTokenLedgerSave();
      }
      if (tokenLedger[scope]?.entries[mark]?.settled === true) continue;

      // Settled marks are skipped above; only BPE work yields a frame.
      yield;
      if (provisional !== undefined && provisional.mark === mark) {
        // The same message grew: recount incrementally, reusing the pieces
        // that are already final instead of re-encoding the whole answer.
        if (provisional.text === text) continue;
        provisional.text = text;
        const tokens = provisional.counter.update(text) + MESSAGE_OVERHEAD_TOKENS;
        recordMessageTokens(
          tokenLedger,
          scope,
          mark,
          {
            input: role === "user" ? tokens : 0,
            output: role === "assistant" ? tokens : 0,
            settled: false,
            ...(!identity.startsWith("id:") ? { text } : {}),
          },
          Date.now(),
        );
        scheduleMessageSettle(scope, mark);
        continue;
      }
      if (provisional !== undefined) {
        dropProvisionalMark(record.element);
      }

      const counter = createIncrementalTokenCounter();
      const tokens = counter.update(text) + MESSAGE_OVERHEAD_TOKENS;
      recordMessageTokens(
        tokenLedger,
        scope,
        mark,
        {
          input: role === "user" ? tokens : 0,
          output: role === "assistant" ? tokens : 0,
          settled: false,
          ...(!identity.startsWith("id:") ? { text } : {}),
        },
        Date.now(),
      );
      provisionalMarks.set(record.element, { scope, mark, text, counter });
      scheduleMessageSettle(scope, mark);
    }
    for (const element of Array.from(provisionalMarks.keys())) {
      if (!liveElements.has(element)) dropProvisionalMark(element);
    }
  }

  function cancelTokenCounting(): void {
    if (tokenCountTimer !== null) window.clearTimeout(tokenCountTimer);
    if (tokenCountFrame !== null) window.cancelAnimationFrame(tokenCountFrame);
    tokenCountTimer = null;
    tokenCountFrame = null;
    tokenCountJob = null;
    tokenCountAgain = false;
  }

  function runTokenCountFrame(): void {
    tokenCountFrame = null;
    if (isEngineDormant()) return;
    tokenCountJob ??= countIndexedTokens();
    const startedAt = performance.now();
    for (let count = 0; count < TOKEN_COUNT_SLICE; count++) {
      if (tokenCountJob.next().done) {
        tokenCountJob = null;
        break;
      }
      if (performance.now() - startedAt >= TEXT_INDEX_FRAME_BUDGET) break;
    }
    const previousInput = state.tokenInput;
    const previousOutput = state.tokenOutput;
    restoreTokenTotals();
    if (
      state.tokenInput !== previousInput ||
      state.tokenOutput !== previousOutput
    ) {
      scheduleTokenLedgerSave();
      hud?.updateHudDashboard();
    }
    if (tokenCountJob !== null || tokenCountAgain) {
      if (tokenCountJob === null) tokenCountAgain = false;
      tokenCountFrame = window.requestAnimationFrame(runTokenCountFrame);
    }
  }

  function recordIndexedTokens(): void {
    if (tokenCountJob !== null) {
      tokenCountAgain = true;
      return;
    }
    if (tokenCountFrame !== null || tokenCountTimer !== null) return;
    const delay = tokenCountNotBefore - performance.now();
    if (delay > 0) {
      tokenCountTimer = window.setTimeout(() => {
        tokenCountTimer = null;
        tokenCountFrame = window.requestAnimationFrame(runTokenCountFrame);
      }, delay);
      return;
    }
    tokenCountFrame = window.requestAnimationFrame(runTokenCountFrame);
  }

  /**
   * Run one incremental extraction slice. The time budget keeps a long
   * conversation from blocking paint; the rest continues next frame.
   */
  function runTextIndexFrame(): void {
    if (isEngineDormant()) return;
    const remaining = turnTextIndex.flush({
      budgetMs: TEXT_INDEX_FRAME_BUDGET,
    });
    if (remaining > 0) {
      textIndexFrame = window.requestAnimationFrame(() => {
        textIndexFrame = null;
        runTextIndexFrame();
      });
      return;
    }
    recordIndexedTokens();
    handoff.notifyConversationChanged(turnTextIndex.getRecords());
    hud?.updateHudDashboard();
  }

  /** Wait out the streaming burst, then extract changed turns incrementally. */
  function requestTextIndexSoon(): void {
    if (textIndexTimer !== null || textIndexFrame !== null) return;
    textIndexTimer = window.setTimeout(() => {
      textIndexTimer = null;
      runTextIndexFrame();
    }, TEXT_INDEX_INTERVAL);
  }

  /**
   * Mount virtual-file capsules for queued turns inside a per-frame budget.
   * The rest of the queue continues on the next frame, so a history load
   * never blocks paint on a single whole-conversation scan.
   */
  function runCapsuleFrame(): void {
    capsuleFrame = null;
    if (isEngineDormant() || pendingCapsuleTurns.size === 0) return;
    const frameStarted = performance.now();
    for (const turn of pendingCapsuleTurns) {
      pendingCapsuleTurns.delete(turn);
      if (turn.isConnected) chatCapsules.collapseInChatFileBlocks(turn);
      if (performance.now() - frameStarted >= TEXT_INDEX_FRAME_BUDGET) break;
    }
    if (pendingCapsuleTurns.size > 0) requestCapsuleFrame();
  }

  /** Book the next frame that drains queued capsule mounts. */
  function requestCapsuleFrame(): void {
    if (capsuleFrame !== null) return;
    capsuleFrame = window.requestAnimationFrame(runCapsuleFrame);
  }

  /**
   * Drain the text queue for search and handoff. A non-forced call performs
   * one bounded slice and reports what is left for the caller to retry.
   */
  function flushTextIndex(options: { force?: boolean } = {}): number {
    if (isEngineDormant()) return 0;
    reconcileTurnIndex();

    if (options.force === true) {
      const remaining = turnTextIndex.flush();
      recordIndexedTokens();
      handoff.notifyConversationChanged(turnTextIndex.getRecords());
      hud?.updateHudDashboard();
      return remaining;
    }

    const remaining = turnTextIndex.flush({
      budgetMs: TEXT_INDEX_FRAME_BUDGET,
    });
    if (remaining === 0) {
      recordIndexedTokens();
      handoff.notifyConversationChanged(turnTextIndex.getRecords());
    }
    if (remaining > 0 && textIndexTimer === null && textIndexFrame === null) {
      textIndexFrame = window.requestAnimationFrame(() => {
        textIndexFrame = null;
        runTextIndexFrame();
      });
    }
    hud?.updateHudDashboard();
    return remaining;
  }

  /** Throttle code measurement so streaming text does not rescan per token. */
  function scheduleCodeScan(): void {
    if (codeScanTimer !== null) return;
    const elapsed = performance.now() - lastCodeScanTime;
    codeScanTimer = window.setTimeout(() => {
      codeScanTimer = null;
      if (isEngineDormant()) return;
      lastCodeScanTime = performance.now();
      codeBlocks.flushCodeBlockScan();
      hud?.updateHudDashboard();
      if (codeBlocks.isCodeScanPending()) scheduleCodeScan();
    }, Math.max(0, CODE_SCAN_INTERVAL - elapsed));
  }

  function handleMutationRecords(records: MutationRecord[]): void {
    const classification = classifyMutations(records, {
      turnSelector: getActiveTurnSelectors().join(","),
      isIgnoredTarget: isIgnoredMutationTarget,
      findTurnAncestor: findIndexedTurnAncestor,
    });

    if (classification.turnStructureChanged) {
      invalidateActiveTurnSelectorGroup();
      fullTurnSyncRequested = true;
    }

    /*
     * Anything outside an indexed turn can add or remove conversations. The
     * streaming fast path keeps the cached list, so a running answer never
     * pays for a document-wide turn query.
     */
    if (classification.requestUpdate || classification.turnStructureChanged) {
      invalidateTurnCache();
    }

    if (classification.dirtyTurns.size > 0) {
      for (const turnElement of classification.dirtyTurns) {
        turnTextIndex.markDirty(turnElement);
      }
      requestTextIndexSoon();
    }

    if (classification.codeRoots.size > 0) {
      codeBlocks.markCodeSubtreesDirty(classification.codeRoots);
      scheduleCodeScan();
    }

    if (classification.requestUpdate) requestUpdate();
  }

  /**
   * Some hosts swap turns in with class-only markup. While nothing is indexed,
   * retry the selector groups once per second; stop as soon as a turn appears.
   */
  function syncTurnDiscoveryFallback(): void {
    if (state.totalTurns > 0) {
      if (turnDiscoveryTimer !== null) {
        window.clearInterval(turnDiscoveryTimer);
        turnDiscoveryTimer = null;
      }
      return;
    }
    if (turnDiscoveryTimer !== null) return;
    turnDiscoveryTimer = window.setInterval(() => {
      if (isEngineDormant()) return;
      if (state.totalTurns > 0) {
        if (turnDiscoveryTimer !== null) {
          window.clearInterval(turnDiscoveryTimer);
          turnDiscoveryTimer = null;
        }
        return;
      }
      invalidateActiveTurnSelectorGroup();
      requestUpdate();
    }, TURN_DISCOVERY_RETRY_INTERVAL);
  }

  /** Reset per-conversation caches when the route points at another chat. */
  function resetTurnIndexForNavigation(): void {
    cancelTokenCounting();
    invalidateActiveTurnSelectorGroup();
    pendingCapsuleTurns.clear();
    if (capsuleFrame !== null) {
      window.cancelAnimationFrame(capsuleFrame);
      capsuleFrame = null;
    }
    turnTextIndex.clear();
    for (const element of Array.from(provisionalMarks.keys())) {
      dropProvisionalMark(element);
    }
    saveTokenLedgerNow();
    restoredTurns.clear();
    dehydratedTurns.clear();
    resetVirtualFilesForNavigation();
    fullTurnSyncRequested = true;
    restoreTokenTotals();
  }

  /**
   * Apply a history change only when it points at another conversation.
   * Gemini emits history writes while an answer streams; clearing the index
   * for those re-extracts the whole conversation after every write.
   */
  function applyRouteNavigation(): boolean {
    if (!navigationTracker.observe(window.location)) return false;
    handoff.notifyConversationChanged([]);
    resetTurnIndexForNavigation();
    codeBlocks.requestCodeScan();
    requestUpdate();
    return true;
  }

  /**
   * Re-apply per-conversation state after an SPA route change.
   *
   * The reasoning restore is rescheduled from scratch, and the tool restore
   * re-polls, because both store what the outgoing conversation already
   * settled and would otherwise skip the new one.
   */
  function scheduleConversationRestores(): void {
    reasoning.scheduleReasoningRestore();
    toolMemory.scheduleRestore();
  }

  function runScheduledUpdate(): void {
    scheduleTimer = null;
    // A sidebar transition started after this frame was booked. Defer the
    // whole pass; the quiet window closes with one full resync.
    if (motionQuiet.isQuiet()) {
      fullTurnSyncRequested = true;
      return;
    }
    lastUpdateTime = performance.now();
    clearRenderedCache();

    if (isEngineDormant()) return;

    if (selfMutationDepth > 0) {
      requestUpdate();
      return;
    }

    const structuralSync = fullTurnSyncRequested;
    fullTurnSyncRequested = false;
    const turns = syncTurnIndex();
    traySendTracker.observe(turns);
    if (structuralSync) syncTurnDiscoveryFallback();
    if (codeBlocks.isCodeScanPending()) scheduleCodeScan();
    toolMemory.maybeRestore();
    hud?.updateHudDashboard();
    hud?.ensureHUDMounted();
    if (virtualFiles.isTrayDirty()) virtualFiles.renderVirtualFileTray();
  }

  function requestUpdate(): void {
    if (motionQuiet.isQuiet()) {
      // Skipping the pass is only safe because the closing window forces a
      // full turn sync, so no mutation is left unapplied.
      fullTurnSyncRequested = true;
      return;
    }
    if (scheduleTimer) return;
    const elapsed = performance.now() - lastUpdateTime;
    if (elapsed >= THROTTLE_INTERVAL) {
      scheduleTimer = window.requestAnimationFrame(runScheduledUpdate);
    } else {
      scheduleTimer = window.setTimeout(() => {
        scheduleTimer = window.requestAnimationFrame(runScheduledUpdate);
      }, THROTTLE_INTERVAL - elapsed);
    }
  }

  function observeDom(): void {
    const observeRoot = document.documentElement || document.body;
    if (!observeRoot) return;

    observer?.disconnect();
    observer = new MutationObserver((records) => {
      if (selfMutationDepth > 0) return;
      if (motionQuiet.isQuiet()) {
        // Classifying a sidebar mount costs more than it returns: the closing
        // window resyncs every turn from scratch.
        fullTurnSyncRequested = true;
        return;
      }
      handleMutationRecords(records);
    });

    observer.observe(observeRoot, {
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: Array.from(TURN_MARKER_ATTRIBUTES),
      subtree: true,
    });
  }

  function patchHistoryForSpaNavigation(): void {
    if (historyPatched) return;
    historyPatched = true;
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;

    history.pushState = function (...args) {
      const result = originalPushState.apply(this, args);
      window.setTimeout(() => {
        if (syncEngineActivation()) return;
        if (!applyRouteNavigation()) return;
        scheduleConversationRestores();
      }, 0);
      return result;
    };

    history.replaceState = function (...args) {
      const result = originalReplaceState.apply(this, args);
      window.setTimeout(() => {
        if (syncEngineActivation()) return;
        if (!applyRouteNavigation()) return;
        reasoning.scheduleReasoningRestore();
      }, 0);
      return result;
    };

    window.addEventListener("popstate", () => {
      if (syncEngineActivation()) return;
      if (!applyRouteNavigation()) return;
      scheduleConversationRestores();
    });
  }

  /** Remove every engine artifact and inline style from the host page. */
  function teardownEngine(): void {
    cancelTokenCounting();
    newChatLock.deactivate();
    takeoverArmed = false;
    forgetTakeoverIntent();
    reasoning.attachStatusNode(null);
    toolMemory.teardown();
    setEngineActive(false);
    reasoning.teardown();
    handoff.clearResumeTimer();
    hud?.teardown();
    hud = null;

    observer?.disconnect();
    codeBlocks.disconnectCodeLayoutObserver();
    motionQuiet.teardown();
    sidebarPeek.teardown();
    if (scheduleTimer) {
      window.cancelAnimationFrame(scheduleTimer);
      window.clearTimeout(scheduleTimer);
      scheduleTimer = null;
    }
    if (textIndexTimer !== null) {
      window.clearTimeout(textIndexTimer);
      textIndexTimer = null;
    }
    if (textIndexFrame !== null) {
      window.cancelAnimationFrame(textIndexFrame);
      textIndexFrame = null;
    }
    pendingCapsuleTurns.clear();
    if (capsuleFrame !== null) {
      window.cancelAnimationFrame(capsuleFrame);
      capsuleFrame = null;
    }
    if (codeScanTimer !== null) {
      window.clearTimeout(codeScanTimer);
      codeScanTimer = null;
    }
    if (turnDiscoveryTimer !== null) {
      window.clearInterval(turnDiscoveryTimer);
      turnDiscoveryTimer = null;
    }
    scheduleTokenLedgerSave(true);
    pendingTokenSettles.clear();
    provisionalMarks.clear();
    turnTextIndex.clear();
    restoredTurns.clear();
    dehydratedTurns.clear();
    virtualFiles.stopSyncLoop();

    codeBlocks.unmountAllCodeControls();

    withSelfMutation(() => {
      document
        .querySelectorAll(
          ".ai-turbo-chat-file-row, .ai-turbo-chat-capsule, .ai-turbo-chat-user-prompt",
        )
        .forEach((node) => node.remove());
      document
        .querySelectorAll(".ai-turbo-chat-folded-target")
        .forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          node.classList.remove("ai-turbo-chat-folded-target");
          node.style.removeProperty("display");
          node.style.removeProperty("max-height");
          node.style.removeProperty("overflow");
          node.style.removeProperty("contain");
        });
      document
        .querySelectorAll(".ai-turbo-dehydrated")
        .forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          node.classList.remove("ai-turbo-dehydrated");
          node.style.removeProperty("--turbo-cached-h");
        });
    });

    chatCapsules.reset();

    document.getElementById(HUD_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById("ai-turbo-vf-tray")?.remove();
    document.getElementById("ai-turbo-vf-preview-modal")?.remove();

    handoff.attachStatusNode(null);
  }

  /**
   * Align engine state with the current route.
   * Returns true on an auth or redirect route so callers stop page work.
   */
  function syncEngineActivation(): boolean {
    if (isAuthOrRedirectRoute()) {
      if (isEngineActive()) teardownEngine();
      return true;
    }
    if (!isEngineActive()) boot();
    return false;
  }

  /**
   * Page-lifetime capture listeners. They are bound once at document-start,
   * before the host registers its own handlers, so a paste or an Enter cannot
   * be consumed by the site first. Every handler checks `isEngineDormant()`
   * itself, which keeps them inert until `boot()` activates the engine and on
   * auth routes afterwards.
   */
  function bindGlobalListeners(): void {
    if (globalListenersBound) return;
    globalListenersBound = true;

    /*
     * The debounced ledger write may still be pending when the page goes
     * away. `pagehide` fires for navigation, reload, and the back/forward
     * cache; a hidden tab is flushed too, because mobile hosts can kill it
     * without another event. Both handlers only act while the engine is
     * active and a write is pending.
     */
    const flushTokenLedger = (): void => {
      if (isEngineDormant() || tokenLedgerSaveTimer === null) return;
      scheduleTokenLedgerSave(true);
    };
    window.addEventListener("pagehide", flushTokenLedger);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushTokenLedger();
    });

    window.addEventListener(
      "keydown",
      (event) => {
        if (isEngineDormant()) return;
        if (event.key === "Escape") {
          if (closeTextPreview()) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          if (state.hudOpen) {
            event.preventDefault();
            event.stopPropagation();
            hud?.togglePanel(false);
            return;
          }
        }

        if (
          event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.repeat &&
          (event.code === "KeyT" ||
            event.key.toLowerCase() === "t" ||
            event.key === "†")
        ) {
          event.preventDefault();
          event.stopPropagation();
          hud?.togglePanel();
        }
      },
      true,
    );

    window.addEventListener(
      "paste",
      (event) => virtualFiles.handlePasteIntercept(event),
      true,
    );
    // A host that consumes `paste` still leaves a `beforeinput` behind, and
    // that command is the last point where the body can be taken over before
    // the site turns it into its own file or rejects it at the length limit.
    window.addEventListener(
      "beforeinput",
      (event) => {
        if (event instanceof InputEvent) {
          virtualFiles.handleBeforeInputPaste(event);
        }
      },
      true,
    );
    window.addEventListener(
      "input",
      (event) => virtualFiles.handleComposerInput(event.target),
      true,
    );
    window.addEventListener(
      "keydown",
      (event) => sendIntercept.handleSendIntercept(event),
      true,
    );
    // A paragraph break that slips past the keydown handler still must not
    // turn a bare Enter into a newline on a platform that promised to send.
    window.addEventListener(
      "beforeinput",
      (event) => sendIntercept.handleSendIntercept(event),
      true,
    );
    sendIntercept.bindCompositionTracking(window);
    window.addEventListener(
      "click",
      (event) => sendIntercept.handleSendIntercept(event),
      true,
    );
    window.addEventListener("click", reasoning.handleReasoningClick, true);
    window.addEventListener("pointerdown", reasoning.handleRestoreInteraction, true);
    window.addEventListener("keydown", reasoning.handleRestoreInteraction, true);
    window.addEventListener("beforeinput", reasoning.handleRestoreInteraction, true);
    window.addEventListener("click", toolMemory.handleToolClick, true);
    window.addEventListener("click", reasoning.handleDehydratedClick, true);
    window.addEventListener("pointerdown", armReservedKeyTakeover, true);
    window.addEventListener("keydown", armReservedKeyTakeover, true);
  }

  function boot(): void {
    if (isEngineActive()) return;
    // Account switching passes through login and callback routes. Booting the
    // HUD, listeners, and polling there competes with the auth flow and can
    // leave the engine UI on a redirect stub that has no site styles yet.
    if (isAuthOrRedirectRoute()) return;
    setEngineActive(true);
    tokenCountNotBefore = performance.now() + TOKEN_COUNT_START_DELAY;

    loadSavedConfig(state);
    restoreTokenTotals();
    injectStyles();
    hud?.buildHUD();
    codeBlocks.observeCodeLayout();
    sidebarPeek.bind(document);
    if (currentPlatform.quietMotion) motionQuiet.bind(document);
    observeDom();
    patchHistoryForSpaNavigation();
    reasoning.scheduleReasoningRestore();
    reasoning.renderReasoningStatus();
    toolMemory.scheduleRestore();
    toolMemory.renderStatus();

    if (!viewportListenersBound) {
      viewportListenersBound = true;
      window.addEventListener("resize", scheduleTrayPosition, {
        passive: true,
      });

      window.addEventListener("scroll", scheduleTrayPosition, {
        passive: true,
        capture: true,
      });

      window.visualViewport?.addEventListener(
        "resize",
        scheduleTrayPosition,
      );

      window.visualViewport?.addEventListener(
        "scroll",
        scheduleTrayPosition,
      );
    }

    fullTurnSyncRequested = true;
    codeBlocks.requestCodeScan();
    syncTurnDiscoveryFallback();
    requestUpdate();

    handoff.resumePendingHandoffPrompt();

    if (!loadListenerBound) {
      loadListenerBound = true;
      window.addEventListener("load", () => {
        if (isEngineDormant()) return;
        fullTurnSyncRequested = true;
        codeBlocks.requestCodeScan();
        hud?.ensureHUDMounted();
        requestUpdate();
      });
    }

    [250, 800, 2000].forEach((delay) => {
      window.setTimeout(() => {
        if (isEngineDormant()) return;
        hud?.ensureHUDMounted();
        requestUpdate();
      }, delay);
    });
  }

  /**
   * On login and callback routes keep only a route check: no UI, no DOM
   * writes, and start the engine once the page returns to a chat route.
   */
  function watchForChatRoute(): void {
    patchHistoryForSpaNavigation();
    if (routeWatcherBound) return;
    routeWatcherBound = true;
    const resumeWhenChatRoute = () => {
      if (isAuthOrRedirectRoute()) return;
      boot();
    };
    window.addEventListener("popstate", resumeWhenChatRoute);
    window.addEventListener("hashchange", resumeWhenChatRoute);
  }

  function startEngine() {
    if (isAuthOrRedirectRoute()) {
      watchForChatRoute();
      return;
    }
    boot();
  }

  // Bind the page-lifetime capture listeners right away, before the host's
  // own scripts register theirs. A paste or Enter the site handled first
  // cannot be taken back; binding here is what keeps the takeover possible.
  // The handlers stay inert until `boot()` flips the engine active.
  bindGlobalListeners();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startEngine, { once: true });
  } else {
    startEngine();
  }
}
