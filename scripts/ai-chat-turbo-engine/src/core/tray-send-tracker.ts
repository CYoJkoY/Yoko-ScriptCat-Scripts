/**
 * Retire a virtual-file tray once the message it belonged to reaches the
 * transcript.
 *
 * Every host shares one send signal: the user turn lands in the transcript
 * while the composer is cleared, and no tray-visible event accompanies it.
 * Turns appended after the previously last one are the send. Counting alone
 * would also fire when a host lazily prepends older history as the user
 * scrolls up, which must never drop a parked file, so the anchor element is
 * what disambiguates an append from a prepend.
 */

export interface TraySendTrackerDeps {
  /** Whether a turn element belongs to the user. */
  isUserTurn: (turn: Element) => boolean;
  /** Whether the tray is currently mounted for the active composer. */
  isTrayVisible: () => boolean;
  /** Called once when a new user turn proves the message was sent. */
  onMessageSent: () => void;
}

export interface TraySendTracker {
  /** Record the transcript state of one structural pass. */
  observe(turns: readonly Element[]): void;
  /** Forget the baseline because the conversation changed. */
  reset(): void;
  /** Number of sends confirmed since creation or the last reset. */
  sentCount(): number;
  /** Wait until a send newer than `token` is confirmed. */
  waitForSendAfter(
    token: number,
    timeoutMs: number,
    done: (sent: boolean) => void,
  ): () => void;
}

export function createTraySendTracker(
  deps: TraySendTrackerDeps,
): TraySendTracker {
  // `-1` means "no reading yet"; the first pass only records a baseline so a
  // fresh conversation load never looks like a send.
  let lastUserTurnCount = -1;
  let lastTurnAnchor: Element | null = null;
  let confirmedSends = 0;

  function observe(turns: readonly Element[]): void {
    let userTurns = 0;
    for (const turn of turns) {
      if (deps.isUserTurn(turn)) userTurns++;
    }

    const previousUserTurns = lastUserTurnCount;
    const anchorIndex = lastTurnAnchor ? turns.indexOf(lastTurnAnchor) : -1;
    const appendedTurns = anchorIndex >= 0 ? turns.slice(anchorIndex + 1) : [];

    lastUserTurnCount = userTurns;
    lastTurnAnchor = turns.length > 0 ? turns[turns.length - 1] : null;

    if (previousUserTurns < 0) return;

    // A host that re-creates the transcript leaves no anchor to compare
    // against, so an extra user turn is the only trace of the send left.
    const appendedUserTurn = appendedTurns.some((turn) =>
      deps.isUserTurn(turn),
    );
    const replacedWithMoreUserTurns =
      anchorIndex < 0 && userTurns > previousUserTurns;
    if (!appendedUserTurn && !replacedWithMoreUserTurns) return;

    // Count before the visibility gate so a multi-part sender can wait for
    // each confirmed turn even after the tray disappears mid-sequence.
    confirmedSends++;
    if (!deps.isTrayVisible()) return;
    deps.onMessageSent();
  }

  function reset(): void {
    lastUserTurnCount = -1;
    lastTurnAnchor = null;
    confirmedSends = 0;
  }

  function sentCount(): number {
    return confirmedSends;
  }

  function waitForSendAfter(
    token: number,
    timeoutMs: number,
    done: (sent: boolean) => void,
  ): () => void {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (confirmedSends > token) {
        clearInterval(timer);
        done(true);
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        clearInterval(timer);
        done(false);
      }
    }, 150);
    return () => clearInterval(timer);
  }

  return { observe, reset, sentCount, waitForSendAfter };
}
