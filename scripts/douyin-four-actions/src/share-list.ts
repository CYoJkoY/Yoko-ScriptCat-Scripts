export class ShareListCursor {
  private viewport: HTMLElement | null = null;
  private stage = -2;
  private started = false;
  private readyAt = 0;

  advance(panel: HTMLElement, stage: number): boolean {
    const viewport = [panel, ...panel.querySelectorAll<HTMLElement>("*")].find((element) => {
      if (element.clientHeight <= 0 || element.scrollHeight <= element.clientHeight) return false;
      if (!element.querySelector("img,[class*='avatar'],[class*='Avatar']")) return false;
      const style = getComputedStyle(element);
      return /^(auto|scroll|overlay)$/.test(style.overflowY || style.overflow);
    });
    if (!viewport) return false;
    if (viewport !== this.viewport || stage !== this.stage) {
      this.viewport = viewport;
      this.stage = stage;
      this.started = false;
      this.readyAt = 0;
    }
    if (Date.now() < this.readyAt) return false;
    const top = !this.started && viewport.scrollTop > 0 ? 0
      : Math.min(viewport.scrollTop + Math.max(1, Math.floor(viewport.clientHeight * 0.8)), viewport.scrollHeight - viewport.clientHeight);
    this.started = true;
    if (top === viewport.scrollTop) return false;
    this.readyAt = Date.now() + 250;
    viewport.scrollTop = top;
    viewport.dispatchEvent(new Event("scroll"));
    return true;
  }
}
