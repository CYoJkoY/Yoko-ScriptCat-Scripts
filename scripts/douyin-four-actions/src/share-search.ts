export function findShareSearch(panel: HTMLElement): HTMLInputElement | undefined {
  return [...panel.querySelectorAll<HTMLInputElement>("input")].find((input) =>
    !input.disabled && !input.readOnly && input.type !== "hidden"
      && !input.closest('[hidden],[aria-hidden="true"]')
      && getComputedStyle(input).display !== "none"
      && (input.type === "search" || input.getAttribute("role") === "searchbox"
        || /搜索|search/i.test(`${input.placeholder} ${input.getAttribute("aria-label") ?? ""}`)),
  );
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

  prepare(panel: HTMLElement, id: string): "unavailable" | "changed" | "waiting" | "ready" {
    const input = findShareSearch(panel);
    if (!input) return "unavailable";
    if (input !== this.input || id !== this.query || input.value !== id) {
      this.input = input;
      this.query = id;
      this.readyAt = Date.now() + 350;
      this.previousNodes = [...panel.querySelectorAll("img,[role='option'],[data-douyin-id]")];
      this.previousContent = this.content(panel);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      if (!setter) return "unavailable";
      setter.call(input, id);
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
