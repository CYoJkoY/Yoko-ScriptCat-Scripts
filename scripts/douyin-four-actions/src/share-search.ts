export interface ShareAccount {
  readonly douyinId: string;
  readonly secUid: string;
  readonly userId: string | null;
  readonly nickname: string;
}

export type ShareLookup =
  | { readonly account: ShareAccount; readonly status: "resolved" }
  | { readonly status: "blocked" | "empty" | "ambiguous" | "unavailable" };

export function findShareSearch(panel: HTMLElement): HTMLInputElement | undefined {
  return [...panel.querySelectorAll<HTMLInputElement>("input")].find((input) =>
    !input.disabled && !input.readOnly && input.type !== "hidden"
      && !input.closest('[hidden],[aria-hidden="true"]')
      && getComputedStyle(input).display !== "none"
      && (input.type === "search" || input.getAttribute("role") === "searchbox"
        || /搜索|search/i.test(`${input.placeholder} ${input.getAttribute("aria-label") ?? ""}`)),
  );
}

function validAccount(value: unknown): value is string {
  return typeof value === "string" && /^[\w.-]{2,30}$/.test(value);
}

/**
 * Resolve a Douyin ID through the same first-party user search the web app
 * uses. The native friend panel only searches nicknames, so a configured
 * Douyin ID must first be mapped to the friend's nickname and sec_uid.
 */
export async function lookupShareAccount(douyinId: string, signal: AbortSignal): Promise<ShareLookup> {
  if (signal.aborted) return { status: "unavailable" };
  const url = new URL("/aweme/v1/web/discover/search/", location.origin);
  url.search = new URLSearchParams({
    device_platform: "webapp",
    aid: "6383",
    channel: "channel_pc_web",
    search_channel: "aweme_user_web",
    keyword: douyinId,
    search_source: "normal_search",
    query_correct_type: "1",
    is_filter_search: "0",
    offset: "0",
    count: "20",
  }).toString();
  const request = new AbortController();
  let interrupt!: () => void;
  const interrupted = new Promise<null>((resolve) => { interrupt = () => resolve(null); });
  const abort = (): void => { request.abort(); interrupt(); };
  const timeout = window.setTimeout(abort, 5000);
  signal.addEventListener("abort", abort, { once: true });
  try {
    const response = await Promise.race([fetch(url, { credentials: "same-origin", signal: request.signal }), interrupted]);
    if (!response?.ok) return { status: "unavailable" };
    const data = await Promise.race([response.json(), interrupted]) as {
      status_code?: number;
      status_msg?: string;
      user_list?: Array<{ user_info?: Record<string, unknown> }>;
    } | null;
    if (!data) return { status: "unavailable" };
    if (data.status_msg === "blocked") return { status: "blocked" };
    if (data.status_code !== undefined && data.status_code !== 0) return { status: "unavailable" };
    const matches = (data.user_list ?? []).flatMap((item) => {
      const user = item.user_info;
      if (!user) return [];
      const account = user["unique_id"] || user["short_id"];
      const secUid = user["sec_uid"];
      const nickname = user["nickname"];
      const userId = user["uid"] ?? user["user_id"];
      const stableUserId = typeof userId === "string" && userId.trim() ? userId.trim()
        : typeof userId === "number" && Number.isSafeInteger(userId) && userId >= 0 ? String(userId) : null;
      if (!validAccount(account) || typeof secUid !== "string" || !secUid
        || typeof nickname !== "string" || !nickname.trim()) return [];
      return account.toLowerCase() === douyinId.toLowerCase()
        ? [{ douyinId: account.toLowerCase(), secUid, userId: stableUserId, nickname: nickname.trim() }]
        : [];
    });
    const identities = new Set(matches.map((match) => match.secUid));
    const userIds = new Set(matches.flatMap((match) => match.userId ? [match.userId] : []));
    if (identities.size > 1 || userIds.size > 1) return { status: "ambiguous" };
    const account = matches.find((match) => match.userId) ?? matches[0];
    if (!account) return { status: "empty" };
    return { account, status: "resolved" };
  } catch {
    return { status: "unavailable" };
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}

export async function resolveShareAccount(douyinId: string, signal: AbortSignal): Promise<ShareAccount | null> {
  const lookup = await lookupShareAccount(douyinId, signal);
  return lookup.status === "resolved" ? lookup.account : null;
}

export class ShareContactSearch {
  private input: HTMLInputElement | null = null;
  private query = "";
  private readyAt = 0;
  private previousNodes: Element[] = [];
  private previousContent = "";

  private content(panel: HTMLElement): string {
    return [panel.textContent, ...[...panel.querySelectorAll("img,a,[data-douyin-id]")].map((element) =>
      `${element.getAttribute("src")}:${element.getAttribute("href")}:${element.getAttribute("data-douyin-id")}`,
    )].join("|");
  }

  prepare(panel: HTMLElement, query: string): "unavailable" | "changed" | "waiting" | "ready" {
    const input = findShareSearch(panel);
    if (!input) return "unavailable";
    if (input !== this.input || query !== this.query || input.value !== query) {
      this.input = input;
      this.query = query;
      this.readyAt = Date.now() + 350;
      this.previousNodes = [...panel.querySelectorAll("img,[role='option'],[data-douyin-id]")];
      this.previousContent = this.content(panel);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      if (!setter) return "unavailable";
      setter.call(input, query);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return "changed";
    }
    return Date.now() < this.readyAt ? "waiting" : "ready";
  }

  hasFreshResults(panel: HTMLElement): boolean {
    const nodes = [...panel.querySelectorAll("img,[role='option'],[data-douyin-id]")];
    return this.previousContent !== this.content(panel)
      || nodes.length !== this.previousNodes.length || nodes.some((node, index) => node !== this.previousNodes[index]);
  }
}
