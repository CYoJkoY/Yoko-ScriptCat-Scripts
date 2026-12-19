import {
  CHATGPT_COMPOSER_SELECTOR,
  CHATGPT_MENU_AUTOFOCUS,
  CHATGPT_REASONING_MENU_SELECTOR,
  CHOICE_OPTION_SELECTOR,
  CHOICE_RADIO_SELECTOR,
  REASONING_CONTROL_PATTERN,
  REASONING_CONTROL_SELECTOR,
  REASONING_MENU_SELECTOR,
  NAVIGATION_CHROME_SELECTOR,
  YUANBAO_MODE_LABEL_SELECTOR,
  YUANBAO_MODEL_MENU_SELECTOR,
  YUANBAO_MODEL_ROW_SELECTOR,
  YUANBAO_MODEL_TRIGGER_SELECTOR,
  hostnameMatches,
  isToolControlElement,
} from "../config";
import { isEngineDormant } from "./auth";
import { reportRecoverableError } from "./diagnostics";
import {
  createRestoreCoordinator,
  type RestoreCoordinator,
  type RestoreOwner,
} from "./restore-coordination";
import type { ToolPopupScope } from "./tool-scope";
import type { ElementFactory } from "../ui/code-blocks";
import type { EngineState } from "../state";
import {
  clearReasoningRecord,
  loadReasoningMemory,
  readReasoningRecord,
  readReasoningRecords,
  saveReasoningMemory,
  writeReasoningRecord,
  type ReasoningRecord,
} from "../storage/reasoning-memory";
import {
  clearYuanbaoSelectionRecord,
  readYuanbaoSelectionRecord,
  writeYuanbaoSelectionRecord,
  type YuanbaoSelectionRecord,
} from "../storage/yuanbao-selection";
import { canRestoreChoice, writeRestoreChoice } from "../storage/restore-choice";

export interface ReasoningChoiceInfo {
  option: string;
  hint: string;
  path: string[];
}

export interface ReasoningDeps {
  el: ElementFactory;
  state: EngineState;
  toolScope: ToolPopupScope;
  withSelfMutation: <T>(task: () => T) => T;
  triggerSendButton: (control: HTMLElement) => boolean;
  requestUpdate: () => void;
  markRestoredTurn: (turnElement: Element) => void;
  requestFullTurnSync: () => void;
  restoreCoordinator?: RestoreCoordinator;
}

export interface ReasoningUtils {
  handleRestoreInteraction(event: Event): void;
  handleReasoningClick(event: MouseEvent): void;
  handleDehydratedClick(event: MouseEvent): void;
  renderReasoningStatus(): void;
  renderDiagnostics(): void;
  applyReasoningMemory(): void;
  clearReasoningRestoreTimer(): void;
  scheduleReasoningRestore(): void;
  /** Re-audit the restore after the site resets the conversation in place. */
  noteConversationBoundary(): void;
  teardown(): void;
  isRestorePending(): boolean;
  attachStatusNode(node: HTMLElement | null): void;
  attachDiagnosticsNode(node: HTMLElement | null): void;
}

export function createReasoningUtils(deps: ReasoningDeps): ReasoningUtils {
  const {
    el,
    state,
    toolScope,
    withSelfMutation,
    triggerSendButton,
    requestUpdate,
    markRestoredTurn,
    requestFullTurnSync,
    restoreCoordinator: providedCoordinator,
  } = deps;
  const restoreCoordinator = providedCoordinator ?? createRestoreCoordinator();
  const removeInteractionHandler = restoreCoordinator.onUserInteraction(
    cancelRestoreForUserChoice,
  );

  let reasoningStatusNode: HTMLElement | null = null;
  let reasoningDiagnosticsNode: HTMLElement | null = null;
  let reasoningRestoreDetail: {
    tone: "ok" | "missing" | "busy" | "timeout" | "incompatible" | "unconfirmed";
    text: string;
  } | null = null;
  let lastRestoreSummary = "";
  let reasoningRestoreObserver: MutationObserver | null = null;
  let chatGptMenuObserver: MutationObserver | null = null;
  let chatGptMenuDeadline = 0;
  let restoringChatGptTrigger: HTMLElement | null = null;
  let restoringChatGptRoot: HTMLElement | null = null;
  let chatGptMenuFocusGuard: AbortController | null = null;
  let chatGptToggleCheck: (() => void) | null = null;
  let cancelChatGptChoiceRecord: (() => void) | null = null;
  let reasoningRestoreFrame = 0;
  let reasoningRestoreDeadline = 0;
  let reasoningRestoreRunning = false;
  let reasoningRestoreRetryPending = false;
  let reasoningRestoreDone = false;
  let applyingReasoning = false;
  let restoreToken = 0;
  const correctedToggleAttempts = new Set<string>();
  const chatGptToggleAttempts = new Map<string, HTMLElement[]>();
  const choiceRestoreAttempts = new Map<string, number>();
  const popupCloseTimers: number[] = [];
  const yuanbaoRecordTimers: number[] = [];
  let conversationKey = `${location.origin}${location.pathname}`;
  let reasoningSettleTimer = 0;
  const toggleRecordTimers: number[] = [];
  let toggleRecordToken = 0;
  let labelActivatedInput: { input: HTMLInputElement; at: number } | null = null;
  let chatGptToggleBefore: {
    control: HTMLElement;
    key: string;
    label: string;
    on: boolean;
    route: string;
    at: number;
  } | null = null;
  // 最近点开的控件：弹层里的选项点击时用来把“哪个控件的哪个选项”配对
  let reasoningMenuTrigger: HTMLElement | null = null;
  let reasoningMenuTriggerAt = 0;
  let reasoningMenuTriggerLabel = "";
  let yuanbaoActionStatus = "";
  // Yuanbao pushes a history entry while it applies a new model, which asks
  // the engine to restore again right after a confirmed restore. Reopening
  // the picker for values that are already applied leaves the panel on
  // screen, so remember what this document has already restored.
  let yuanbaoAppliedKey = "";
  let yuanbaoAppliedAt = 0;
  let boundaryObserver: MutationObserver | null = null;
  let boundaryDeadline = 0;
  let boundaryRerunTimer = 0;
  let boundaryReruns = 0;
  let boundaryTrigger: HTMLElement | null = null;
  let boundaryChatGptControls: {
    control: HTMLElement | null;
    label: string;
    on: boolean | null;
  }[] = [];
  const YUANBAO_APPLIED_WINDOW_MS = 15000;
  const REASONING_RESTORE_TIMEOUT_MS = 10000;
  const BOUNDARY_RERUN_LIMIT = 2;
  const BOUNDARY_SETTLE_MS = 300;
  const CHATGPT_MENU_TIMEOUT_MS = 1800;
  const CHATGPT_TOGGLE_SETTLE_MS = 800;
  const DETAIL_TEXT = {
    ok: "已还原",
    missing: "已记录，本页没找到可还原的控件",
    busy: "还原进行中，稍后重试",
    timeout: "还原超时",
    incompatible: "记录与当前页面不兼容",
    unconfirmed: "已尝试还原，未能确认生效",
  } as const;

  function setRestoreDetail(
    tone: "ok" | "missing" | "busy" | "timeout" | "incompatible" | "unconfirmed",
    text?: string,
  ): void {
    reasoningRestoreDetail = {
      tone,
      text: text ?? DETAIL_TEXT[tone],
    };
    renderReasoningStatus();
  }

  function restoreDetailSuffix(): string {
    if (!reasoningRestoreDetail) return "";
    return ` · ${reasoningRestoreDetail.text}`;
  }

  function markRecorded(): void {
    reasoningRestoreDetail = null;
    renderReasoningStatus();
  }

  function setReasoningPending(value: boolean): void {
    restoreCoordinator.setPending("reasoning", value);
  }

  function releaseReasoningRestore(): void {
    setReasoningPending(false);
    restoreCoordinator.release("reasoning");
  }

  function isInsideTurboUI(node: unknown): boolean {
    if (!(node instanceof Element)) return false;
    return Boolean(node.closest("[id^='ai-turbo-'], .ai-turbo-code-bar"));
  }

  function isInsideNavigationChrome(node: unknown): boolean {
    if (!(node instanceof Element)) return false;
    return Boolean(node.closest(NAVIGATION_CHROME_SELECTOR));
  }

  function isNavigationControl(control: HTMLElement): boolean {
    if (isInsideNavigationChrome(control)) return true;
    const label = [
      controlLabel(control),
      control.getAttribute("aria-label") || "",
      control.getAttribute("title") || "",
      control.getAttribute("data-testid") || "",
      control.id,
    ].join(" ");
    if (/sidebar|side navigation|navigation|侧边栏|导航栏|导航菜单/i.test(label)) {
      return true;
    }
    const controlledIds = String(control.getAttribute("aria-controls") || "")
      .split(/\s+/)
      .filter(Boolean);
    return controlledIds.some((id) => {
      const controlled = document.getElementById(id);
      return controlled ? isInsideNavigationChrome(controlled) : false;
    });
  }

  function isReasoningControl(control: HTMLElement): boolean {
    return [controlLabel(control), control.getAttribute("aria-label"),
      control.getAttribute("title"), controlKey(control)].some(
      (label) => label !== null && REASONING_CONTROL_PATTERN.test(label),
    );
  }

  function controlLabel(control: HTMLElement): string {
    // Prefer what the user can read; Gemini's aria-label is a sentence such as
    // "Open mode picker, currently Flash High" and cannot be used as an option.
    const visible = String(control.innerText || "")
      .replace(/\s+/g, " ")
      .trim();
    const labels =
      control instanceof HTMLInputElement
        ? Array.from(control.labels ?? [], (label) => label.textContent || "")
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
        : "";
    const raw =
      visible ||
      labels ||
      control.getAttribute("aria-label") ||
      control.getAttribute("title") ||
      control.textContent ||
      "";
    return raw.replace(/\s+/g, " ").trim().slice(0, 60);
  }

  function hasPopupSemantics(control: HTMLElement): boolean {
    if (control.hasAttribute("aria-expanded")) return true;
    const popup = control.getAttribute("aria-haspopup");
    if (popup !== null && popup !== "false") return true;
    if (control.hasAttribute("gemmenutrigger")) return true;
    if (control.hasAttribute("cdkoverlayorigin")) return true;
    if (control.matches("[data-radix-menu-trigger], .mat-mdc-menu-trigger")) {
      return true;
    }
    return false;
  }

  function explicitToggleState(control: HTMLElement): boolean | null {
    if (control instanceof HTMLInputElement) {
      if (control.type !== "checkbox" && control.type !== "radio") return null;
      return control.checked === true;
    }
    const input = control.querySelector(
      'input[type="checkbox"], input[type="radio"]',
    );
    if (input instanceof HTMLInputElement) return input.checked === true;
    const pressed = control.getAttribute("aria-pressed");
    if (pressed === "true" || pressed === "false") return pressed === "true";
    const checked = control.getAttribute("aria-checked");
    if (checked === "true" || checked === "false") return checked === "true";
    const selected = control.getAttribute("aria-selected");
    if (selected === "true" || selected === "false") return selected === "true";
    const dataState = control.getAttribute("data-state");
    if (dataState === "on" || dataState === "checked" || dataState === "active") {
      return true;
    }
    if (dataState === "off" || dataState === "unchecked" || dataState === "inactive") {
      return false;
    }
    return null;
  }

  function controlOnState(control: HTMLElement): boolean | null {
    const explicit = explicitToggleState(control);
    if (explicit !== null) return explicit;
    // Radix style menus expose open/closed on the trigger; that is popup
    // state, not the on/off value of the control.
    if (hasPopupSemantics(control)) return null;
    const dataState = control.getAttribute("data-state");
    if (dataState !== null && dataState !== "") {
      // Only values with toggle semantics count; open/closed would otherwise
      // read as a permanent "off" and trigger a correction click.
      return /^(selected|true)$/i.test(dataState) ? true : null;
    }
    const cls = control.className;
    if (/(^|[\s_-])(active|selected|checked|is-on)([\s_-]|$)/i.test(cls))
      return true;
    return null;
  }

  function controlKey(control: Element): string {
    const label = control.getAttribute("aria-label");
    const raw =
      control.getAttribute("data-test-id") ||
      control.getAttribute("data-testid") ||
      (isChatGptHost() ? label : null) ||
      control.id ||
      label ||
      "";
    return String(raw).replace(/\s+/g, " ").trim().slice(0, 60);
  }

  function toggleAttemptKey(control: HTMLElement, desired: boolean): string {
    const identity =
      controlKey(control) || controlLabel(control) || "reasoning-toggle";
    return `${conversationKey}|${identity}|${desired ? "on" : "off"}`;
  }

  function choiceAttemptKey(control: HTMLElement, saved: ReasoningRecord): string {
    const path = Array.isArray(saved.path) ? saved.path.join(">") : "";
    return `${conversationKey}|${controlKey(control)}|${saved.option || ""}|${path}`;
  }

  function syncConversationScope(): void {
    const nextKey = `${location.origin}${location.pathname}`;
    if (nextKey === conversationKey) return;
    conversationKey = nextKey;
    resetRestoreScope();
  }

  /**
   * Forget what the current document concluded about the conversation.
   *
   * A restore cycle ends by disconnecting its observer and marking itself
   * done. That is correct while the page keeps showing the restored values,
   * but an in-place new chat resets the composer afterwards with the same
   * URL, so the record must be treated as unapplied again.
   */
  function resetRestoreScope(): void {
    correctedToggleAttempts.clear();
    chatGptToggleAttempts.clear();
    choiceRestoreAttempts.clear();
    yuanbaoAppliedKey = "";
    yuanbaoAppliedAt = 0;
    reasoningRestoreDetail = null;
    lastRestoreSummary = "";
    renderReasoningStatus();
  }

  function clickControlOnce(control: HTMLElement): boolean {
    try {
      control.click();
      return true;
    } catch (error: unknown) {
      reportRecoverableError("restore reasoning control", error);
      return false;
    }
  }

  /**
   * Yuanbao reveals its model submenu from pointer movement, so a synthetic
   * click on the parent row leaves the picker stuck on that row.
   */
  function hoverControlOnce(control: HTMLElement): boolean {
    try {
      const rect = control.getBoundingClientRect();
      const init: MouseEventInit = {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      };
      control.dispatchEvent(new MouseEvent("mouseover", init));
      control.dispatchEvent(new MouseEvent("mousemove", init));
      return true;
    } catch (error: unknown) {
      reportRecoverableError("hover reasoning control", error);
      return false;
    }
  }

  function beginRestore(): number {
    restoreToken += 1;
    applyingReasoning = false;
    return restoreToken;
  }

  function restoreIsStale(token: number): boolean {
    return token !== restoreToken || isEngineDormant() || !state.rememberReasoning ||
      `${location.origin}${location.pathname}` !== conversationKey;
  }

  function settleToggleCorrection(
    control: HTMLElement,
    desired: boolean,
    token: number,
    done: (applied: boolean) => void,
  ): void {
    let attempts = 0;
    const check = (): void => {
      reasoningSettleTimer = 0;
      if (restoreIsStale(token)) return;
      attempts += 1;
      const current = controlOnState(control);
      if (current === desired) {
        applyingReasoning = false;
        done(true);
        return;
      }
      if (attempts >= 8 || !control.isConnected) {
        applyingReasoning = false;
        done(false);
        return;
      }
      reasoningSettleTimer = window.setTimeout(check, 100);
    };
    check();
  }

  function settleChatGptToggle(
    control: HTMLElement,
    saved: ReasoningRecord,
    done: (result: "applied" | "unconfirmed" | "missing") => void,
  ): void {
    const token = restoreToken;
    const finish = (result: "applied" | "unconfirmed" | "missing"): void => {
      window.clearTimeout(reasoningSettleTimer);
      reasoningSettleTimer = 0;
      chatGptToggleCheck = null;
      applyingReasoning = false;
      done(result);
    };
    chatGptToggleCheck = () => {
      if (restoreIsStale(token)) return;
      const current = control.isConnected ? control : findRememberedControl(saved);
      if (!current) return;
      if (controlOnState(current) === saved.on) finish("applied");
      else if (current !== control) finish("unconfirmed");
    };
    reasoningSettleTimer = window.setTimeout(() => {
      if (restoreIsStale(token)) return;
      const current = control.isConnected ? control : findRememberedControl(saved);
      if (!current) finish("missing");
      else if (controlOnState(current) === saved.on) finish("applied");
      else finish("unconfirmed");
    }, CHATGPT_TOGGLE_SETTLE_MS);
    chatGptToggleCheck();
  }

  function isDropdownTrigger(control: Element): boolean {
    if (control.hasAttribute("aria-expanded")) return true;
    const popup = control.getAttribute("aria-haspopup");
    if (popup !== null && popup !== "false") return true;
    // Angular Material / CDK 等框架用自定义属性或类名标记弹层触发器，不带 aria-haspopup
    if (control.hasAttribute("gemmenutrigger") || control.hasAttribute("cdkoverlayorigin")) return true;
    if (control.matches("[data-state], [data-radix-menu-trigger], .mat-mdc-menu-trigger")) return true;
    const label = control.getAttribute("aria-label") || "";
    return /^(open|选择|打开).{0,20}(picker|menu|mode|model)/i.test(label.trim());
  }

  function dispatchEscape(): void {
    const esc = new KeyboardEvent("keydown", {
      key: "Escape",
      code: "Escape",
      keyCode: 27,
      bubbles: true,
      cancelable: true,
    });
    if (document.activeElement) document.activeElement.dispatchEvent(esc);
    document.dispatchEvent(esc);
  }

  function closeOpenPopup(control: HTMLElement, token: number): void {
    if (restoreIsStale(token) || !control.isConnected) return;
    if (isChatGptHost()) {
      closeChatGptMenu(control);
      return;
    }
    dispatchEscape();
    // Yuanbao's thinking-mode switcher is a hover popup and has no Escape
    // handler. Its trigger owns aria-expanded, so click the trigger when the
    // panel is still open after the key event.
    const trigger = control;
    const settle = (remaining: number): void => {
      if (restoreIsStale(token) || !trigger.isConnected) return;
      if (trigger.getAttribute("aria-expanded") !== "true") return;
      if (!clickControlOnce(trigger)) return;
      if (remaining <= 1) return;
      const timer = window.setTimeout(() => {
        const index = popupCloseTimers.indexOf(timer);
        if (index >= 0) popupCloseTimers.splice(index, 1);
        settle(remaining - 1);
      }, 160);
      popupCloseTimers.push(timer);
    };
    // React may commit aria-expanded only after the Escape dispatch returns.
    const timer = window.setTimeout(() => {
      const index = popupCloseTimers.indexOf(timer);
      if (index >= 0) popupCloseTimers.splice(index, 1);
      settle(3);
    }, 120);
    popupCloseTimers.push(timer);
  }

  function popupRootFor(control: Element): HTMLElement | null {
    const id = control.getAttribute("aria-controls");
    const byId = id ? document.getElementById(id) : null;
    if (byId) return byId;
    const owner = control.closest(REASONING_MENU_SELECTOR);
    return owner instanceof HTMLElement ? owner : null;
  }

  function hasVisibleMenu(): boolean {
    return Array.from(document.querySelectorAll(REASONING_MENU_SELECTOR)).some(
      (node) =>
        !isInsideTurboUI(node) &&
        !isInsideNavigationChrome(node) &&
        nodeVisible(node),
    );
  }

  function rowScopedText(node: Element, selector: string): string {
    if (!(node instanceof Element)) return "";
    const part = Array.from(
      node.querySelectorAll<HTMLElement>(selector),
    ).find((candidate) => {
      if (isInsideTurboUI(candidate) || !nodeVisible(candidate)) return false;
      const owner = candidate.closest(
        "gem-menu-item, [role='menuitem'], [role='menuitemradio'], [role='option'], [role='radio']",
      );
      return owner === node;
    });
    return part ? String(part.innerText || "").replace(/\s+/g, " ").trim() : "";
  }

  function rowLabel(node: HTMLElement): string {
    const structured = rowScopedText(node, ".label");
    if (structured) return structured;
    const line = (node.innerText || node.textContent || "").split("\n").find((part) => part.trim());
    return line ? line.replace(/\s+/g, " ").trim() : "";
  }

  function rowHint(node: HTMLElement): string {
    const structured = rowScopedText(node, ".sublabel");
    if (structured) return structured;
    const lines = (node.innerText || "")
      .split("\n")
      .map((part) => part.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    return lines[1] || "";
  }

  function choiceRowSelected(node: unknown): boolean | null {
    if (!(node instanceof Element)) return null;
    const checked = node.getAttribute("aria-checked");
    if (checked !== null && checked !== "") return checked === "true";
    const selected = node.getAttribute("aria-selected");
    if (selected !== null && selected !== "") return selected === "true";
    const dataState = node.getAttribute("data-state");
    if (dataState === "checked" || dataState === "selected" || dataState === "on") return true;
    if (dataState === "unchecked" || dataState === "unselected" || dataState === "off") return false;
    if (node.matches(".selected, .checked")) return true;
    if (
      node.querySelector(
      ".selected, .checked, [aria-label='Selected'], [aria-label='selected'], [aria-label='已选中'], [data-state='checked'], [data-mat-icon-name='check']",
      )
    ) {
      return true;
    }
    return null;
  }

  function menuHasSelectionState(menu: Element | null): boolean {
    if (!menu) return false;
    return Boolean(
      menu.querySelector(
        "[aria-checked], [aria-selected], [role='menuitemradio'], [role='radio'], .selected, .checked, [aria-label='Selected'], [aria-label='已选中'], [data-mat-icon-name='check']",
      ),
    );
  }

  function nodeVisible(node: unknown): node is HTMLElement {
    if (!(node instanceof HTMLElement)) return false;
    const rect = node.getBoundingClientRect();
    return rect.width >= 1 && rect.height >= 1;
  }

  function choiceRowIsSelected(row: HTMLElement): boolean | null {
    const explicit = choiceRowSelected(row);
    if (explicit !== null) return explicit;
    const menu = row.closest(REASONING_MENU_SELECTOR);
    return menu && menuHasSelectionState(menu) ? false : null;
  }

  function choicePathForRow(row: Element, root?: HTMLElement): string[] | null {
    const path: string[] = [];
    let menu: Element | null = row.closest(REASONING_MENU_SELECTOR);
    let depth = 0;
    while (menu && menu !== root && depth < 5) {
      const menuId = menu.id;
      if (!menuId) break;
      const parent = Array.from(
        document.querySelectorAll<HTMLElement>("[aria-controls]"),
      ).find((node) => {
          if (isInsideTurboUI(node) || !nodeVisible(node)) return false;
          if (node.getAttribute("aria-controls") !== menuId) return false;
          const popup = node.getAttribute("aria-haspopup");
          if (popup === null || popup === "false") return false;
          const owner = node.closest(REASONING_MENU_SELECTOR);
          return Boolean(owner && owner !== menu);
        },
      );
      if (!parent) break;
      const owner = parent.closest(REASONING_MENU_SELECTOR);
      if (!owner || owner === menu) break;
      const label = rowLabel(parent);
      if (label) path.unshift(label);
      menu = owner;
      depth += 1;
    }
    return !root || menu === root ? path : null;
  }

  function choiceRowForTarget(target: Element): HTMLElement | null {
    const row = target.closest(
      "gem-menu-item, [role='menuitem'], [role='menuitemradio'], [role='option'], [aria-checked], [aria-selected]",
    );
    if (!(row instanceof HTMLElement) || !row.closest(REASONING_MENU_SELECTOR)) {
      return null;
    }
    const popup = row.getAttribute("aria-haspopup");
    if (popup !== null && popup !== "false") return null;
    return rowLabel(row) ? row : null;
  }

  function findPathParent(menu: Element | null, label: string): HTMLElement | null {
    if (!menu || !label) return null;
    const parents = Array.from(
      menu.querySelectorAll("[aria-haspopup]:not([aria-haspopup='false'])"),
    ).filter((node): node is HTMLElement => {
      if (!(node instanceof HTMLElement)) return false;
      if (isInsideTurboUI(node) || !nodeVisible(node)) return false;
      const owner = node.closest("[role='menu']");
      if (owner && owner !== menu && menu.contains(owner)) return false;
      return rowLabel(node) === label;
    });
    return parents[0] || null;
  }

  function findExactChoiceRow(
    menu: Element | null,
    option: string,
  ): HTMLElement | null {
    if (!menu || !option) return null;
    const rows = Array.from(
      menu.querySelectorAll<HTMLElement>(CHOICE_OPTION_SELECTOR),
    ).filter((node) => {
        if (isInsideTurboUI(node) || !nodeVisible(node)) return false;
        if (node.closest(REASONING_MENU_SELECTOR) !== menu) return false;
        const popup = node.getAttribute("aria-haspopup");
        if (popup !== null && popup !== "false") return false;
        return rowLabel(node) === option;
      },
    );
    return rows.reduce<HTMLElement | null>((deepest, node) => {
      if (!deepest) return node;
      return deepest.contains(node) ? node : deepest;
    }, null);
  }

  function submenuForParent(parent: Element): HTMLElement | null {
    const id = parent.getAttribute("aria-controls");
    const menu = id ? document.getElementById(id) : null;
    return menu && nodeVisible(menu) ? menu : null;
  }

  function choiceLooksApplied(saved: ReasoningRecord, control: HTMLElement): boolean {
    const label = controlLabel(control).toLowerCase();
    if (!label) return false;
    if (saved.resultLabel && label === String(saved.resultLabel).toLowerCase()) {
      return true;
    }
    const option = String(saved.option || "").trim();
    if (!option) return false;
    if (/\bcurrently\s+/i.test(option)) {
      const tail = option.replace(/^.*\bcurrently\s+/i, "").trim().toLowerCase();
      return Boolean(tail) && (label === tail || label.endsWith(` ${tail}`));
    }
    const expected = option.toLowerCase();
    return label === expected || label.endsWith(` ${expected}`);
  }

  function choiceTokens(saved: ReasoningRecord): string[] {
    const option = String(saved.option || "").trim();
    if (Array.isArray(saved.path) && saved.path.length) {
      return [...saved.path, option].map((part) => String(part).trim()).filter(Boolean);
    }
    const currentValue = option.replace(/^.*\bcurrently\s+/i, "").trim();
    return currentValue.split(/\s+/).filter(Boolean);
  }

  function upgradeChoiceRecord(
    saved: ReasoningRecord,
    control: HTMLElement,
    info: ReasoningChoiceInfo,
  ): void {
    const stableKey = controlKey(control);
    if (!stableKey || !info || !info.option) return;
    const samePath =
      JSON.stringify(Array.isArray(saved.path) ? saved.path : []) ===
      JSON.stringify(info.path);
    if (saved.key === stableKey && saved.option === info.option && samePath) return;
    const labelNow = controlLabel(control);
    writeReasoningRecord({
      mode: "choice",
      key: stableKey,
      controlLabel: saved.controlLabel || "",
      path: info.path,
      option: info.option,
      hint: info.hint || "",
      resultLabel: labelNow || saved.resultLabel || "",
      ts: Date.now(),
    });
    renderReasoningStatus();
  }

  function findRowIn(root: Element | null, token: string): HTMLElement | null {
    if (!root || !token) return null;
    const rows = Array.from(
      root.querySelectorAll<HTMLElement>(CHOICE_OPTION_SELECTOR),
    ).filter((node) => {
      if (isInsideTurboUI(node)) return false;
      const rect = node.getBoundingClientRect();
      return rect.width >= 1 && rect.height >= 1;
    });
    const exact = rows.filter((node) => rowLabel(node) === token);
    if (exact.length) {
      return exact.reduce((best, node) => (best.contains(node) ? node : best));
    }
    const tail = rows.filter((node) => rowLabel(node).endsWith(token));
    if (tail.length === 1) return tail[0];
    // 子菜单行把说明挤在同一行（Gemini 的“High Extra thorough”），退回“以该词开头且唯一”
    const head = rows.filter((node) => rowLabel(node).startsWith(`${token} `));
    return head.length === 1 ? head[0] : null;
  }

  function interactiveTarget(node: HTMLElement): HTMLElement {
    if (node.matches("button, a, [role='menuitemradio'], [role='radio']")) return node;
    const inner = node.querySelector("button, a");
    return inner instanceof HTMLElement ? inner : node;
  }

  function findRowInOpenMenus(token: string): HTMLElement | null {
    const menus = Array.from(
      document.querySelectorAll<HTMLElement>(REASONING_MENU_SELECTOR),
    ).filter((node) => {
      if (
        isInsideTurboUI(node) ||
        isInsideNavigationChrome(node) ||
        toolScope.isInside(node)
      ) {
        return false;
      }
      const rect = node.getBoundingClientRect();
      return rect.width >= 1 && rect.height >= 1;
    });
    for (let i = menus.length - 1; i >= 0; i -= 1) {
      const row = findRowIn(menus[i], token);
      if (row) return row;
    }
    return null;
  }

  function findSubmenuParent(root: Element | null, token: string): HTMLElement | null {
    if (!root) return null;
    // 只有真能展开的行才算：Gemini 的普通行也带 aria-haspopup="false"，整链会被它们撑满
    const parents = Array.from(
      root.querySelectorAll("[aria-haspopup]:not([aria-haspopup='false'])"),
    ).filter((node): node is HTMLElement => {
      if (!(node instanceof HTMLElement)) return false;
      if (isInsideTurboUI(node)) return false;
      // 子菜单里的行已经属于下一层，在这一层点它没有意义
      const owner = node.closest("[role='menu']");
      if (owner && owner !== root && root.contains(owner)) return false;
      const rect = node.getBoundingClientRect();
      return rect.width >= 1 && rect.height >= 1;
    });
    if (!parents.length) return null;
    const loaded = parents.find((parent) => {
      const sub = document.getElementById(parent.getAttribute("aria-controls") || "");
      return sub ? Boolean(findRowIn(sub, token)) : false;
    });
    return loaded || (parents.length === 1 ? parents[0] : null);
  }

  function choiceRowInfo(row: HTMLElement | null): ReasoningChoiceInfo | null {
    if (!row || !row.isConnected) return null;
    const option = rowLabel(row);
    if (!option) return null;
    return { option, hint: rowHint(row), path: choicePathForRow(row) ?? [] };
  }

  function stopWatchingChatGptMenu(): void {
    chatGptMenuObserver?.disconnect();
    chatGptMenuObserver = null;
    window.clearTimeout(chatGptMenuDeadline);
    chatGptMenuDeadline = 0;
  }

  function ownedChatGptMenu(trigger: HTMLElement): HTMLElement | null {
    const id = trigger.getAttribute("aria-controls");
    const menu = id ? document.getElementById(id) : null;
    if (menu?.matches(CHATGPT_REASONING_MENU_SELECTOR)) return menu;
    if (!trigger.id || trigger.getAttribute("aria-expanded") !== "true") return null;
    const labelled = `:is(${CHATGPT_REASONING_MENU_SELECTOR})[aria-labelledby]`;
    const matches = Array.from(document.querySelectorAll<HTMLElement>(labelled))
      .filter((candidate) => candidate.getAttribute("aria-labelledby")?.split(/\s+/).includes(trigger.id));
    return matches.length === 1 ? matches[0] : null;
  }

  function closeChatGptMenu(trigger: HTMLElement): void {
    const menu = ownedChatGptMenu(trigger);
    if (!menu || !nodeVisible(menu)) return;
    menu.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", code: "Escape", bubbles: true, cancelable: true,
    }));
  }

  function preventMenuFocus(event: Event): void {
    const trigger = restoringChatGptTrigger;
    const target = event.target;
    if (!trigger || !(target instanceof HTMLElement) || !ownedChatGptMenu(trigger)?.contains(target)) return;
    event.preventDefault();
    const guard = chatGptMenuFocusGuard?.signal;
    target.addEventListener(CHATGPT_MENU_AUTOFOCUS.unmount, (unmount) => unmount.preventDefault(), {
      once: true, ...(guard ? { signal: guard } : {}),
    });
  }

  function openChatGptMenu(trigger: HTMLElement): void {
    if (ownedChatGptMenu(trigger) && trigger.getAttribute("aria-expanded") === "true") return;
    const activated = typeof PointerEvent !== "function" ||
      trigger.dispatchEvent(new PointerEvent("pointerdown", {
        bubbles: true, cancelable: true, button: 0, buttons: 1, pointerType: "mouse", isPrimary: true,
      }));
    if (activated && trigger.getAttribute("aria-expanded") !== "true") clickControlOnce(trigger);
  }

  function waitForChatGptMenuRow(
    trigger: HTMLElement,
    options: {
      token: number;
      find: (menu: HTMLElement) => HTMLElement | null;
      done: (row: HTMLElement | null) => void;
    },
  ): void {
    let watchedMenu: HTMLElement | null = null;
    const settle = (row: HTMLElement | null): void => {
      stopWatchingChatGptMenu();
      if (!restoreIsStale(options.token)) options.done(row);
    };
    const check = (): void => {
      if (restoreIsStale(options.token)) return;
      const menu = ownedChatGptMenu(trigger);
      if (menu && menu !== watchedMenu) {
        watchedMenu = menu;
        chatGptMenuObserver?.disconnect();
        observeTrigger();
        if (menu.parentElement) chatGptMenuObserver?.observe(menu.parentElement, { childList: true });
        chatGptMenuObserver?.observe(menu, {
          childList: true, subtree: true, characterData: true, attributes: true,
          attributeFilter: ["aria-checked", "aria-selected", "aria-haspopup", "aria-disabled", "data-state", "disabled", "hidden", "role"],
        });
      }
      const row = menu && nodeVisible(menu) ? options.find(menu) : null;
      if (row) settle(row);
    };
    const observeTrigger = (): void => {
      chatGptMenuObserver?.observe(trigger, {
        attributes: true, attributeFilter: ["aria-controls", "aria-expanded", "id"],
      });
    };
    chatGptMenuObserver = new MutationObserver((records) => {
      if (watchedMenu || records.some((record) => record.target === trigger ||
        Array.from(record.addedNodes).some((node) => containsSelector(node, CHATGPT_REASONING_MENU_SELECTOR)))) check();
    });
    chatGptMenuObserver.observe(document.body, { childList: true, subtree: true });
    observeTrigger();
    chatGptMenuDeadline = window.setTimeout(() => settle(null), CHATGPT_MENU_TIMEOUT_MS);
    check();
  }

  function restoreChatGptChoice(
    saved: ReasoningRecord,
    trigger: HTMLElement,
    done: (applied: boolean) => void,
  ): void {
    const token = beginRestore();
    const path = saved.path ?? [];
    const visit = (opener: HTMLElement, depth: number): void => {
      if (restoreIsStale(token)) return;
      restoringChatGptTrigger = opener;
      openChatGptMenu(opener);
      const leaf = depth === path.length;
      waitForChatGptMenuRow(opener, {
        token,
        find: (menu) => {
          const row = leaf ? findExactChoiceRow(menu, saved.option ?? "") : findPathParent(menu, path[depth]);
          return row?.matches(":disabled, [aria-disabled='true']") ? null : row;
        },
        done: (row) => {
          if (row && !leaf) {
            visit(row, depth + 1);
            return;
          }
          if (!row) {
            closeOpenPopup(trigger, token);
            stopChatGptMenuFocusGuard();
            applyingReasoning = false;
            done(false);
            return;
          }
          if (choiceRowIsSelected(row) === true) {
            closeOpenPopup(trigger, token);
            stopChatGptMenuFocusGuard();
            applyingReasoning = false;
            done(true);
            return;
          }
          clickControlOnce(interactiveTarget(row));
          const confirm = (retry: boolean): void => {
            if (restoreIsStale(token)) return;
            const menu = ownedChatGptMenu(trigger);
            const current = row.isConnected
              ? row
              : menu
                ? findExactChoiceRow(menu, saved.option ?? "")
                : null;
            const applied =
              choiceRowSelected(row) === true ||
              (current !== null && choiceRowIsSelected(current) === true) ||
              choiceLooksApplied(saved, trigger);
            if (applied || !retry) {
              closeOpenPopup(trigger, token);
              stopChatGptMenuFocusGuard();
              applyingReasoning = false;
              done(applied);
              return;
            }
            queueMicrotask(() => confirm(false));
          };
          confirm(true);
        },
      });
    };
    applyingReasoning = true;
    restoringChatGptRoot = trigger;
    chatGptMenuFocusGuard = new AbortController();
    document.addEventListener(CHATGPT_MENU_AUTOFOCUS.mount, preventMenuFocus, true);
    visit(trigger, 0);
  }

  function stopChatGptMenuFocusGuard(): void {
    restoringChatGptTrigger = null;
    restoringChatGptRoot = null;
    chatGptMenuFocusGuard = null;
    document.removeEventListener(CHATGPT_MENU_AUTOFOCUS.mount, preventMenuFocus, true);
  }

  function recordChatGptChoice(
    trigger: HTMLElement,
    row: HTMLElement,
    record: ReasoningRecord,
  ): void {
    cancelChatGptChoiceRecord?.();
    const route = location.pathname;
    const menu = row.closest<HTMLElement>(CHATGPT_REASONING_MENU_SELECTOR);
    const labelBefore = controlLabel(trigger);
    const observer = new MutationObserver(check);
    const timer = window.setTimeout(() => {
      check();
      stop();
    }, CHATGPT_MENU_TIMEOUT_MS);
    function stop(): void {
      observer.disconnect();
      window.clearTimeout(timer);
      if (cancelChatGptChoiceRecord === stop) cancelChatGptChoiceRecord = null;
    }
    function check(): void {
      if (cancelChatGptChoiceRecord !== stop || !state.rememberReasoning || isEngineDormant()) return;
      if (location.pathname !== route) {
        stop();
        return;
      }
      const currentTrigger = trigger.isConnected ? trigger : findRememberedControl(record);
      const currentMenu = currentTrigger && ownedChatGptMenu(currentTrigger);
      const currentRow = currentMenu ? findExactChoiceRow(currentMenu, record.option ?? "") : null;
      const label = currentTrigger ? controlLabel(currentTrigger) : "";
      const labelChanged = currentTrigger && label !== labelBefore && choiceLooksApplied(record, currentTrigger);
      if (choiceRowSelected(row) !== true && choiceRowSelected(currentRow) !== true && !labelChanged) return;
      stop();
      writeReasoningRecord(labelChanged ? { ...record, resultLabel: label } : record);
      markRecorded();
    }
    cancelChatGptChoiceRecord = stop;
    const changes = {
      attributes: true, childList: true, characterData: true, subtree: true,
      attributeFilter: ["aria-controls", "aria-expanded", "aria-label", "aria-checked", "aria-selected", "data-state", "class"],
    };
    observer.observe(chatGptComposer() ?? trigger, changes);
    if (menu) observer.observe(menu, changes);
    if (menu?.parentElement) observer.observe(menu.parentElement, { childList: true });
    queueMicrotask(check);
  }

  function restorePathChoice(
    saved: ReasoningRecord,
    control: HTMLElement,
    onSettled: (ok: boolean, conclusive: boolean) => void,
    token: number,
  ): void {
    const path = (Array.isArray(saved.path) ? saved.path : [])
      .map((part) => String(part).trim())
      .filter(Boolean);
    const option = String(saved.option || "").trim();
    if (!option) {
      onSettled(false, false);
      return;
    }

    let settled = false;
    let lastRow: HTMLElement | null = null;

    const finish = (ok: boolean, conclusive?: boolean): void => {
      if (settled) return;
      settled = true;
      if (restoreIsStale(token)) return;
      const info = ok ? choiceRowInfo(lastRow) : null;
      window.setTimeout(() => closeOpenPopup(control, token), 100);
      if (info) {
        window.setTimeout(() => {
          if (!restoreIsStale(token) && control.isConnected) upgradeChoiceRecord(saved, control, info);
        }, 300);
      }
      applyingReasoning = false;
      // A missing path or option will not appear on a later attempt; only a slow popup is retried.
      onSettled(ok, conclusive === true);
    };

    const waitForSubmenu = (
      parent: HTMLElement,
      done: (submenu: HTMLElement | null) => void,
      attempt: number,
    ): void => {
      if (settled || restoreIsStale(token)) return;
      const sub = submenuForParent(parent);
      if (sub) {
        done(sub);
        return;
      }
      if (attempt >= 10) {
        done(null);
        return;
      }
      window.setTimeout(() => waitForSubmenu(parent, done, attempt + 1), 180);
    };

    const walk = (
      menu: Element | null,
      index: number,
      done: (row: HTMLElement) => void,
      fail: (conclusive: boolean) => void,
    ): void => {
      if (settled || restoreIsStale(token)) return;
      if (!menu) {
        fail(false);
        return;
      }
      if (index >= path.length) {
        const row = findExactChoiceRow(menu, option);
        if (row) done(row);
        else fail(true);
        return;
      }
      const parent = findPathParent(menu, path[index]);
      if (!parent) {
        fail(true);
        return;
      }
      // Some menus expand on hover, so send both events before the click.
      parent.dispatchEvent(
        new PointerEvent("pointerover", { bubbles: true, cancelable: true, view: window }),
      );
      parent.dispatchEvent(new MouseEvent("mouseenter", { view: window }));
      triggerSendButton(interactiveTarget(parent));
      waitForSubmenu(parent, (sub) => {
        if (!sub) {
          fail(false);
          return;
        }
        walk(sub, index + 1, done, fail);
      }, 0);
    };

    const openRoot = (
      done: (menu: HTMLElement) => void,
      attempt: number,
    ): void => {
      if (settled || restoreIsStale(token)) return;
      const root = popupRootFor(control);
      if (root && nodeVisible(root)) {
        done(root);
        return;
      }
      const fallback = Array.from(
        document.querySelectorAll<HTMLElement>(REASONING_MENU_SELECTOR),
      ).find((node) => !isInsideTurboUI(node) && nodeVisible(node));
      if (fallback) {
        done(fallback);
        return;
      }
      if (attempt >= 10) {
        finish(false, false);
        return;
      }
      if (attempt === 0) triggerSendButton(interactiveTarget(control));
      window.setTimeout(() => openRoot(done, attempt + 1), 180);
    };

    const verifySelection = (): void => {
      window.setTimeout(() => {
        if (settled) return;
        if (restoreIsStale(token)) return;
        closeOpenPopup(control, token);
        window.setTimeout(() => {
          if (settled) return;
          openRoot((menu) => {
            walk(
              menu,
              0,
              (row) => {
                lastRow = row;
                const selected = choiceRowIsSelected(row);
                if (selected === true) finish(true);
                else if (selected === false) finish(false);
                else finish(choiceLooksApplied(saved, control));
              },
              (conclusive) => finish(false, conclusive === true),
            );
          }, 0);
        }, 220);
      }, 260);
    };

    applyingReasoning = true;
    openRoot((menu) => {
      walk(
        menu,
        0,
        (row) => {
          lastRow = row;
          const selected = choiceRowIsSelected(row);
          if (selected === true) {
            finish(true);
            return;
          }
          if (selected === null && choiceLooksApplied(saved, control)) {
            finish(true);
            return;
          }
          triggerSendButton(interactiveTarget(row));
          verifySelection();
        },
        (conclusive) => finish(false, conclusive === true),
      );
    }, 0);
  }

  function restoreChoice(
    saved: ReasoningRecord,
    control: HTMLElement,
    onSettled: (ok: boolean, conclusive: boolean) => void,
    restoreId: number,
  ): void {
    const tokens = choiceTokens(saved);
    if (!tokens.length) {
      onSettled(false, false);
      return;
    }
    let index = 0;
    let settled = false;
    let lastRow: HTMLElement | null = null;
    const finish = (ok: boolean, conclusive?: boolean): void => {
      if (settled) return;
      settled = true;
      if (restoreIsStale(restoreId)) return;
      const info = ok ? choiceRowInfo(lastRow) : null;
      window.setTimeout(() => closeOpenPopup(control, restoreId), 100);
      if (info) {
        window.setTimeout(() => {
          if (!restoreIsStale(restoreId) && control.isConnected) upgradeChoiceRecord(saved, control, info);
        }, 300);
      }
      applyingReasoning = false;
      onSettled(ok, conclusive === true);
    };
    const step = (attempt: number): void => {
      if (settled || restoreIsStale(restoreId)) return;
      const token = tokens[index];
      const root = popupRootFor(control);
      const hit = findRowIn(root, token) || findRowInOpenMenus(token);
      if (hit) {
        lastRow = hit;
        triggerSendButton(interactiveTarget(hit));
        next();
        return;
      }
      const parent = findSubmenuParent(root, token);
      if (parent) {
        // 子菜单可能是悬停展开的，先给一个移入事件，再点
        parent.dispatchEvent(
          new PointerEvent("pointerover", { bubbles: true, cancelable: true, view: window }),
        );
        parent.dispatchEvent(new MouseEvent("mouseenter", { view: window }));
        triggerSendButton(interactiveTarget(parent));
        // 子菜单点开才渲染，等它出现再找（最多约 1.4s）
        const lookInSub = (deep: number): void => {
          if (settled || restoreIsStale(restoreId)) return;
          const sub = document.getElementById(parent.getAttribute("aria-controls") || "");
          const row =
            findRowIn(sub, token) ||
            findRowIn(popupRootFor(control), token) ||
            findRowInOpenMenus(token);
          if (row) {
            lastRow = row;
            triggerSendButton(interactiveTarget(row));
            next();
            return;
          }
          if (deep >= 6) {
            closeOpenPopup(control, restoreId);
            finish(false, true);
            return;
          }
          window.setTimeout(() => lookInSub(deep + 1), 200);
        };
        window.setTimeout(() => lookInSub(0), 250);
        return;
      }
      // 首次展开弹层较慢时菜单还不在 DOM 里，多等几轮（约 2s），否则会在空菜单上白点一下
      if (attempt >= 8) {
        // 没找到就关掉菜单，不留一个弹层挡着用户
        const menuWasOpen = hasVisibleMenu();
        closeOpenPopup(control, restoreId);
        finish(false, menuWasOpen);
        return;
      }
      window.setTimeout(() => step(attempt + 1), 250);
    };
    const next = () => {
      index += 1;
      if (index >= tokens.length) {
        finish(true);
        return;
      }
      // 下一层要重新展开弹层；先关掉，避免停在中间状态
      closeOpenPopup(control, restoreId);
      window.setTimeout(() => {
        if (settled || restoreIsStale(restoreId)) return;
        triggerSendButton(interactiveTarget(control));
        window.setTimeout(() => step(0), 350);
      }, 200);
    };
    applyingReasoning = true;
    triggerSendButton(interactiveTarget(control));
    window.setTimeout(() => step(0), 350);
  }

  function observeControlChoice(
    control: HTMLElement,
    labelBefore: string,
    startedAt: number,
  ): void {
    const route = location.href;
    [400, 900, 1600, 2600].forEach((delay) => {
      window.setTimeout(() => {
        if (!state.rememberReasoning || isEngineDormant() || location.href !== route) return;
        if (reasoningMenuTrigger !== control || reasoningMenuTriggerAt !== startedAt) return;
        if (applyingReasoning || !control.isConnected) return;
        const labelNow = controlLabel(control);
        if (!labelNow || labelNow === labelBefore) return;
        if (isNavigationControl(control)) return;
        const memory = loadReasoningMemory();
        const saved = readReasoningRecord(memory, "choice");
        if (saved && saved.mode === "choice") {
          // A path-aware record from this same click is richer than the label.
          if (startedAt && saved.ts && saved.ts >= startedAt) return;
          if (saved.option === labelNow) return;
        }
        // A toggle that only changes its own text opens no menu. Recording it
        // as a choice makes the next restore click it forever.
        const root = popupRootFor(control);
        if (root && isInsideNavigationChrome(root)) return;
        if (!hasVisibleMenu() && !(root && nodeVisible(root))) return;
        writeReasoningRecord({
          mode: "choice",
          key: controlKey(control),
          controlLabel: labelBefore,
          option: labelNow,
          ts: Date.now(),
        });
        renderReasoningStatus();
      }, delay);
    });
  }

  function captureChoiceResult(trigger: HTMLElement, record: ReasoningRecord): void {
    const route = location.href;
    [300, 700, 1400, 2400].forEach((delay) => {
      window.setTimeout(() => {
        if (!state.rememberReasoning || isEngineDormant() || location.href !== route) return;
        if (applyingReasoning || !trigger.isConnected) return;
        const labelNow = controlLabel(trigger);
        if (!labelNow || labelNow === record.controlLabel) return;
        const memory = loadReasoningMemory();
        const saved = readReasoningRecord(memory, "choice");
        if (!saved || saved.mode !== "choice" || saved.ts !== record.ts) return;
        if (saved.resultLabel === labelNow) return;
        saved.resultLabel = labelNow;
        saveReasoningMemory(memory);
        renderReasoningStatus();
      }, delay);
    });
  }

  function cancelToggleRecord(): void {
    toggleRecordToken += 1;
    chatGptToggleBefore = null;
    labelActivatedInput = null;
    for (const timer of toggleRecordTimers.splice(0)) window.clearTimeout(timer);
  }

  function observeToggleResult(control: HTMLElement, initialState?: boolean): void {
    cancelToggleRecord();
    const token = toggleRecordToken;
    const route = `${location.origin}${location.pathname}`;
    const chatGpt = isChatGptHost();
    const before = chatGpt ? initialState ?? controlOnState(control) : null;
    const identity: ReasoningRecord = {
      mode: "toggle",
      key: controlKey(control),
      label: controlLabel(control),
    };
    const capture = (): void => {
      if (token !== toggleRecordToken || applyingReasoning || isEngineDormant() || !state.rememberReasoning) return;
      const sameRoute = route === `${location.origin}${location.pathname}`;
      if (!sameRoute && (!chatGpt || !control.isConnected)) return;
      const current = control.isConnected ? control : findRememberedControl(identity);
      const on = current && controlOnState(current);
      if (on === null || (chatGpt && on === before)) return;
      const saved = readReasoningRecord(undefined, "toggle");
      if (saved?.key !== identity.key || saved?.label !== identity.label || saved?.on !== on) {
        writeReasoningRecord({ ...identity, on, ts: Date.now() });
        markRecorded();
      }
      if (chatGpt) cancelToggleRecord();
    };
    if (chatGpt) queueMicrotask(capture);
    for (const delay of [0, 120, 320, 700, 1200]) {
      toggleRecordTimers.push(window.setTimeout(capture, delay));
    }
  }

  function pairOptionClick(target: Element, trusted: boolean): boolean {
    if (isToolControlElement(target) || toolScope.isInside(target)) return false;
    if (isInsideNavigationChrome(target)) return false;
    const row = choiceRowForTarget(target);
    if (!row) return false;
    if (row.matches(":disabled, [aria-disabled='true']") ||
      interactiveTarget(row).matches(":disabled, [aria-disabled='true']")) return false;
    const chatGpt = isChatGptHost();
    const recent = reasoningMenuTrigger?.isConnected && Date.now() - reasoningMenuTriggerAt <= 20000
      ? reasoningMenuTrigger : null;
    const trigger = chatGpt ? chatGptChoiceTrigger(row, recent) : recent;
    if (!trigger) return false;
    if (row === trigger || row.contains(trigger)) return false;
    const optionText = rowLabel(row);
    if (!optionText) return false;
    const menu = row.closest(REASONING_MENU_SELECTOR);
    const root = chatGpt ? ownedChatGptMenu(trigger) : null;
    if (chatGpt && !root) return false;
    const path = choicePathForRow(row, root ?? undefined);
    if (!path) return false;
    const explicitChoice = row.matches(CHOICE_RADIO_SELECTOR);
    if (!chatGpt && !explicitChoice && !(path.length && menuHasSelectionState(menu))) {
      return false;
    }
    const triggerLabel = trigger === recent ? reasoningMenuTriggerLabel : controlLabel(trigger);
    const hint = rowHint(row);
    const ts = Date.now();
    const record: ReasoningRecord = {
      mode: "choice",
      key: controlKey(trigger),
      controlLabel: triggerLabel,
      path,
      option: optionText,
      hint,
      ts,
    };
    if (trusted) recordReasoningInteraction();
    clearReasoningRestoreTimer();
    if (chatGpt) {
      recordChatGptChoice(trigger, row, record);
      return true;
    }
    writeReasoningRecord(record);
    markRecorded();
    captureChoiceResult(trigger, record);
    return true;
  }

  function chatGptChoiceTrigger(row: HTMLElement, recent: HTMLElement | null): HTMLElement | null {
    const belongsToTrigger = (control: HTMLElement): boolean => {
      const menu = ownedChatGptMenu(control);
      return menu !== null && choicePathForRow(row, menu) !== null;
    };
    if (recent && belongsToTrigger(recent)) return recent;
    const composer = chatGptComposer();
    if (!composer) return null;
    return Array.from(composer.querySelectorAll<HTMLElement>(REASONING_CONTROL_SELECTOR))
      .find((control) => isChatGptRestoreControl(control, "choice") && belongsToTrigger(control)) ?? null;
  }

  function reasoningClickControl(target: Element): HTMLElement | null {
    const labelledInput = (label: HTMLLabelElement | null): HTMLElement | null => {
      const control = label?.control;
      if (
        control instanceof HTMLInputElement &&
        (control.type === "checkbox" || control.type === "radio")
      ) {
        return control;
      }
      return (
        label?.querySelector<HTMLElement>(
          "input[type='checkbox'], input[type='radio']",
        ) ?? null
      );
    };
    if (target instanceof HTMLInputElement) {
      if (target.type === "checkbox" || target.type === "radio") return target;
    }
    const label = target.closest("label");
    const fromLabel = labelledInput(label);
    if (fromLabel) return fromLabel;
    const interactive = target.closest(
      "button, [role='button'], [role='switch'], [role='checkbox'], [role='radio'], [role='menuitemradio'], [role='menuitem'], [role='option']",
    );
    const control = interactive ?? target.closest(REASONING_CONTROL_SELECTOR);
    if (control instanceof HTMLLabelElement) {
      return labelledInput(control) ?? control;
    }
    return control instanceof HTMLElement ? control : null;
  }

  function captureChatGptToggleBefore(event: Event): void {
    if (event.type !== "pointerdown" && event.type !== "keydown") return;
    chatGptToggleBefore = null;
    if (event.type === "keydown" && !(event instanceof KeyboardEvent &&
      (event.key === "Enter" || event.key === " ") && !event.repeat)) return;
    if (!isChatGptHost() || isEngineDormant() || !state.rememberReasoning) return;
    if (applyingReasoning && !event.isTrusted) return;
    const target = event.target;
    if (!(target instanceof Element) || isInsideTurboUI(target) ||
      isInsideNavigationChrome(target) || target.closest(REASONING_MENU_SELECTOR) ||
      isToolControlElement(target) || toolScope.isInside(target)) return;
    const control = reasoningClickControl(target);
    if (!control || isNavigationControl(control) || !isReasoningControl(control) ||
      !chatGptComposer()?.contains(control)) return;
    if (labelActivatedInput?.input === control) labelActivatedInput = null;
    const on = explicitToggleState(control);
    if (on === null) return;
    chatGptToggleBefore = {
      control,
      key: controlKey(control),
      label: controlLabel(control),
      on,
      route: `${location.origin}${location.pathname}`,
      at: Date.now(),
    };
  }

  function recordReasoningInteraction(): void {
    if (isYuanbaoHost()) writeRestoreChoice("reasoning");
    restoreCoordinator.notifyUserInteraction("reasoning");
  }

  function handleRestoreInteraction(event: Event): void {
    captureChatGptToggleBefore(event);
    if (!event.isTrusted) return;
    if (isEngineDormant() || !state.rememberReasoning) return;
    if (isInsideTurboUI(event.target)) return;
    if (event.target instanceof Element &&
      (isToolControlElement(event.target) || toolScope.isInside(event.target))) return;
    stopBoundaryAudit();
    const root = restoringChatGptRoot;
    const target = event.target;
    const reasoningControl = target instanceof Element
      ? reasoningClickControl(target)
      : null;
    if (
      (reasoningControl && isReasoningControl(reasoningControl)) ||
      (target instanceof Element &&
        (target.closest(YUANBAO_MODEL_TRIGGER_SELECTOR) ||
          target.closest(REASONING_MENU_SELECTOR)))
    ) {
      restoreCoordinator.notifyUserInteraction("reasoning");
    }
    if (!reasoningRestoreObserver && !applyingReasoning) return;
    const menu = root && ownedChatGptMenu(root);
    const submenu = restoringChatGptTrigger && ownedChatGptMenu(restoringChatGptTrigger);
    const keepOpen = target instanceof Node && (root?.contains(target) || menu?.contains(target) || submenu?.contains(target));
    if (root && keepOpen) {
      chatGptMenuFocusGuard?.abort();
      reasoningMenuTrigger = root;
      reasoningMenuTriggerAt = Date.now();
      reasoningMenuTriggerLabel = controlLabel(root);
    }
    if (root && !keepOpen) closeChatGptMenu(root);
    stopReasoningRestore();
  }

  function handleReasoningClick(event: MouseEvent): void {
    if (isEngineDormant()) return;
    if (!state.rememberReasoning) return;
    const target = event.target;
    if (!(target instanceof Element) || isInsideTurboUI(target)) return;
    if (applyingReasoning && !event.isTrusted) return;
    if (isInsideNavigationChrome(target)) return;
    if (isYuanbaoHost()) {
      if (isToolControlElement(target) || toolScope.isInside(target)) return;
      const main = yuanbaoMainMenu();
      const modelMenu = yuanbaoModelMenu();
      if (
        event.isTrusted &&
        (target.closest(YUANBAO_MODEL_TRIGGER_SELECTOR) !== null ||
          (main !== null && main.contains(target)) ||
          (modelMenu !== null && modelMenu.contains(target)))
      ) {
        restoreCoordinator.notifyUserInteraction("reasoning");
      }
      if (handleYuanbaoSelectionClick(target, event.isTrusted)) {
        return;
      }
    }
    // Yuanbao's add-tool entry is a popup trigger with no reasoning keyword;
    // its rows must never overwrite the reasoning record either.
    if (isToolControlElement(target) || toolScope.isInside(target)) return;
    if (pairOptionClick(target, event.isTrusted)) return;
    // 弹层里的项不单独记：它的效果会体现在控件的文案上
    if (target.closest(REASONING_MENU_SELECTOR)) return;
    const control = reasoningClickControl(target);
    if (!control) return;
    if (isNavigationControl(control)) return;

    const startedAt = Date.now();
    const labelBefore = controlLabel(control);
    if (!labelBefore) return;
    const keywordMatch = isReasoningControl(control);
    if (event.isTrusted && keywordMatch) {
      recordReasoningInteraction();
    }
    if (isChatGptHost()) {
      if (!chatGptComposer()?.contains(control) || !keywordMatch) return;
      if (explicitToggleState(control) !== null) {
        if (
          target instanceof HTMLInputElement &&
          target === control &&
          labelActivatedInput?.input === target &&
          startedAt - labelActivatedInput.at <= 1000
        ) {
          labelActivatedInput = null;
          return;
        }
        const before = chatGptToggleBefore;
        chatGptToggleBefore = null;
        const sameControl = before && (before.control === control ||
          (before.key ? before.key === controlKey(control) : before.label === labelBefore));
        const initialState = sameControl && before.route === `${location.origin}${location.pathname}` &&
          startedAt - before.at <= 20000 ? before.on : undefined;
        stopReasoningRestore();
        reasoningMenuTrigger = null;
        observeToggleResult(control, initialState);
        labelActivatedInput =
          target.closest("label") && control instanceof HTMLInputElement
            ? { input: control, at: startedAt }
            : null;
        return;
      }
      if (!hasPopupSemantics(control)) return;
      stopReasoningRestore();
      reasoningMenuTrigger = control;
      reasoningMenuTriggerAt = startedAt;
      reasoningMenuTriggerLabel = labelBefore;
      return;
    }
    // 不靠关键词也得是下拉/弹层触发器，否则“发送→停止”这类文案变化会被当成强度选择
    if (!keywordMatch && !isDropdownTrigger(control)) return;
    reasoningMenuTrigger = control;
    reasoningMenuTriggerAt = startedAt;
    reasoningMenuTriggerLabel = labelBefore;

    clearReasoningRestoreTimer();
    if (keywordMatch && (explicitToggleState(control) !== null || !isDropdownTrigger(control))) {
      observeToggleResult(control);
    }

    if (keywordMatch && explicitToggleState(control) !== null) return;
    observeControlChoice(control, labelBefore, startedAt);
  }

  function handleDehydratedClick(event: MouseEvent): void {
    if (isEngineDormant()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const turnElement = target.closest(".ai-turbo-dehydrated");
    if (!(turnElement instanceof HTMLElement)) return;

    markRestoredTurn(turnElement);
    withSelfMutation(() => {
      turnElement.classList.remove("ai-turbo-dehydrated");
      turnElement.style.removeProperty("--turbo-cached-h");
    });
    requestFullTurnSync();
    requestUpdate();
  }

  function renderReasoningStatus(): void {
    if (!reasoningStatusNode) {
      renderDiagnostics();
      return;
    }
    reasoningStatusNode.textContent = "";
    if (!state.rememberReasoning) {
      reasoningStatusNode.textContent = "推理记忆：已关闭";
      renderDiagnostics();
      return;
    }
    if (isYuanbaoHost() || readYuanbaoSelectionRecord()) {
      const saved = readYuanbaoSelectionRecord();
      if (!saved) {
        reasoningStatusNode.textContent =
          "推理记忆：未记录（在模型菜单里选择模型或模式即可）";
        renderDiagnostics();
        return;
      }
      const shown = [saved.model, saved.mode].filter(Boolean).join(" + ");
      reasoningStatusNode.textContent = `推理记忆：${shown || "未记录"}${restoreDetailSuffix()} `;
      if (yuanbaoActionStatus) {
        reasoningStatusNode.appendChild(
          el("span", {}, [`· ${yuanbaoActionStatus} `]),
        );
      }
      reasoningStatusNode.appendChild(
        el(
          "button",
          {
            type: "button",
            onclick: () => {
              clearReasoningRestoreTimer();
              clearYuanbaoSelectionRecord();
              clearReasoningRecord();
              yuanbaoActionStatus = "";
              reasoningRestoreDetail = null;
              lastRestoreSummary = "已清除记录";
              reasoningRestoreDone = true;
              renderReasoningStatus();
            },
          },
          ["清除"],
        ),
      );
      renderDiagnostics();
      return;
    }
    const saved = readReasoningRecords();
    if (!saved.length) {
      reasoningStatusNode.textContent =
        "推理记忆：未记录（在页面里点一次强度/模型选项即可）";
      renderDiagnostics();
      return;
    }
    const shown = saved.map((record) => {
      const pathText =
        record.mode === "choice" && Array.isArray(record.path) && record.path.length
          ? `${record.path.join(" / ")} / `
          : "";
      return record.mode === "choice"
        ? `${record.controlLabel || "控件"} → ${pathText}${record.option}`
        : `${record.label}（${record.on ? "开" : "关"}）`;
    }).join("；");
    reasoningStatusNode.textContent = `推理记忆：${shown}${restoreDetailSuffix()} `;
    reasoningStatusNode.appendChild(
      el(
        "button",
        {
          type: "button",
          onclick: () => {
            clearReasoningRestoreTimer();
            cancelToggleRecord();
            cancelChatGptChoiceRecord?.();
            reasoningMenuTrigger = null;
            clearReasoningRecord();
            reasoningRestoreDetail = null;
            lastRestoreSummary = "已清除记录";
            renderReasoningStatus();
          },
        },
        ["清除"],
      ),
    );
    renderDiagnostics();
  }

  function findRememberedControl(saved: ReasoningRecord): HTMLElement | null {
    const chatGpt = isChatGptHost();
    const searchRoot = chatGpt ? chatGptComposer() : document;
    if (!searchRoot) return null;
    const visible = Array.from(
      searchRoot.querySelectorAll<HTMLElement>(REASONING_CONTROL_SELECTOR),
    ).filter(
      (node) =>
        (!chatGpt || isChatGptRestoreControl(node, saved.mode)) &&
        (saved.mode === "toggle" ? controlOnState(node) !== null : isDropdownTrigger(node)) &&
        !node.closest(REASONING_MENU_SELECTOR) &&
        !isInsideTurboUI(node) &&
        !isNavigationControl(node) &&
        !toolScope.isInside(node) &&
        !isToolControlElement(node) &&
        nodeVisible(node),
    );
    if (saved.key) {
      const byKey = visible.find((node) => controlKey(node) === saved.key);
      if (byKey) return byKey;
    }
    if (saved.mode === "toggle") {
      return visible.find((node) => controlLabel(node) === saved.label) ?? null;
    }
    if (/,\s*currently\b/i.test(saved.key || "")) {
      const prefix = String(saved.key).split(/,\s*currently\b/i)[0].trim();
      const byAccessibleName = visible.find((node) => {
        const ariaLabel = node.getAttribute("aria-label") || "";
        return ariaLabel === saved.key || ariaLabel.startsWith(`${prefix},`);
      });
      if (byAccessibleName) return byAccessibleName;
    }
    if (saved.controlLabel) {
      const byLabel = visible.find((node) => controlLabel(node) === saved.controlLabel);
      if (byLabel) return byLabel;
      const byLabelPrefix = visible.find((node) =>
        controlLabel(node).startsWith(`${saved.controlLabel} `),
      );
      if (byLabelPrefix) return byLabelPrefix;
    }
    // 文案会随选择变化，最后退一步找最像推理/模型选择的控件
    if (chatGpt) {
      const recognizable = [saved.key, saved.controlLabel].some((label) => label && REASONING_CONTROL_PATTERN.test(label));
      return recognizable && visible.length === 1 ? visible[0] : null;
    }
    return visible.find(isReasoningControl) || null;
  }

  function diagnosticsLines(): string[] {
    const host = isChatGptHost()
      ? "ChatGPT"
      : isYuanbaoHost()
        ? "元宝"
        : hostnameMatches(location.hostname.toLowerCase(), ["gemini.google.com"])
          ? "Gemini"
          : location.hostname || "当前页面";
    const enabled = state.rememberReasoning;
    const searchRoot = isChatGptHost() ? chatGptComposer() : document.body;
    const controls = searchRoot
      ? Array.from(
          searchRoot.querySelectorAll<HTMLElement>(REASONING_CONTROL_SELECTOR),
        ).filter(
          (node) =>
            !node.closest(REASONING_MENU_SELECTOR) &&
            !isInsideTurboUI(node) &&
            !isInsideNavigationChrome(node) &&
            !toolScope.isInside(node) &&
            !isToolControlElement(node) &&
            nodeVisible(node) &&
            isReasoningControl(node),
        )
      : [];
    const toggleCount = controls.filter((node) => explicitToggleState(node) !== null).length;
    const menuCount = controls.filter((node) => hasPopupSemantics(node)).length;
    const yuanbaoRecord = readYuanbaoSelectionRecord();
    const genericRecords = readReasoningRecords();
    const recordText = yuanbaoRecord
      ? `模型/模式：${[yuanbaoRecord.model, yuanbaoRecord.mode].filter(Boolean).join(" + ") || "（空）"}`
      : genericRecords.length
        ? genericRecords
            .map((record) =>
              record.mode === "choice"
                ? `${record.controlLabel || "控件"} → ${record.option || "（空）"}`
                : `${record.label || "开关"}：${record.on ? "开" : "关"}`,
            )
            .join("；")
        : "无";
    return [
      `平台：${host}`,
      `推理记忆：${enabled ? "开启" : "关闭"}`,
      isChatGptHost()
        ? `输入区：${searchRoot ? "已定位" : "未找到"}`
        : `页面：${document.readyState}`,
      `可识别控件：${controls.length}（开关 ${toggleCount}，菜单 ${menuCount}）`,
      `已存记录：${recordText}`,
      `最近还原：${lastRestoreSummary || "尚未还原"}`,
    ];
  }

  function renderDiagnostics(): void {
    if (!reasoningDiagnosticsNode) return;
    reasoningDiagnosticsNode.textContent = "";
    for (const line of diagnosticsLines()) {
      reasoningDiagnosticsNode.appendChild(
        el("div", { className: "diagnostics-line" }, [line]),
      );
    }
  }

  function isChatGptRestoreControl(control: HTMLElement, mode: ReasoningRecord["mode"]): boolean {
    if (!isReasoningControl(control) || control.matches(":disabled, [aria-disabled='true']")) return false;
    const toggle = explicitToggleState(control) !== null;
    return mode === "toggle" ? toggle : !toggle && hasPopupSemantics(control);
  }

  function isYuanbaoHost(): boolean {
    if (isChatGptHost()) return false;
    if (
      hostnameMatches(location.hostname.toLowerCase(), [
        "yuanbao.tencent.com",
      ])
    ) {
      return true;
    }
    return Array.from(
      document.querySelectorAll<HTMLElement>(YUANBAO_MODEL_TRIGGER_SELECTOR),
    ).some((node) => !isInsideTurboUI(node));
  }

  function isChatGptHost(): boolean {
    return hostnameMatches(location.hostname.toLowerCase(), [
      "chatgpt.com",
      "chat.openai.com",
    ]);
  }

  function chatGptComposer(): HTMLElement | null {
    const marked = document.querySelector<HTMLElement>(CHATGPT_COMPOSER_SELECTOR);
    if (marked) return marked;

    const input = document.querySelector<HTMLElement>(
      '#prompt-textarea, textarea[name="prompt-textarea"], [contenteditable="true"][role="textbox"], textarea',
    );
    if (!input) return null;

    const ancestors: HTMLElement[] = [];
    for (let node = input.parentElement, depth = 0; node && depth < 8; node = node.parentElement, depth += 1) {
      ancestors.push(node);
    }
    const withReasoningControl = ancestors.find((node) =>
      Array.from(node.querySelectorAll<HTMLElement>(REASONING_CONTROL_SELECTOR)).some(
        (control) =>
          isReasoningControl(control) &&
          !control.closest(REASONING_MENU_SELECTOR) &&
          !isInsideTurboUI(control),
      ),
    );
    return withReasoningControl ?? ancestors.find((node) =>
      node.matches(
        'form, [data-testid*="composer" i], [class*="composer" i], [class*="input-area" i]',
      ),
    ) ?? input.parentElement;
  }

  function containsChatGptComposerCandidate(node: Node): boolean {
    return containsSelector(
      node,
      `${CHATGPT_COMPOSER_SELECTOR}, form, [data-testid*="composer" i], [class*="composer" i], #prompt-textarea, textarea[name="prompt-textarea"], [contenteditable="true"][role="textbox"]`,
    );
  }

  function cleanSelectionText(raw: string): string {
    return raw.replace(/\s+/g, " ").trim().slice(0, 120);
  }

  function selectionMatches(actual: string, expected: string): boolean {
    return (
      actual.toLowerCase().replace(/\s+/g, " ").trim() ===
      expected.toLowerCase().replace(/\s+/g, " ").trim()
    );
  }

  function yuanbaoTrigger(): HTMLElement | null {
    return (
      Array.from(
        document.querySelectorAll<HTMLElement>(YUANBAO_MODEL_TRIGGER_SELECTOR),
      ).find((node) => !isInsideTurboUI(node) && nodeVisible(node)) ?? null
    );
  }

  function yuanbaoPanelOpen(trigger: HTMLElement): boolean {
    return trigger.getAttribute("aria-expanded") === "true";
  }

  function yuanbaoSelectionKey(record: YuanbaoSelectionRecord): string {
    return `${conversationKey}|${record.model || ""}|${record.mode || ""}`;
  }

  /**
   * Yuanbao pushes a history entry while it applies a new model, and the SPA
   * history patch answers that with another restore request. Reopening the
   * picker to re-read a record this document already applied leaves the panel
   * on screen, so treat an applied record as settled while the page still
   * shows it and the picker is closed. A reload starts a fresh instance with
   * no applied record, so the first load after a refresh still restores.
   */
  function yuanbaoSelectionApplied(
    record: YuanbaoSelectionRecord,
    trigger: HTMLElement | null,
  ): boolean {
    if (!trigger || !yuanbaoAppliedKey) return false;
    if (yuanbaoAppliedKey !== yuanbaoSelectionKey(record)) return false;
    if (Date.now() - yuanbaoAppliedAt > YUANBAO_APPLIED_WINDOW_MS) return false;
    if (yuanbaoPanelOpen(trigger) || yuanbaoMainMenu() || yuanbaoModelMenu()) {
      return false;
    }
    return !record.mode || selectionMatches(yuanbaoModeValue(trigger), record.mode);
  }

  function yuanbaoMainMenu(): HTMLElement | null {
    const rows = Array.from(
      document.querySelectorAll<HTMLElement>(YUANBAO_MODEL_ROW_SELECTOR),
    ).filter((row) => !isInsideTurboUI(row) && nodeVisible(row));
    for (const row of rows) {
      const menu = row.closest(REASONING_MENU_SELECTOR);
      if (
        menu instanceof HTMLElement &&
        menu.getAttribute("aria-label") !== "模型列表" &&
        nodeVisible(menu)
      ) {
        return menu;
      }
    }
    return null;
  }

  function yuanbaoModelMenu(): HTMLElement | null {
    return (
      Array.from(
        document.querySelectorAll<HTMLElement>(YUANBAO_MODEL_MENU_SELECTOR),
      ).find((node) => !isInsideTurboUI(node) && nodeVisible(node)) ?? null
    );
  }

  function yuanbaoLeafTexts(row: HTMLElement): string[] {
    const leaves = Array.from(row.querySelectorAll<HTMLElement>("span"))
      .filter(
        (node) =>
          !isInsideTurboUI(node) &&
          nodeVisible(node) &&
          node.querySelector("span") === null,
      )
      .map((node) => cleanSelectionText(node.textContent || ""))
      .filter(Boolean);
    if (leaves.length) return leaves;
    return (row.innerText || row.textContent || "")
      .split("\n")
      .map(cleanSelectionText)
      .filter(Boolean);
  }

  function yuanbaoRowTitle(row: HTMLElement): string {
    return yuanbaoLeafTexts(row)[0] || "";
  }

  function yuanbaoModeValue(trigger: HTMLElement | null): string {
    if (!trigger) return "";
    const label = trigger.querySelector(YUANBAO_MODE_LABEL_SELECTOR);
    if (label instanceof HTMLElement) {
      const text = cleanSelectionText(label.textContent || "");
      if (text) return text;
    }
    const main = yuanbaoMainMenu();
    if (main) {
      const selected = yuanbaoModeRows(main).find(
        (row) => choiceRowIsSelected(row) === true,
      );
      if (selected) return yuanbaoRowTitle(selected);
    }
    return "";
  }

  function yuanbaoModeRows(menu: HTMLElement): HTMLElement[] {
    return Array.from(
      menu.querySelectorAll<HTMLElement>(CHOICE_RADIO_SELECTOR),
    ).filter((row) => {
      if (isInsideTurboUI(row) || !nodeVisible(row)) return false;
      if (row.closest(REASONING_MENU_SELECTOR) !== menu) return false;
      return !row.matches(YUANBAO_MODEL_ROW_SELECTOR);
    });
  }

  function yuanbaoModelRow(menu: HTMLElement): HTMLElement | null {
    return (
      Array.from(
        menu.querySelectorAll<HTMLElement>(YUANBAO_MODEL_ROW_SELECTOR),
      ).find((row) => row.closest(REASONING_MENU_SELECTOR) === menu) ?? null
    );
  }

  function yuanbaoModelValue(menu: HTMLElement | null): string {
    if (menu) {
      const row = yuanbaoModelRow(menu);
      if (row) {
        const parts = yuanbaoLeafTexts(row);
        if (parts.length >= 2) return parts[1];
      }
    }
    const modelMenu = yuanbaoModelMenu();
    if (modelMenu) {
      const selected = Array.from(
        modelMenu.querySelectorAll<HTMLElement>(CHOICE_RADIO_SELECTOR),
      ).find(
        (row) =>
          row.closest(REASONING_MENU_SELECTOR) === modelMenu &&
          choiceRowIsSelected(row) === true,
      );
      if (selected) return yuanbaoRowTitle(selected);
    }
    return "";
  }

  function yuanbaoSelectionRow(
    menu: HTMLElement,
    expected: string,
  ): HTMLElement | null {
    return (
      Array.from(
        menu.querySelectorAll<HTMLElement>(CHOICE_RADIO_SELECTOR),
      ).find(
        (row) =>
          row.closest(REASONING_MENU_SELECTOR) === menu &&
          selectionMatches(yuanbaoRowTitle(row), expected),
      ) ?? null
    );
  }

  function yuanbaoModelConflicts(model: string, mode: string): boolean {
    if (!model || !mode) return false;
    return /^hy4\b/i.test(model) && !selectionMatches(mode, "专家模式");
  }

  function closeYuanbaoPanel(
    trigger: HTMLElement,
    done: () => void,
    token: number,
    attempt = 0,
  ): void {
    if (restoreIsStale(token)) return;
    if (!trigger.isConnected) {
      done();
      return;
    }
    // Yuanbao updates aria-expanded asynchronously, so a mounted menu still
    // counts as open even when the trigger attribute lags behind.
    const expanded = yuanbaoPanelOpen(trigger);
    const mounted = yuanbaoMainMenu() !== null || yuanbaoModelMenu() !== null;
    if (!expanded && !mounted) {
      done();
      return;
    }
    if (attempt >= 8) {
      done();
      return;
    }
    // The first click always targets an open panel. The retry waits for the
    // trigger attribute, because a menu node alone may already be detaching.
    if (attempt === 0) {
      clickControlOnce(trigger);
    } else if (attempt === 4 && expanded) {
      clickControlOnce(trigger);
    }
    window.setTimeout(() => {
      closeYuanbaoPanel(trigger, done, token, attempt + 1);
    }, 160);
  }

  function waitForYuanbao(
    read: () => HTMLElement | null,
    done: (node: HTMLElement | null) => void,
    token: number,
    attempt = 0,
  ): void {
    if (restoreIsStale(token)) return;
    const node = read();
    if (node || attempt >= 12) {
      done(node);
      return;
    }
    window.setTimeout(() => {
      waitForYuanbao(read, done, token, attempt + 1);
    }, 160);
  }

  function openYuanbaoPanel(
    trigger: HTMLElement,
    done: (menu: HTMLElement | null) => void,
    token: number,
  ): void {
    if (restoreIsStale(token)) return;
    const open = yuanbaoMainMenu();
    if (open) {
      done(open);
      return;
    }
    if (trigger.getAttribute("aria-expanded") !== "true") {
      if (!clickControlOnce(trigger)) {
        done(null);
        return;
      }
    }
    waitForYuanbao(
      yuanbaoMainMenu,
      (menu) => {
        if (restoreIsStale(token)) return;
        done(menu);
      },
      token,
    );
  }

  function waitYuanbaoSelection(
    read: () => string,
    expected: string,
    done: (ok: boolean) => void,
    token: number,
    attempt = 0,
  ): void {
    if (restoreIsStale(token)) return;
    const actual = read();
    if (actual && selectionMatches(actual, expected)) {
      done(true);
      return;
    }
    if (attempt >= 10) {
      done(false);
      return;
    }
    window.setTimeout(
      () => waitYuanbaoSelection(read, expected, done, token, attempt + 1),
      160,
    );
  }

  /**
   * Yuanbao opens the model submenu from pointer movement. A click on the
   * parent row only toggles it on some builds, so hover first and keep the
   * click as a fallback instead of waiting on a menu that never appears.
   */
  function openYuanbaoModelSubmenu(
    parent: HTMLElement,
    done: (menu: HTMLElement | null) => void,
    token: number,
    attempt = 0,
  ): void {
    if (restoreIsStale(token)) return;
    const opened = yuanbaoModelMenu();
    if (opened) {
      done(opened);
      return;
    }
    if (attempt >= 8) {
      done(null);
      return;
    }
    hoverControlOnce(parent);
    if (attempt >= 3) clickControlOnce(interactiveTarget(parent));
    window.setTimeout(() => {
      openYuanbaoModelSubmenu(parent, done, token, attempt + 1);
    }, 180);
  }

  function restoreYuanbaoModel(
    saved: YuanbaoSelectionRecord,
    trigger: HTMLElement,
    token: number,
    done: (ok: boolean, conclusive: boolean) => void,
  ): void {
    if (!saved.model) {
      done(true, false);
      return;
    }
    openYuanbaoPanel(
      trigger,
      (menu) => {
        if (!menu) {
          done(false, false);
          return;
        }
        const current = yuanbaoModelValue(menu);
        if (current && selectionMatches(current, saved.model || "")) {
          done(true, false);
          return;
        }
        const choose = (modelMenu: HTMLElement): void => {
          const row = yuanbaoSelectionRow(modelMenu, saved.model || "");
          if (!row) {
            done(false, true);
            return;
          }
          if (choiceRowIsSelected(row) === true) {
            done(true, false);
            return;
          }
          if (!clickControlOnce(interactiveTarget(row))) {
            done(false, false);
            return;
          }
          window.setTimeout(() => {
            if (restoreIsStale(token)) return;
            openYuanbaoPanel(
              trigger,
              (currentMenu) => {
                if (!currentMenu) {
                  done(false, false);
                  return;
                }
                waitYuanbaoSelection(
                  () => yuanbaoModelValue(currentMenu),
                  saved.model || "",
                  (ok) => done(ok, !ok),
                  token,
                );
              },
              token,
            );
          }, 220);
        };
        const modelMenu = yuanbaoModelMenu();
        if (modelMenu) {
          choose(modelMenu);
          return;
        }
        const parent = yuanbaoModelRow(menu);
        if (!parent) {
          done(false, true);
          return;
        }
        openYuanbaoModelSubmenu(
          parent,
          (sub) => {
            if (restoreIsStale(token)) return;
            if (!sub) {
              done(false, false);
              return;
            }
            choose(sub);
          },
          token,
        );
      },
      token,
    );
  }

  function restoreYuanbaoMode(
    saved: YuanbaoSelectionRecord,
    trigger: HTMLElement,
    token: number,
    done: (ok: boolean, conclusive: boolean) => void,
  ): void {
    if (!saved.mode) {
      done(true, false);
      return;
    }
    openYuanbaoPanel(
      trigger,
      (menu) => {
        if (!menu) {
          done(false, false);
          return;
        }
        const current = yuanbaoModeValue(trigger);
        if (current && selectionMatches(current, saved.mode || "")) {
          done(true, false);
          return;
        }
        const row = yuanbaoSelectionRow(menu, saved.mode || "");
        if (!row) {
          done(false, true);
          return;
        }
        if (choiceRowIsSelected(row) === true) {
          done(true, false);
          return;
        }
        if (!clickControlOnce(interactiveTarget(row))) {
          done(false, false);
          return;
        }
        waitYuanbaoSelection(
          () => yuanbaoModeValue(trigger),
          saved.mode || "",
          (ok) => done(ok, !ok),
          token,
        );
      },
      token,
    );
  }

  function migrateYuanbaoReasoningRecord(
    trigger: HTMLElement | null,
  ): YuanbaoSelectionRecord | null {
    const legacy = readReasoningRecord(undefined, "choice");
    const option = cleanSelectionText(legacy?.option || legacy?.label || "");
    if (!option) return null;
    const mode = yuanbaoModeValue(trigger);
    let record: YuanbaoSelectionRecord | null = null;
    if (/^(?:hy\s?\d|hy[0-9]|deepseek|混元)/i.test(option)) {
      record = { model: option };
    } else if (/快速|深度|专家|expert|think/i.test(option)) {
      record = { mode: option };
    }
    if (!record) return null;
    if (mode && !record.mode) record.mode = mode;
    record.ts = Date.now();
    writeYuanbaoSelectionRecord(record);
    return record;
  }

  function restoreYuanbaoSelection(): void {
    const trigger = yuanbaoTrigger();
    const stored = readYuanbaoSelectionRecord();
    const saved = stored ?? migrateYuanbaoReasoningRecord(trigger);
    if (!saved) {
      finishScheduledRestore();
      return;
    }
    if (yuanbaoSelectionApplied(saved, trigger)) {
      finishScheduledRestore();
      return;
    }
    if (applyingReasoning) return;
    setReasoningPending(true);
    if (!trigger) return;
    if (!restoreCoordinator.tryAcquire("reasoning")) return;
    if (yuanbaoModelConflicts(saved.model || "", saved.mode || "")) {
      yuanbaoActionStatus = "模型与模式组合不兼容，已停止恢复";
      lastRestoreSummary = yuanbaoActionStatus;
      finishScheduledRestore();
      setRestoreDetail("incompatible");
      return;
    }
    const token = beginRestore();
    applyingReasoning = true;
    setReasoningPending(true);
    let settled = false;
    let modelConfirmed = !saved.model;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      applyingReasoning = false;
      finishScheduledRestore();
      yuanbaoActionStatus = ok ? "已恢复模型与模式" : "未能恢复模型与模式";
      lastRestoreSummary = yuanbaoActionStatus;
      if (ok) {
        yuanbaoAppliedKey = yuanbaoSelectionKey(saved);
        yuanbaoAppliedAt = Date.now();
      }
      setRestoreDetail(ok ? "ok" : "missing");
    };
    const settleAfter = (
      ok: boolean,
      conclusive: boolean,
      next: () => void,
    ): void => {
      if (settled || restoreIsStale(token)) return;
      if (!ok) {
        closeYuanbaoPanel(trigger, () => finish(false), token);
        return;
      }
      if (conclusive) {
        closeYuanbaoPanel(trigger, () => finish(false), token);
        return;
      }
      next();
    };
    const verifyAndClose = (): void => {
      if (settled || restoreIsStale(token)) return;
      openYuanbaoPanel(
        trigger,
        (menu) => {
          const modeOk =
            !saved.mode ||
            selectionMatches(yuanbaoModeValue(trigger), saved.mode);
          const modelOk =
            !saved.model ||
            (modelConfirmed &&
              (!menu || selectionMatches(yuanbaoModelValue(menu), saved.model)));
          closeYuanbaoPanel(trigger, () => finish(modeOk && modelOk), token);
        },
        token,
      );
    };
    restoreYuanbaoModel(
      saved,
      trigger,
      token,
      (modelOk, modelConclusive) => {
        if (modelOk && !modelConclusive) modelConfirmed = true;
        settleAfter(modelOk, modelConclusive, () => {
          restoreYuanbaoMode(
            saved,
            trigger,
            token,
            (modeOk, modeConclusive) => {
              settleAfter(modeOk, modeConclusive, verifyAndClose);
            },
          );
        });
      },
    );
  }

  function mergeYuanbaoSelection(
    next: YuanbaoSelectionRecord,
  ): YuanbaoSelectionRecord | null {
    const previous = readYuanbaoSelectionRecord();
    const merged: YuanbaoSelectionRecord = {
      ...(previous || {}),
      ...(next.model ? { model: next.model } : {}),
      ...(next.mode ? { mode: next.mode } : {}),
      ts: Date.now(),
    };
    if (!merged.model && !merged.mode) return null;
    writeYuanbaoSelectionRecord(merged);
    // The page now shows this selection, so a restore request must not
    // reopen the picker to apply it again.
    yuanbaoAppliedKey = yuanbaoSelectionKey(merged);
    yuanbaoAppliedAt = Date.now();
    return merged;
  }

  function cancelYuanbaoRecordTimers(): void {
    for (const timer of yuanbaoRecordTimers.splice(0)) {
      window.clearTimeout(timer);
    }
  }

  function scheduleYuanbaoRecordSync(intent: "model" | "mode"): void {
    cancelYuanbaoRecordTimers();
    cancelToggleRecord();
    for (const delay of [120, 420, 900]) {
      yuanbaoRecordTimers.push(
        window.setTimeout(() => {
          syncYuanbaoSelection(intent);
        }, delay),
      );
    }
  }

  function syncYuanbaoSelection(intent: "model" | "mode"): void {
    if (applyingReasoning) return;
    const trigger = yuanbaoTrigger();
    const main = yuanbaoMainMenu();
    const modelMenu = yuanbaoModelMenu();
    const model = modelMenu
      ? (() => {
          const selected = Array.from(
            modelMenu.querySelectorAll<HTMLElement>(CHOICE_RADIO_SELECTOR),
          ).find(
            (row) =>
              row.closest(REASONING_MENU_SELECTOR) === modelMenu &&
              choiceRowIsSelected(row) === true,
          );
          return selected ? yuanbaoRowTitle(selected) : "";
        })()
      : main
        ? yuanbaoModelValue(main)
        : "";
    const mode = yuanbaoModeValue(trigger);
    const previous = readYuanbaoSelectionRecord();
    const next: YuanbaoSelectionRecord = {
      model:
        intent === "model" ? previous?.model || "" : model || previous?.model || "",
      mode:
        intent === "mode" ? previous?.mode || "" : mode || previous?.mode || "",
      ts: Date.now(),
    };
    if (!next.model && !next.mode) return;
    if (
      previous &&
      previous.model === next.model &&
      previous.mode === next.mode
    ) {
      return;
    }
    writeYuanbaoSelectionRecord(next);
    markRecorded();
  }

  function handleYuanbaoSelectionClick(target: Element, trusted: boolean): boolean {
    if (!isYuanbaoHost()) return false;
    const trigger = yuanbaoTrigger();
    if (!trigger) return false;
    // Only clicks inside the Yuanbao model picker belong to this recorder.
    // Other reasoning controls on Yuanbao keep the generic capture path.
    const main = yuanbaoMainMenu();
    const modelMenu = yuanbaoModelMenu();
    const inPicker =
      target.closest(YUANBAO_MODEL_TRIGGER_SELECTOR) !== null ||
      (main !== null && main.contains(target)) ||
      (modelMenu !== null && modelMenu.contains(target));
    if (!inPicker) return false;
    if (target.closest(YUANBAO_MODEL_TRIGGER_SELECTOR)) return true;
    const modelRow =
      modelMenu instanceof HTMLElement
        ? (Array.from(
            modelMenu.querySelectorAll<HTMLElement>(CHOICE_RADIO_SELECTOR),
          ).find(
            (row) =>
              row.closest(REASONING_MENU_SELECTOR) === modelMenu &&
              (row === target || row.contains(target)),
          ) ?? null)
        : null;
    if (modelRow) {
      const model = yuanbaoRowTitle(modelRow);
      if (!model) return true;
      if (trusted) recordReasoningInteraction();
      mergeYuanbaoSelection({ model, mode: yuanbaoModeValue(trigger) });
      renderReasoningStatus();
      scheduleYuanbaoRecordSync("model");
      return true;
    }
    if (!main) return false;
    const modeRow =
      Array.from(main.querySelectorAll<HTMLElement>(CHOICE_RADIO_SELECTOR)).find(
        (row) =>
          row.closest(REASONING_MENU_SELECTOR) === main &&
          !row.matches(YUANBAO_MODEL_ROW_SELECTOR) &&
          (row === target || row.contains(target)),
      ) ?? null;
    if (!modeRow) return main.contains(target);
    const mode = yuanbaoRowTitle(modeRow);
    if (!mode) return true;
    if (trusted) recordReasoningInteraction();
    mergeYuanbaoSelection({
      model: yuanbaoModelValue(main),
      mode,
    });
    renderReasoningStatus();
    scheduleYuanbaoRecordSync("mode");
    return true;
  }

  type RestoreOutcome =
    | "applied"
    | "unconfirmed"
    | "missing"
    | "incompatible"
    | "retry";

  function applyReasoningRecord(
    saved: ReasoningRecord,
    done: (outcome: RestoreOutcome) => void,
  ): void {
    if (saved.mode === "toggle" && typeof saved.on !== "boolean") {
      done("incompatible");
      return;
    }
    const control = findRememberedControl(saved);
    if (!control) {
      done("missing");
      return;
    }
    if (applyingReasoning) {
      done("retry");
      return;
    }
    const stableKey = controlKey(control);
    const chatGpt = isChatGptHost();
    if (!chatGpt && saved.mode === "choice" && stableKey && saved.key !== stableKey) {
      saved.key = stableKey;
      writeReasoningRecord(saved);
    }

    if (saved.mode === "choice" && /,\s*currently\b/i.test(saved.option || "")) {
      const normalized = String(saved.option).replace(/^.*\bcurrently\s+/i, "").trim();
      if (normalized) {
        saved.option = normalized;
        writeReasoningRecord(saved);
      }
    }

    if (saved.mode === "choice" && saved.option) {
      if (choiceLooksApplied(saved, control)) {
        done("applied");
        return;
      }
      const attemptKey = choiceAttemptKey(control, saved);
      const attempts = choiceRestoreAttempts.get(attemptKey) ?? 0;
      if (attempts >= 2) {
        done("unconfirmed");
        return;
      }
      choiceRestoreAttempts.set(attemptKey, attempts + 1);
      if (chatGpt) {
        restoreChatGptChoice(saved, control, (applied) =>
          done(applied ? "applied" : "unconfirmed"),
        );
        return;
      }
      const token = beginRestore();
      // Retry only transient failures; an unavailable saved option cannot appear later.
      const restore = Array.isArray(saved.path) ? restorePathChoice : restoreChoice;
      restore(saved, control, (ok: boolean, conclusive: boolean): void => {
        const settled = ok || conclusive === true || attempts + 1 >= 2;
        done(ok ? "applied" : settled ? "unconfirmed" : "retry");
        if (settled) restoreCoordinator.release("reasoning");
      }, token);
      return;
    }

    if (saved.mode !== "toggle") {
      done("incompatible");
      return;
    }
    const now = controlOnState(control);
    if (now === (saved.on === true)) {
      done("applied");
      return;
    }
    if (now === null) {
      done("unconfirmed");
      return;
    }
    const desired = saved.on === true;
    const attemptKey = toggleAttemptKey(control, desired);
    if (!takeToggleRestoreAttempt(control, attemptKey)) {
      done("unconfirmed");
      return;
    }
    const token = beginRestore();
    applyingReasoning = true;
    if (!clickControlOnce(control)) {
      applyingReasoning = false;
      done("unconfirmed");
      return;
    }
    if (chatGpt) {
      settleChatGptToggle(control, saved, (result) => done(result));
      return;
    }
    settleToggleCorrection(control, desired, token, (applied) =>
      done(applied ? "applied" : "unconfirmed"),
    );
  }

  function takeToggleRestoreAttempt(control: HTMLElement, key: string): boolean {
    if (isChatGptHost()) {
      const attempts = chatGptToggleAttempts.get(key) ?? [];
      if (attempts.includes(control) || attempts.length >= 2) return false;
      chatGptToggleAttempts.set(key, [...attempts, control]);
      return true;
    }
    if (correctedToggleAttempts.has(key)) return false;
    correctedToggleAttempts.add(key);
    return true;
  }

  function applyReasoningMemory(): void {
    if (reasoningRestoreRunning) {
      reasoningRestoreRetryPending = true;
      return;
    }
    syncConversationScope();
    if (isEngineDormant() || !state.rememberReasoning) {
      clearReasoningRestoreTimer();
      return;
    }
    if (isYuanbaoHost() && !canRestoreChoice("reasoning")) {
      finishScheduledRestore();
      return;
    }
    if (isYuanbaoHost() || readYuanbaoSelectionRecord()) {
      restoreYuanbaoSelection();
      return;
    }
    const records = readReasoningRecords();
    if (!records.length) {
      finishScheduledRestore();
      return;
    }
    reasoningRestoreRunning = true;
    reasoningRestoreRetryPending = false;
    let index = 0;
    const outcomes: RestoreOutcome[] = [];
    const applyNext = (): void => {
      if (index >= records.length) {
        reasoningRestoreRunning = false;
        if (boundaryObserver && isChatGptHost()) {
          boundaryChatGptControls = snapshotChatGptBoundaryControls();
        }
        const failed = outcomes.filter((outcome) => outcome !== "applied");
        if (!failed.length) {
          lastRestoreSummary = "已还原";
          setRestoreDetail("ok");
          finishScheduledRestore();
        } else if (
          reasoningRestoreRetryPending ||
          failed.includes("retry")
        ) {
          lastRestoreSummary = "还原进行中";
          setRestoreDetail("busy");
          queueReasoningRestore();
        } else if (failed.includes("incompatible")) {
          lastRestoreSummary = "记录与当前页面不兼容";
          setRestoreDetail("incompatible");
          finishScheduledRestore();
        } else if (failed.includes("missing")) {
          lastRestoreSummary = "有记录未能还原：未找到控件";
          setRestoreDetail("missing");
        } else {
          lastRestoreSummary = "有记录未能确认还原";
          setRestoreDetail("unconfirmed");
          finishScheduledRestore();
        }
        return;
      }
      const saved = records[index++];
      applyReasoningRecord(saved, (outcome) => {
        outcomes.push(outcome);
        applyNext();
      });
    };
    applyNext();
  }

  function containsSelector(node: Node, selector: string): boolean {
    if (!(node instanceof Element)) return false;
    return node.matches(selector) || node.querySelector(selector) !== null;
  }

  function queueReasoningRestore(): void {
    if (reasoningRestoreDone || reasoningRestoreFrame) return;
    if (reasoningRestoreRunning || applyingReasoning) {
      reasoningRestoreRetryPending = true;
      if (!chatGptToggleCheck) return;
    }
    reasoningRestoreFrame = window.requestAnimationFrame(() => {
      reasoningRestoreFrame = 0;
      if (`${location.origin}${location.pathname}` !== conversationKey) {
        clearReasoningRestoreTimer();
        return;
      }
      if (chatGptToggleCheck) chatGptToggleCheck();
      else applyReasoningMemory();
    });
  }

  function controlsChanged(record: MutationRecord): boolean {
    const target = record.target instanceof Element ? record.target : record.target.parentElement;
    if (target?.closest(REASONING_CONTROL_SELECTOR)) return true;
    return Array.from(record.addedNodes).some((node) => containsSelector(node, REASONING_CONTROL_SELECTOR)) ||
      Array.from(record.removedNodes).some((node) => containsSelector(node, REASONING_CONTROL_SELECTOR));
  }

  function observeChatGptComposer(): void {
    const composer = chatGptComposer();
    reasoningRestoreObserver?.disconnect();
    const observer = new MutationObserver((records) => {
      if (!composer?.isConnected) {
        const found = records.some((record) =>
          Array.from(record.addedNodes).some(containsChatGptComposerCandidate),
        );
        if (found) observeChatGptComposer();
        return;
      }
      if (records.some((record) => composer.contains(record.target) && controlsChanged(record))) {
        queueReasoningRestore();
      }
    });
    reasoningRestoreObserver = observer;
    if (!composer) {
      observer.observe(document.documentElement, {
        childList: true, subtree: true,
      });
      return;
    }
    observer.observe(composer, {
      childList: true, characterData: true, subtree: true, attributes: true,
      attributeFilter: ["aria-pressed", "aria-checked", "aria-selected", "aria-haspopup", "aria-expanded", "aria-label", "aria-disabled", "data-testid", "data-state", "disabled", "hidden"],
    });
    for (let parent = composer.parentElement; parent; parent = parent.parentElement) {
      observer.observe(parent, { childList: true });
    }
    queueReasoningRestore();
  }

  function observeReasoningRestore(): void {
    if (isChatGptHost()) {
      observeChatGptComposer();
      return;
    }
    if (!document.body) return;
    const selector = isYuanbaoHost() ? YUANBAO_MODEL_TRIGGER_SELECTOR : REASONING_CONTROL_SELECTOR;
    reasoningRestoreObserver = new MutationObserver((records) => {
      if (records.some((record) => {
        if (record.type === "attributes") {
          const target = record.target instanceof Element ? record.target : null;
          return Boolean(target?.matches(selector) || target?.closest(selector));
        }
        return Array.from(record.addedNodes).some((node) => containsSelector(node, selector));
      })) {
        queueReasoningRestore();
      }
    });
    reasoningRestoreObserver.observe(document.body, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ["aria-pressed", "aria-checked", "aria-selected", "aria-expanded", "aria-haspopup", "aria-label", "data-state", "data-testid", "disabled", "hidden"],
    });
  }

  function finishScheduledRestore(): void {
    reasoningRestoreDone = true;
    reasoningRestoreObserver?.disconnect();
    reasoningRestoreObserver = null;
    if (reasoningRestoreFrame) window.cancelAnimationFrame(reasoningRestoreFrame);
    reasoningRestoreFrame = 0;
    if (reasoningRestoreDeadline) window.clearTimeout(reasoningRestoreDeadline);
    reasoningRestoreDeadline = 0;
    releaseReasoningRestore();
  }

  function clearReasoningRestoreTimer(): void {
    stopBoundaryAudit();
    if (restoringChatGptRoot) closeChatGptMenu(restoringChatGptRoot);
    stopReasoningRestore();
    if (state.rememberReasoning && !isEngineDormant()) return;
    cancelToggleRecord();
    cancelChatGptChoiceRecord?.();
    reasoningMenuTrigger = null;
  }

  function teardown(): void {
    stopBoundaryAudit();
    clearReasoningRestoreTimer();
    removeInteractionHandler();
  }

  function cancelRestoreForUserChoice(owner: RestoreOwner): void {
    stopBoundaryAudit();
    const trigger = owner === "tools" && applyingReasoning && isYuanbaoHost()
      ? yuanbaoTrigger()
      : null;
    stopReasoningRestore();
    if (trigger && yuanbaoPanelOpen(trigger)) {
      try {
        triggerSendButton(trigger);
      } catch (error: unknown) {
        reportRecoverableError("close Yuanbao restore panel", error);
      }
    }
  }

  function stopReasoningRestore(): void {
    finishScheduledRestore();
    stopWatchingChatGptMenu();
    stopChatGptMenuFocusGuard();
    chatGptToggleCheck = null;
    reasoningRestoreRunning = false;
    reasoningRestoreRetryPending = false;
    window.clearTimeout(reasoningSettleTimer);
    reasoningSettleTimer = 0;
    for (const timer of popupCloseTimers.splice(0)) window.clearTimeout(timer);
    cancelYuanbaoRecordTimers();
    restoreToken += 1;
    applyingReasoning = false;
  }

  function scheduleReasoningRestore(): void {
    stopBoundaryAudit();
    const routeChanged = `${location.origin}${location.pathname}` !== conversationKey;
    clearReasoningRestoreTimer();
    startScheduledReasoningRestore();
    if (isChatGptHost() && routeChanged) armBoundaryAudit();
  }

  function startScheduledReasoningRestore(): void {
    if (restoringChatGptRoot) closeChatGptMenu(restoringChatGptRoot);
    stopReasoningRestore();
    syncConversationScope();
    reasoningRestoreDone = false;
    if (isEngineDormant()) return;
    if (!state.rememberReasoning) return;
    const yuanbaoRecord = readYuanbaoSelectionRecord();
    if (!yuanbaoRecord && !readReasoningRecords().length) return;
    // The panel change that applies a saved model can also push a history
    // entry, and the history patch asks for another restore. Starting a fresh
    // cycle for a record this page already applied only reopens the picker.
    if (
      yuanbaoRecord &&
      isYuanbaoHost() &&
      yuanbaoSelectionApplied(yuanbaoRecord, yuanbaoTrigger())
    ) {
      reasoningRestoreDone = true;
      releaseReasoningRestore();
      return;
    }
    const yuanbao = isYuanbaoHost() || yuanbaoRecord !== null;
    if (yuanbao) setReasoningPending(true);
    reasoningRestoreDeadline = window.setTimeout(() => {
      if (yuanbao && restoreCoordinator.isPending("reasoning")) {
        yuanbaoActionStatus = yuanbaoTrigger() ? "未能恢复模型与模式" : "未找到模型菜单，已停止恢复";
        lastRestoreSummary = yuanbaoActionStatus;
        reasoningRestoreDetail = {
          tone: "timeout",
          text: yuanbaoTrigger()
            ? "还原超时，可手动选择一次"
            : "还原超时：未找到模型菜单",
        };
        renderReasoningStatus();
      } else if (!yuanbao) {
        lastRestoreSummary = "还原超时";
        setRestoreDetail("timeout", "还原超时，可手动选择一次");
      }
      clearReasoningRestoreTimer();
    }, REASONING_RESTORE_TIMEOUT_MS);
    observeReasoningRestore();
    if (isChatGptHost()) queueReasoningRestore();
    else applyReasoningMemory();
  }

  /**
   * Re-audit the restore after an in-place new chat.
   *
   * The site resets the conversation asynchronously after its control is
   * pressed, so the record can be applied to the outgoing controls and the
   * cycle can finish before the reset renders. Wait for the selector state to
   * change, then run the restore again; a bounded number of reruns keeps a
   * site that never resets from looping, and the deadline covers a reset that
   * arrives late.
   */
  function noteConversationBoundary(): void {
    if (isEngineDormant() || !state.rememberReasoning) return;
    if (isChatGptHost()) {
      resetRestoreScope();
      scheduleReasoningRestore();
    }
    armBoundaryAudit();
  }

  function armBoundaryAudit(): void {
    if (isEngineDormant() || !state.rememberReasoning) return;
    if (!readYuanbaoSelectionRecord() && !readReasoningRecords().length) return;
    stopBoundaryAudit();
    boundaryReruns = 0;
    boundaryTrigger = isYuanbaoHost() ? yuanbaoTrigger() : null;
    boundaryChatGptControls = isChatGptHost() ? snapshotChatGptBoundaryControls() : [];
    // The observer only books a check. Reading the page here would query the
    // whole document and force layout for every mutation batch the site emits,
    // inside its own update; the debounced check does all reads once the page
    // has settled.
    boundaryObserver = new MutationObserver(scheduleBoundaryRerun);
    if (document.body) {
      boundaryObserver.observe(document.body, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "aria-expanded",
          "aria-checked",
          "aria-selected",
          "aria-pressed",
          "data-input-label",
          "data-state",
        ],
      });
    }
    boundaryDeadline = window.setTimeout(
      stopBoundaryAudit,
      REASONING_RESTORE_TIMEOUT_MS,
    );
    scheduleBoundaryRerun();
  }

  /**
   * Whether the page no longer shows the remembered values.
   *
   * The in-place reset usually rebuilds the switcher, so a replaced trigger is
   * drift even before its text changes; the visible mode and an open picker
   * cover the rest. Other hosts expose the control directly.
   */
  function boundaryDrifted(): boolean {
    if (isChatGptHost()) {
      const controls = snapshotChatGptBoundaryControls();
      return controls.length !== boundaryChatGptControls.length || controls.some((current, index) => {
        const previous = boundaryChatGptControls[index];
        return current.control !== previous.control || current.label !== previous.label || current.on !== previous.on;
      });
    }
    const record = readYuanbaoSelectionRecord();
    if (isYuanbaoHost() || record) {
      const trigger = yuanbaoTrigger();
      if (!record || !trigger) return true;
      if (trigger !== boundaryTrigger) return true;
      if (yuanbaoPanelOpen(trigger) || yuanbaoMainMenu() || yuanbaoModelMenu()) {
        return true;
      }
      return (
        Boolean(record.mode) &&
        !selectionMatches(yuanbaoModeValue(trigger), record.mode || "")
      );
    }
    return readReasoningRecords().some((saved) => {
      const control = findRememberedControl(saved);
      if (!control) return true;
      if (saved.mode === "toggle") {
        return controlOnState(control) !== (saved.on === true);
      }
      return !choiceLooksApplied(saved, control);
    });
  }

  function scheduleBoundaryRerun(): void {
    if (boundaryRerunTimer) return;
    boundaryRerunTimer = window.setTimeout(() => {
      boundaryRerunTimer = 0;
      if (boundaryReruns >= BOUNDARY_RERUN_LIMIT) {
        stopBoundaryAudit();
        return;
      }
      // A restore of ours still owns the page state. Its open picker is not
      // drift from the site's reset, and pressing the trigger underneath it
      // would fight the restore; wait for it to settle instead of dropping
      // the check, since the mutations it emits may all land before this
      // timer fired. The audit deadline bounds the wait.
      if (applyingReasoning || reasoningRestoreRunning) {
        scheduleBoundaryRerun();
        return;
      }
      // The mutations may have come from a restore that is now settled, so
      // decide from the live page state rather than the record that woke us.
      if (!boundaryDrifted()) return;
      boundaryReruns += 1;
      resetRestoreScope();
      boundaryTrigger = isYuanbaoHost() ? yuanbaoTrigger() : null;
      startScheduledReasoningRestore();
    }, BOUNDARY_SETTLE_MS);
  }

  function snapshotChatGptBoundaryControls(): typeof boundaryChatGptControls {
    return readReasoningRecords().map((saved) => {
      const control = findRememberedControl(saved);
      return {
        control,
        label: control ? controlLabel(control) : "",
        on: control ? controlOnState(control) : null,
      };
    });
  }

  function stopBoundaryAudit(): void {
    boundaryObserver?.disconnect();
    boundaryObserver = null;
    if (boundaryDeadline) window.clearTimeout(boundaryDeadline);
    boundaryDeadline = 0;
    if (boundaryRerunTimer) window.clearTimeout(boundaryRerunTimer);
    boundaryRerunTimer = 0;
    boundaryReruns = 0;
    boundaryTrigger = null;
    boundaryChatGptControls = [];
  }
  function attachStatusNode(node: HTMLElement | null): void {
    reasoningStatusNode = node;
  }

  function attachDiagnosticsNode(node: HTMLElement | null): void {
    reasoningDiagnosticsNode = node;
    renderDiagnostics();
  }

  return {
    handleRestoreInteraction,
    handleReasoningClick,
    handleDehydratedClick,
    renderReasoningStatus,
    renderDiagnostics,
    applyReasoningMemory,
    clearReasoningRestoreTimer,
    scheduleReasoningRestore,
    noteConversationBoundary,
    teardown,
    isRestorePending: () => restoreCoordinator.isPending("reasoning"),
    attachStatusNode,
    attachDiagnosticsNode,
  };
}
