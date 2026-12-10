export const HUD_STYLES = `
    * { box-sizing: border-box; }
    button, input, select { font: inherit; }

    :host {
      color-scheme: dark;
      /* Constructivist poster: ink black ground, bone white type, one red
         structural block. Square corners throughout, heavy rules, and
         off-register hard shadows instead of soft glow. */
      --hud-font: "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Impact, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --hud-mono: ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", monospace;
      --hud-radius-lg: 0px;
      --hud-radius-md: 0px;
      --hud-radius-sm: 0px;
      --hud-gap: 14px;
      --hud-panel-solid: #0d0d0f;
      --hud-surface: #131316;
      --hud-text: #ddd8cc;
      --hud-title: #f5f1e6;
      --hud-muted: #938d80;
      --hud-subtle: #6b665c;
      --hud-border: rgba(221, 216, 204, 0.3);
      --hud-border-soft: rgba(221, 216, 204, 0.12);
      --hud-field-bg: #111114;
      --hud-card-bg: #161619;
      --hud-hover: rgba(245, 241, 230, 0.08);
      /* Red is the structure: blocks, rules, and the state lamp. */
      --hud-accent: #d7261e;
      --hud-accent-strong: #ef3a30;
      --hud-accent-soft: rgba(215, 38, 30, 0.14);
      --hud-scrim: rgba(0, 0, 0, 0.72);
      --hud-shadow: 8px 8px 0 rgba(215, 38, 30, 0.9), 0 24px 60px rgba(0, 0, 0, 0.6);
      --hud-track: rgba(221, 216, 204, 0.2);
      --hud-divider: rgba(221, 216, 204, 0.22);
      /* Diagonal hatch and offset print marks, shared by panel and pill. */
      --hud-grid-line: rgba(221, 216, 204, 0.05);
      --hud-grid-dot: rgba(221, 216, 204, 0.13);
      --hud-normal-tone: #ef3a30;
      --hud-normal-strong: #d7261e;
      --hud-normal-muted: #9e8078;
      --hud-normal-surface: rgba(15, 15, 17, 0.97);
      --hud-normal-border: rgba(215, 38, 30, 0.7);
      --hud-normal-track: rgba(221, 216, 204, 0.22);
      --hud-normal-glow: rgba(215, 38, 30, 0.28);
      --hud-warning: #e8a030;
      --hud-warning-strong: #f0b040;
      --hud-warning-muted: #b6926a;
      --hud-warning-surface: rgba(24, 18, 12, 0.97);
      --hud-warning-border: rgba(232, 160, 48, 0.62);
      --hud-warning-track: rgba(232, 160, 48, 0.22);
      --hud-warning-glow: rgba(232, 160, 48, 0.24);
      --hud-warning-soft: rgba(232, 160, 48, 0.1);
      --hud-critical: #ff6a5e;
      --hud-critical-strong: #ff4a3c;
      --hud-critical-muted: #c49a95;
      --hud-critical-surface: rgba(26, 12, 12, 0.97);
      --hud-critical-border: rgba(255, 74, 60, 0.62);
      --hud-critical-track: rgba(255, 74, 60, 0.22);
      --hud-critical-glow: rgba(255, 74, 60, 0.24);
      --hud-critical-soft: rgba(255, 74, 60, 0.1);
    }

    :host([data-hud-theme="light"]) {
      color-scheme: light;
      /* Newsprint variant of the same poster: aged paper, black ink, the
         same red block kept dark enough to print legibly. */
      --hud-panel-solid: #efe9da;
      --hud-surface: #e6dfcd;
      --hud-text: #24211c;
      --hud-title: #12100d;
      --hud-muted: #5f584c;
      --hud-subtle: #8a8274;
      --hud-border: rgba(18, 16, 13, 0.32);
      --hud-border-soft: rgba(18, 16, 13, 0.14);
      --hud-field-bg: #f7f2e6;
      --hud-card-bg: #e9e2d1;
      --hud-hover: rgba(18, 16, 13, 0.07);
      --hud-accent: #b3221a;
      --hud-accent-strong: #8f1a14;
      --hud-accent-soft: rgba(179, 34, 26, 0.12);
      --hud-scrim: rgba(18, 16, 13, 0.32);
      --hud-shadow: 8px 8px 0 rgba(179, 34, 26, 0.85), 0 20px 50px rgba(18, 16, 13, 0.2);
      --hud-track: rgba(95, 88, 76, 0.26);
      --hud-divider: rgba(18, 16, 13, 0.2);
      --hud-grid-line: rgba(18, 16, 13, 0.045);
      --hud-grid-dot: rgba(18, 16, 13, 0.12);
      --hud-normal-tone: #b3221a;
      --hud-normal-strong: #8f1a14;
      --hud-normal-muted: #7d6058;
      --hud-normal-surface: #efe9da;
      --hud-normal-border: rgba(179, 34, 26, 0.6);
      --hud-normal-track: rgba(179, 34, 26, 0.18);
      --hud-normal-glow: rgba(179, 34, 26, 0.14);
      --hud-warning: #8a5200;
      --hud-warning-strong: #a86500;
      --hud-warning-muted: #7a5a30;
      --hud-warning-surface: #f6ecd7;
      --hud-warning-border: rgba(168, 101, 0, 0.55);
      --hud-warning-track: rgba(168, 101, 0, 0.22);
      --hud-warning-glow: rgba(168, 101, 0, 0.16);
      --hud-warning-soft: rgba(168, 101, 0, 0.1);
      --hud-critical: #a01810;
      --hud-critical-strong: #7d120c;
      --hud-critical-muted: #7f3833;
      --hud-critical-surface: #f4e0db;
      --hud-critical-border: rgba(160, 24, 16, 0.55);
      --hud-critical-track: rgba(160, 24, 16, 0.22);
      --hud-critical-glow: rgba(160, 24, 16, 0.16);
      --hud-critical-soft: rgba(160, 24, 16, 0.1);
    }

    .docked-pill {
      --turbo-tone: var(--hud-normal-tone);
      --turbo-tone-strong: var(--hud-normal-strong);
      --turbo-muted: var(--hud-normal-muted);
      --turbo-surface: var(--hud-normal-surface);
      --turbo-border: var(--hud-normal-border);
      --turbo-track: var(--hud-normal-track);
      --turbo-glow: var(--hud-normal-glow);
      pointer-events: auto;
      position: fixed;
      display: grid;
      width: 48px;
      height: 48px;
      padding: 0;
      place-items: center;
      border-radius: 0;
      background:
        repeating-linear-gradient(45deg, var(--hud-grid-line) 0 2px, transparent 2px 7px),
        var(--turbo-surface);
      border: 2px solid var(--turbo-tone);
      box-shadow: 4px 4px 0 var(--turbo-tone);
      color: var(--turbo-tone);
      font: 700 11px/1 var(--hud-mono);
      cursor: grab;
      user-select: none;
      touch-action: none;
      transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease;
    }
    /* A solid red block in the corner: the poster's structural mark. */
    .docked-pill::before {
      content: "";
      position: absolute;
      top: -2px;
      right: -2px;
      width: 11px;
      height: 11px;
      pointer-events: none;
      background: var(--turbo-tone);
    }
    :host([data-hud-theme="light"]) .docked-pill {
      box-shadow: 0 8px 22px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(15, 23, 42, 0.03) inset;
    }
    .docked-pill[data-load-tone="warning"] {
      --turbo-tone: var(--hud-warning);
      --turbo-tone-strong: var(--hud-warning-strong);
      --turbo-muted: var(--hud-warning-muted);
      --turbo-surface: var(--hud-warning-surface);
      --turbo-border: var(--hud-warning-border);
      --turbo-track: var(--hud-warning-track);
      --turbo-glow: var(--hud-warning-glow);
    }
    .docked-pill[data-load-tone="critical"] {
      --turbo-tone: var(--hud-critical);
      --turbo-tone-strong: var(--hud-critical-strong);
      --turbo-muted: var(--hud-critical-muted);
      --turbo-surface: var(--hud-critical-surface);
      --turbo-border: var(--hud-critical-border);
      --turbo-track: var(--hud-critical-track);
      --turbo-glow: var(--hud-critical-glow);
    }
    .turbo-gauge { position: relative; display: grid; width: 40px; height: 40px; place-items: center; }
    .pill-load-ring { position: absolute; inset: 0; display: block; width: 40px; height: 40px; overflow: visible; }
    .pill-load-track { fill: none; stroke: var(--turbo-track); stroke-width: 2; }
    .pill-load-progress { fill: none; stroke: var(--turbo-tone-strong); stroke-width: 3; stroke-linecap: butt; transition: stroke-dashoffset 220ms cubic-bezier(0.16, 1, 0.3, 1), stroke 180ms ease; }
    .turbo-readout { position: relative; display: flex; align-items: center; justify-content: center; font-family: var(--hud-mono); line-height: 1; pointer-events: none; }
    .turbo-count { color: var(--turbo-tone); font-size: 12px; font-weight: 700; letter-spacing: 0.01em; font-variant-numeric: tabular-nums; }
    .docked-pill:active { cursor: grabbing; }
    .docked-pill.dragging { cursor: grabbing; }
    .docked-pill:hover {
      border-color: var(--turbo-tone);
      box-shadow: 6px 6px 0 var(--turbo-tone);
      transform: translate(-2px, -2px);
    }

    /*
     * Docked mode folds the 48px pill into a slim tab on the chosen edge.
     * The ring and count stay visible, so the collapsed state still reports
     * load without opening the panel.
     */
    :host([data-hud-dock]) .docked-pill {
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 9px;
      width: 44px;
      height: 86px;
      padding-top: 9px;
      border-radius: 0;
      transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
    }
    :host([data-hud-dock="left"]) .docked-pill { border-top-left-radius: 0; border-bottom-left-radius: 0; }
    :host([data-hud-dock="right"]) .docked-pill { border-top-right-radius: 0; border-bottom-right-radius: 0; }
    :host([data-hud-dock]) .docked-pill::before { top: -2px; right: -2px; width: 44px; height: 6px; }
    :host([data-hud-dock]) .turbo-gauge { width: 38px; height: 38px; }
    :host([data-hud-dock]) .pill-load-ring { width: 38px; height: 38px; }
    :host([data-hud-dock]) .turbo-count { font-size: 11px; letter-spacing: -0.2px; }
    .docked-pill[data-readout-size="long"] .turbo-count { font-size: 8px; letter-spacing: -0.5px; }
    :host([data-hud-dock]) .docked-pill:hover { transform: none; }
    .dock-mark {
      display: none;
      font: 700 8px/1 var(--hud-mono);
      letter-spacing: 0.16em;
      color: var(--turbo-muted);
    }
    :host([data-hud-dock]) .dock-mark { display: block; }

    .modal-backdrop {
      position: absolute;
      inset: 0;
      background: var(--hud-scrim);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 12px;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 180ms ease, visibility 180ms ease;
    }
    .modal-backdrop.open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }

    .hud-panel {
      pointer-events: auto;
      width: min(460px, calc(100vw - 24px));
      max-height: calc(100vh - 24px);
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: var(--hud-track) transparent;
      padding: 22px 22px 20px;
      border: 2px solid var(--hud-border);
      border-top: 8px solid var(--hud-accent);
      border-radius: var(--hud-radius-lg);
      background:
        repeating-linear-gradient(-45deg, var(--hud-grid-line) 0 1px, transparent 1px 9px),
        var(--hud-panel-solid);
      box-shadow: var(--hud-shadow);
      color: var(--hud-text);
      transform: scale(0.96);
      transition: transform 140ms cubic-bezier(0.16, 1, 0.3, 1);
      font-family: var(--hud-font);
      font-size: 13px;
      line-height: 1.55;
      letter-spacing: 0.005em;
      -webkit-font-smoothing: antialiased;
      outline: none;
    }
    .hud-panel::-webkit-scrollbar { width: 8px; }
    .hud-panel::-webkit-scrollbar-thumb { border-radius: 0; background: var(--hud-accent); }
    .hud-panel::-webkit-scrollbar-track { background: transparent; }
    @supports (height: 100dvh) {
      .hud-panel { max-height: min(720px, calc(100dvh - 24px)); }
    }
    .modal-backdrop.open .hud-panel { transform: scale(1); }
    /*
     * A docked panel slides out of the same edge as the collapsed tab. It
     * spans the viewport height, so long settings lists scroll inside the
     * sheet while the page keeps its own scroll position.
     */
    .modal-backdrop[data-dock] {
      padding: 0;
      align-items: stretch;
    }
    .modal-backdrop[data-dock="left"] { justify-content: flex-start; }
    .modal-backdrop[data-dock="right"] { justify-content: flex-end; }
    .modal-backdrop[data-dock] .hud-panel {
      width: min(420px, 100vw);
      height: 100%;
      max-height: none;
      padding: 20px 18px calc(20px + env(safe-area-inset-bottom));
      border-width: 0 1px 0 0;
      border-radius: 0;
      transform: translateX(-102%);
      transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .modal-backdrop[data-dock="right"] .hud-panel {
      border-width: 0 0 0 1px;
      transform: translateX(102%);
    }
    .modal-backdrop[data-dock].open .hud-panel { transform: none; }
    /* The panel stays opaque: an 18px backdrop blur repaints the whole page
       behind it on every frame of the open and close animation. */

    .header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 3px solid var(--hud-title); }
    .brand-title { font: 800 26px/0.92 var(--hud-font); letter-spacing: -0.01em; text-transform: uppercase; color: var(--hud-title); }
    .brand-title::before { content: ""; display: inline-block; width: 14px; height: 14px; margin-right: 9px; vertical-align: -1px; border-radius: 0; background: var(--hud-accent); }
    .brand-subtitle { font: 700 10px/1.4 var(--hud-mono); color: var(--hud-muted); margin-top: 6px; letter-spacing: 0.18em; text-transform: uppercase; font-variant-numeric: tabular-nums; }
    .close-btn { background: transparent; border: 2px solid var(--hud-border); color: var(--hud-muted); cursor: pointer; padding: 5px 8px; border-radius: 0; font-family: var(--hud-mono); font-weight: 700; transition: 140ms ease; }
    .close-btn:hover { color: var(--hud-title); background: var(--hud-hover); }
    .header-actions { display: inline-flex; align-items: center; gap: 4px; }
    .dock-btn { background: transparent; border: 2px solid var(--hud-border); color: var(--hud-muted); cursor: pointer; padding: 5px 9px; border-radius: 0; font: 700 10px/1.2 var(--hud-mono); letter-spacing: 0.08em; text-transform: uppercase; transition: 140ms ease; }
    .dock-btn:hover { color: var(--hud-title); background: var(--hud-hover); }
    .dock-btn[aria-pressed="true"] { color: #f5f1e6; background: var(--hud-accent); border-color: var(--hud-accent); }

    .usage-section {
      position: relative;
      padding: 18px 18px 16px;
      margin-bottom: var(--hud-gap);
      border: 2px solid var(--hud-normal-border);
      border-left: 8px solid var(--hud-accent);
      border-radius: var(--hud-radius-md);
      background: var(--hud-card-bg);
      overflow: hidden;
    }
    .usage-section::after {
      content: "";
      position: absolute;
      inset: 0 0 auto auto;
      width: 46px;
      height: 5px;
      background: var(--hud-accent);
    }
    .usage-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .usage-heading .section-title { margin: 0; color: var(--hud-title); }
    .usage-caption { color: var(--hud-muted); font: 700 9.5px/1 var(--hud-mono); letter-spacing: 0.14em; text-transform: uppercase; }
    .usage-readout { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 14px; margin: 10px 0 12px; }
    .usage-percent { font-family: var(--hud-font); font-size: 38px; font-weight: 800; line-height: 0.95; letter-spacing: -0.01em; color: var(--hud-title); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .usage-percent[data-load-tone="warning"] { color: var(--hud-warning); }
    .usage-percent[data-load-tone="critical"] { color: var(--hud-critical); }
    .usage-detail { color: var(--hud-muted); font: 11.5px/1.5 var(--hud-mono); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .usage-track {
      position: relative;
      height: 10px;
      border-radius: 0;
      background: var(--hud-track);
      overflow: hidden;
      margin-bottom: 14px;
      box-shadow: none;
    }
    .usage-progress { display: block; height: 100%; border-radius: inherit; background: var(--hud-accent); transition: width 220ms cubic-bezier(0.16, 1, 0.3, 1); }
    .usage-track::after {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: repeating-linear-gradient(90deg, var(--hud-panel-solid) 0 2px, transparent 2px 14px);
    }
    .usage-section .control-row { margin: 0; padding-top: 12px; border-top: 1px solid var(--hud-divider); flex-wrap: wrap; }
    .status-strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 18px; }
    .status-item {
      min-width: 0;
      padding: 10px 8px 9px;
      border: 2px solid var(--hud-border);
      border-radius: var(--hud-radius-sm);
      background: var(--hud-card-bg);
      text-align: left;
      box-shadow: 3px 3px 0 var(--hud-accent);
    }
    .status-label { font: 700 9px/1 var(--hud-mono); color: var(--hud-muted); display: block; letter-spacing: 0.12em; text-transform: uppercase; }
    .status-value { display: block; font-family: var(--hud-font); font-size: 22px; font-weight: 800; color: var(--hud-title); margin-top: 6px; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
    .status-item[data-load-tone="warning"] { border-color: var(--hud-warning-border); background: var(--hud-warning-soft); }
    .status-item[data-load-tone="warning"] .status-value { color: var(--hud-warning); }
    .status-item[data-load-tone="critical"] { border-color: var(--hud-critical-border); background: var(--hud-critical-soft); }
    .status-item[data-load-tone="critical"] .status-value { color: var(--hud-critical); }

    .load-warning { margin-bottom: var(--hud-gap); padding: 10px 12px; border: 1px solid var(--hud-warning-border); border-radius: var(--hud-radius-sm); background: var(--hud-warning-soft); color: var(--hud-text); font-size: 11px; line-height: 1.55; }
    .load-warning[hidden] { display: none !important; }
    .load-warning[data-tone="critical"] { border-color: var(--hud-critical-border); background: var(--hud-critical-soft); }
    .load-warning-text { margin: 0; }
    .load-warning[data-tone="critical"] .load-warning-text { color: var(--hud-critical); }
    .load-warning-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
    .load-warning-actions button { height: 26px; padding: 0 10px; border: 1px solid var(--hud-warning-border); border-radius: 999px; background: transparent; color: var(--hud-warning); font-size: 10.5px; font-weight: 650; cursor: pointer; transition: 140ms ease; }
    .load-warning[data-tone="critical"] .load-warning-actions button { border-color: var(--hud-critical-border); color: var(--hud-critical); }
    .load-warning-actions button:hover { background: var(--hud-hover); }

    .section { padding-top: 16px; margin-top: 16px; border-top: 3px solid var(--hud-title); }
    .section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
    .section-title { font: 800 13px/1.2 var(--hud-font); color: var(--hud-title); letter-spacing: 0.04em; text-transform: uppercase; }
    .section-title::before { content: ""; display: inline-block; width: 9px; height: 9px; margin-right: 8px; vertical-align: 0; background: var(--hud-accent); }
    .section-head .section-title { margin: 0; }
    .section-note { color: var(--hud-muted); font: 700 9.5px/1.4 var(--hud-mono); letter-spacing: 0.06em; text-transform: uppercase; text-align: right; }
    .section-group { padding: 12px 0 4px; }
    .section-group + .section-group { margin-top: 8px; border-top: 2px solid var(--hud-border-soft); }
    .group-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
    .group-title { font: 800 11.5px/1.3 var(--hud-font); color: var(--hud-text); letter-spacing: 0.05em; text-transform: uppercase; }
    .control-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 36px; margin-bottom: 4px; font-size: 12.5px; color: var(--hud-text); }
    .control-label { cursor: pointer; }

    .stepper { display: inline-flex; align-items: center; border: 2px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); transition: 140ms ease; }
    .stepper:hover { border-color: var(--hud-normal-border); }
    .stepper button { width: 28px; height: 26px; border: 0; background: transparent; color: var(--hud-muted); cursor: pointer; border-radius: 0; font-family: var(--hud-mono); font-weight: 700; }
    .stepper button:hover { background: var(--hud-hover); color: var(--hud-accent); }
    .stepper span { min-width: 30px; text-align: center; font-size: 11px; font-family: var(--hud-mono); color: var(--hud-text); font-variant-numeric: tabular-nums; }
    .limit-control { display: inline-flex; align-items: center; gap: 5px; }
    .limit-input { width: 58px; height: 26px; padding: 0 6px; border: 2px solid var(--hud-border); border-radius: 0; background: var(--hud-field-bg); color: var(--hud-text); font: 700 11px/1 var(--hud-mono); text-align: right; font-variant-numeric: tabular-nums; transition: 140ms ease; }
    .token-limit-input { width: 108px; height: 32px; font-size: 13px; }
    .limit-input:hover { border-color: var(--hud-accent); }
    .limit-input:focus { border-color: var(--hud-accent); outline: none; box-shadow: 3px 3px 0 var(--hud-accent-soft); }
    .limit-unit { color: var(--hud-subtle); font-size: 10px; letter-spacing: 0.02em; }
    .theme-select { height: 28px; padding: 0 8px; border: 2px solid var(--hud-border); border-radius: 0; background: var(--hud-field-bg); color: var(--hud-text); font-size: 11.5px; cursor: pointer; transition: 140ms ease; }
    .theme-select:hover { border-color: var(--hud-accent); }

    .switch { position: relative; display: inline-flex; width: 36px; height: 21px; flex: 0 0 auto; }
    .switch input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; }
    .slider { position: absolute; inset: 0; border-radius: 0; background: var(--hud-track); cursor: pointer; transition: 160ms cubic-bezier(0.16, 1, 0.3, 1); box-shadow: 0 0 0 2px var(--hud-border) inset; }
    .slider::before { content: ""; position: absolute; width: 15px; height: 15px; left: 3px; top: 3px; border-radius: 0; background: #f5f1e6; box-shadow: none; transition: 160ms cubic-bezier(0.16, 1, 0.3, 1); }
    .switch input:checked + .slider { background: var(--hud-accent); box-shadow: 0 0 0 2px var(--hud-accent) inset; }
    .switch input:checked + .slider::before { transform: translateX(15px); }
    .switch input:focus-visible + .slider { outline: 2px solid var(--hud-normal-tone); outline-offset: 2px; }

    .action-btn { width: 100%; min-height: 38px; padding: 8px 12px; margin-top: 8px; border: 2px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-card-bg); color: var(--hud-text); font: 700 12px/1.2 var(--hud-font); letter-spacing: 0.04em; text-transform: uppercase; cursor: pointer; transition: 140ms ease; }
    .action-btn:hover { background: var(--hud-hover); border-color: var(--hud-normal-border); color: var(--hud-accent); transform: translateY(-1px); }
    .action-btn.copied { background: var(--hud-warning-soft); color: var(--hud-accent); border-color: var(--hud-normal-border); }
    .reset-btn { margin-top: 12px; }
    .reset-btn:hover { border-color: var(--hud-critical-border); color: var(--hud-critical); }
    .handoff-status { margin-top: 8px; color: var(--hud-muted); font-size: 10.5px; line-height: 1.5; overflow-wrap: anywhere; }
    .reasoning-status { margin: 2px 0 6px; color: var(--hud-muted); font-size: 10px; line-height: 1.5; overflow-wrap: anywhere; }
    .reasoning-status:empty { display: none; }
    .reasoning-status button { margin-left: 6px; padding: 0 4px; border: 1px solid var(--hud-border); border-radius: 4px; background: transparent; color: var(--hud-accent); font-size: 10px; line-height: 1.6; cursor: pointer; }
    .reasoning-status button:hover { border-color: var(--hud-normal-border); }

    .search-wrap { position: relative; margin-top: 8px; }
    .search-input { width: 100%; height: 38px; padding: 0 12px; border: 2px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); color: var(--hud-text); font-size: 12.5px; outline: none; transition: 140ms ease; }
    .search-input::placeholder { color: var(--hud-subtle); }
    .search-input:focus { border-color: var(--hud-accent); box-shadow: 3px 3px 0 var(--hud-accent-soft); }
    .results { max-height: 132px; overflow-y: auto; margin-top: 6px; display: grid; gap: 4px; }
    .results:empty { display: none; }
    .result-item, .result-empty, .result-pending { padding: 7px 9px; font-size: 10.5px; border-radius: 0; background: var(--hud-card-bg); color: var(--hud-text); border: 2px solid transparent; text-align: left; }
    .result-item { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; cursor: pointer; }
    .result-item:hover { background: var(--hud-hover); color: var(--hud-accent); border-color: var(--hud-border-soft); }
    .result-empty, .result-pending { text-align: center; color: var(--hud-muted); }
    .result-pending { font-style: italic; }
    .footer-hint { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--hud-divider); font-size: 9.5px; color: var(--hud-subtle); text-align: center; }
    .settings-hint { margin: 2px 0 8px; color: var(--hud-muted); font-size: 11px; line-height: 1.6; }
    kbd { padding: 2px 5px; border: 2px solid var(--hud-border); border-radius: 0; color: var(--hud-title); font-family: var(--hud-mono); font-weight: 700; font-size: 9.5px; background: var(--hud-field-bg); }

    .advanced { margin-top: 16px; padding-top: 4px; }
    .advanced > summary { display: flex; align-items: center; gap: 7px; padding: 9px 0; font: 800 11px/1.2 var(--hud-font); color: var(--hud-muted); text-transform: uppercase; letter-spacing: 0.1em; cursor: pointer; list-style: none; transition: color 140ms ease; }
    .advanced > summary:hover { color: var(--hud-title); }
    .advanced > summary::-webkit-details-marker { display: none; }
    .advanced > summary::before { content: "+"; display: inline-grid; place-items: center; width: 16px; height: 16px; border: 2px solid var(--hud-border); border-radius: 0; font: 700 12px/1 var(--hud-mono); color: var(--hud-muted); transition: transform 140ms ease, color 140ms ease, border-color 140ms ease; }
    .advanced[open] > summary { color: var(--hud-text); }
    .advanced[open] > summary::before { content: "−"; color: var(--hud-accent); border-color: var(--hud-normal-border); }
    .advanced-body { padding: 2px 0 4px; }
    .diagnostics { margin-top: 12px; padding: 12px; border: 2px solid var(--hud-border-soft); border-left: 6px solid var(--hud-accent); border-radius: 0; background: var(--hud-field-bg); }
    .diagnostics .section-title { font-size: 10.5px; margin-bottom: 4px; }
    .diagnostics-line { color: var(--hud-muted); font: 10px/1.6 var(--hud-mono); overflow-wrap: anywhere; }
    .diagnostics-line + .diagnostics-line { margin-top: 1px; }

    .sr-live { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }

    .hud-panel button:focus-visible,
    .hud-panel input:focus-visible,
    .hud-panel select:focus-visible,
    .hud-panel summary:focus-visible,
    .docked-pill:focus-visible {
      outline: 2px solid var(--hud-normal-tone, #ef3a30);
      outline-offset: 2px;
    }

    @media (max-width: 440px) {
      .status-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .hud-panel { padding: 18px 16px 16px; }
      .usage-percent { font-size: 34px; }
    }

    @media (prefers-reduced-motion: reduce) {
      .modal-backdrop, .hud-panel, .modal-backdrop[data-dock] .hud-panel, .docked-pill, .pill-load-progress, .slider, .advanced > summary::before, .usage-progress, .action-btn, .switch .slider::before { transition: none !important; }
    }
  `;

