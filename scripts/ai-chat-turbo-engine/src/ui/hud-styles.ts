export const HUD_STYLES = `
    * { box-sizing: border-box; }
    button, input, select { font: inherit; }

    :host {
      color-scheme: dark;
      /* Dark paper: a warm ink ground, soft warm-white type, a muted teal as
         the primary ink and a clay orange as the second. Rounded, quiet, and
         evenly spaced; surfaces separate by a small lightness step plus a
         warm hairline rather than by glow or hard edges. */
      --hud-font: "Inter", "SF Pro Text", "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif;
      --hud-mono: ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", monospace;
      --hud-radius-lg: 14px;
      --hud-radius-md: 10px;
      --hud-radius-sm: 8px;
      --hud-radius-pill: 999px;
      --hud-gap: 14px;
      --hud-panel-solid: #1c1b19;
      --hud-surface: #232220;
      --hud-text: #d9d4c9;
      --hud-title: #f0ebe1;
      --hud-muted: #979186;
      --hud-subtle: #6d685f;
      --hud-border: rgba(217, 212, 201, 0.15);
      --hud-border-soft: rgba(217, 212, 201, 0.08);
      --hud-field-bg: #171614;
      --hud-card-bg: #242320;
      --hud-hover: rgba(240, 235, 225, 0.06);
      /* Teal carries structure and state; clay is the second voice. */
      --hud-accent: #7fb7ab;
      --hud-accent-strong: #a3d0c5;
      --hud-accent-soft: rgba(127, 183, 171, 0.14);
      --hud-alt: #c98a6b;
      --hud-alt-strong: #d9a68c;
      --hud-alt-soft: rgba(201, 138, 107, 0.12);
      --hud-scrim: rgba(10, 9, 8, 0.62);
      --hud-shadow: 0 1px 0 rgba(240, 235, 225, 0.04) inset, 0 18px 44px rgba(0, 0, 0, 0.46), 0 3px 12px rgba(0, 0, 0, 0.3);
      --hud-track: rgba(217, 212, 201, 0.13);
      --hud-divider: rgba(217, 212, 201, 0.1);
      --hud-grid-line: rgba(217, 212, 201, 0.03);
      --hud-grid-dot: rgba(217, 212, 201, 0.1);
      --hud-normal-tone: #7fb7ab;
      --hud-normal-strong: #a3d0c5;
      --hud-normal-muted: #8b9c97;
      --hud-normal-surface: #1e1d1b;
      --hud-normal-border: rgba(127, 183, 171, 0.4);
      --hud-normal-track: rgba(127, 183, 171, 0.16);
      --hud-normal-glow: rgba(127, 183, 171, 0.18);
      --hud-warning: #d9a35e;
      --hud-warning-strong: #e6bb85;
      --hud-warning-muted: #a8916f;
      --hud-warning-surface: #211d17;
      --hud-warning-border: rgba(217, 163, 94, 0.42);
      --hud-warning-track: rgba(217, 163, 94, 0.16);
      --hud-warning-glow: rgba(217, 163, 94, 0.16);
      --hud-warning-soft: rgba(217, 163, 94, 0.09);
      --hud-critical: #d97b6c;
      --hud-critical-strong: #e89e92;
      --hud-critical-muted: #ad847c;
      --hud-critical-surface: #211a19;
      --hud-critical-border: rgba(217, 123, 108, 0.44);
      --hud-critical-track: rgba(217, 123, 108, 0.16);
      --hud-critical-glow: rgba(217, 123, 108, 0.16);
      --hud-critical-soft: rgba(217, 123, 108, 0.09);
    }

    :host([data-hud-theme="light"]) {
      color-scheme: light;
      /* Warm paper: cream ground, brown-black ink, the same inks deepened
         for contrast without turning harsh. */
      --hud-panel-solid: #f4efe6;
      --hud-surface: #ece6db;
      --hud-text: #3a352d;
      --hud-title: #211d18;
      --hud-muted: #6f695e;
      --hud-subtle: #948d80;
      --hud-border: rgba(33, 29, 24, 0.16);
      --hud-border-soft: rgba(33, 29, 24, 0.08);
      --hud-field-bg: #fbf7f0;
      --hud-card-bg: #efe9de;
      --hud-hover: rgba(33, 29, 24, 0.05);
      --hud-accent: #4f8c7f;
      --hud-accent-strong: #3a6d62;
      --hud-accent-soft: rgba(79, 140, 127, 0.11);
      --hud-alt: #a8623f;
      --hud-alt-strong: #8a4c2e;
      --hud-alt-soft: rgba(168, 98, 63, 0.09);
      --hud-scrim: rgba(33, 29, 24, 0.24);
      --hud-shadow: 0 1px 0 rgba(255, 255, 255, 0.5) inset, 0 16px 40px rgba(33, 29, 24, 0.14), 0 2px 8px rgba(33, 29, 24, 0.08);
      --hud-track: rgba(58, 53, 45, 0.16);
      --hud-divider: rgba(33, 29, 24, 0.1);
      --hud-grid-line: rgba(33, 29, 24, 0.03);
      --hud-grid-dot: rgba(33, 29, 24, 0.1);
      --hud-normal-tone: #4f8c7f;
      --hud-normal-strong: #3a6d62;
      --hud-normal-muted: #6b8079;
      --hud-normal-surface: #f4efe6;
      --hud-normal-border: rgba(79, 140, 127, 0.4);
      --hud-normal-track: rgba(79, 140, 127, 0.16);
      --hud-normal-glow: rgba(79, 140, 127, 0.14);
      --hud-warning: #9a6a2e;
      --hud-warning-strong: #7f5522;
      --hud-warning-muted: #8a7355;
      --hud-warning-surface: #f6edda;
      --hud-warning-border: rgba(154, 106, 46, 0.4);
      --hud-warning-track: rgba(154, 106, 46, 0.16);
      --hud-warning-glow: rgba(154, 106, 46, 0.14);
      --hud-warning-soft: rgba(154, 106, 46, 0.08);
      --hud-critical: #a8503f;
      --hud-critical-strong: #88402f;
      --hud-critical-muted: #8f6459;
      --hud-critical-surface: #f6e4de;
      --hud-critical-border: rgba(168, 80, 63, 0.4);
      --hud-critical-track: rgba(168, 80, 63, 0.16);
      --hud-critical-glow: rgba(168, 80, 63, 0.14);
      --hud-critical-soft: rgba(168, 80, 63, 0.08);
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
      border-radius: 16px;
      background:
        radial-gradient(circle at 30% 20%, var(--turbo-glow), transparent 72%),
        var(--turbo-surface);
      border: 1px solid var(--turbo-border);
      box-shadow: 0 1px 0 rgba(240, 235, 225, 0.05) inset, 0 10px 26px rgba(0, 0, 0, 0.4), 0 2px 6px rgba(0, 0, 0, 0.24);
      color: var(--turbo-tone);
      font: 700 11px/1 var(--hud-mono);
      cursor: grab;
      user-select: none;
      touch-action: none;
      transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease;
    }
    :host([data-hud-theme="light"]) .docked-pill {
      box-shadow: 0 1px 0 rgba(255, 255, 255, 0.6) inset, 0 10px 24px rgba(33, 29, 24, 0.14), 0 2px 6px rgba(33, 29, 24, 0.08);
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
    .pill-load-progress { fill: none; stroke: var(--turbo-tone-strong); stroke-width: 3; stroke-linecap: round; transition: stroke-dashoffset 220ms cubic-bezier(0.16, 1, 0.3, 1), stroke 180ms ease; }
    .turbo-readout { position: relative; display: flex; align-items: center; justify-content: center; font-family: var(--hud-mono); line-height: 1; pointer-events: none; }
    .turbo-count { color: var(--turbo-tone-strong); font-size: 12px; font-weight: 600; letter-spacing: 0.01em; font-variant-numeric: tabular-nums; }
    .docked-pill:active { cursor: grabbing; }
    .docked-pill.dragging { cursor: grabbing; }
    .docked-pill:hover {
      border-color: var(--turbo-tone);
      box-shadow: 0 1px 0 rgba(240, 235, 225, 0.06) inset, 0 14px 32px rgba(0, 0, 0, 0.46), 0 3px 8px rgba(0, 0, 0, 0.28);
      transform: translateY(-1px);
    }

    /*
     * Docked mode folds the 48px pill into a slim tab on the chosen edge.
     * The ring and count stay visible, so the collapsed state still reports
     * load without opening the panel.
     */
    :host([data-hud-dock]) .docked-pill {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 44px;
      height: 86px;
      padding: 8px 0;
      transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
    }
    :host([data-hud-dock="left"]) .docked-pill { border-radius: 0 14px 14px 0; border-left: 0; }
    :host([data-hud-dock="right"]) .docked-pill { border-radius: 14px 0 0 14px; border-right: 0; }
    :host([data-hud-dock]) .turbo-gauge { width: 38px; height: 38px; }
    :host([data-hud-dock]) .pill-load-ring { width: 38px; height: 38px; }
    :host([data-hud-dock]) .turbo-count { font-size: 11px; letter-spacing: -0.2px; }
    .docked-pill[data-readout-size="long"] .turbo-count { font-size: 8px; letter-spacing: -0.5px; }
    :host([data-hud-dock]) .docked-pill:hover { transform: none; }
    .dock-mark {
      display: none;
      color: var(--turbo-muted);
    }
    .dock-mark svg { display: block; }
    :host([data-hud-dock]) .dock-mark { display: grid; place-items: center; }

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
      padding: 24px 24px 22px;
      border: 1px solid var(--hud-border);
      border-radius: var(--hud-radius-lg);
      background:
        radial-gradient(120% 55% at 100% 0%, var(--hud-alt-soft), transparent 62%),
        radial-gradient(90% 45% at 0% 100%, var(--hud-accent-soft), transparent 68%),
        var(--hud-panel-solid);
      box-shadow: var(--hud-shadow);
      color: var(--hud-text);
      transform: scale(0.96);
      transition: transform 140ms cubic-bezier(0.16, 1, 0.3, 1);
      font-family: var(--hud-font);
      font-size: 13px;
      line-height: 1.6;
      letter-spacing: 0.005em;
      -webkit-font-smoothing: antialiased;
      outline: none;
    }
    .hud-panel::-webkit-scrollbar { width: 8px; }
    .hud-panel::-webkit-scrollbar-thumb { border-radius: 4px; background: var(--hud-border); }
    .hud-panel::-webkit-scrollbar-thumb:hover { background: var(--hud-muted); }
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

    .header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; padding-bottom: 16px; border-bottom: 1px solid var(--hud-divider); }
    .header > div:first-child { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
    .brand-title { display: inline-flex; align-items: center; gap: 9px; font: 600 19px/1.1 var(--hud-font); letter-spacing: 0.005em; color: var(--hud-title); }
    .brand-title::before { content: ""; flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%; background: var(--hud-accent); }
    .brand-subtitle { font: 500 10.5px/1.4 var(--hud-mono); color: var(--hud-muted); letter-spacing: 0.06em; font-variant-numeric: tabular-nums; }
    .close-btn { display: inline-grid; place-items: center; width: 28px; height: 28px; padding: 0; background: transparent; border: 1px solid transparent; color: var(--hud-muted); cursor: pointer; border-radius: var(--hud-radius-sm); transition: 140ms ease; }
    .close-btn:hover { color: var(--hud-title); background: var(--hud-hover); border-color: var(--hud-border-soft); }
    .close-btn svg { display: block; }
    .header-actions { display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; }
    .dock-btn { background: transparent; border: 1px solid var(--hud-border); color: var(--hud-muted); cursor: pointer; padding: 6px 11px; border-radius: var(--hud-radius-pill); font: 600 10.5px/1.2 var(--hud-font); letter-spacing: 0.04em; transition: 140ms ease; }
    .dock-btn:hover { color: var(--hud-title); border-color: var(--hud-muted); }
    .dock-btn[aria-pressed="true"] { color: var(--hud-panel-solid); background: var(--hud-accent); border-color: var(--hud-accent); }

    .usage-section {
      position: relative;
      padding: 18px 18px 16px;
      margin-bottom: var(--hud-gap);
      border: 1px solid var(--hud-border);
      border-radius: var(--hud-radius-md);
      background: linear-gradient(180deg, var(--hud-accent-soft), transparent 55%), var(--hud-card-bg);
      overflow: hidden;
    }
    .usage-section::after {
      content: "";
      position: absolute;
      inset: 0 0 auto auto;
      width: 46px;
      height: 2px;
      border-bottom-left-radius: 2px;
      background: var(--hud-alt);
      opacity: 0.7;
    }
    .usage-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .usage-heading .section-title { margin: 0; color: var(--hud-title); }
    .usage-caption { color: var(--hud-muted); font: 500 9.5px/1 var(--hud-mono); letter-spacing: 0.08em; }
    .usage-readout { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin: 12px 0 14px; }
    .usage-percent { font-family: var(--hud-font); font-size: 38px; font-weight: 600; line-height: 1; letter-spacing: -0.01em; color: var(--hud-title); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .usage-percent[data-load-tone="warning"] { color: var(--hud-warning); }
    .usage-percent[data-load-tone="critical"] { color: var(--hud-critical); }
    .usage-detail { color: var(--hud-muted); font: 11px/1.5 var(--hud-mono); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .usage-track {
      position: relative;
      height: 8px;
      border-radius: var(--hud-radius-pill);
      background: var(--hud-track);
      overflow: hidden;
      margin-bottom: 14px;
    }
    .usage-progress { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--hud-accent), var(--hud-alt)); transition: width 220ms cubic-bezier(0.16, 1, 0.3, 1); }
    .usage-section .control-row { margin: 0; padding-top: 12px; border-top: 1px solid var(--hud-divider); flex-wrap: wrap; }
    .status-strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 18px; }
    .status-item {
      min-width: 0;
      padding: 11px 10px 10px;
      border: 1px solid var(--hud-border);
      border-radius: var(--hud-radius-sm);
      background: var(--hud-card-bg);
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .status-label { font: 500 9.5px/1.2 var(--hud-font); color: var(--hud-muted); display: block; letter-spacing: 0.02em; }
    .status-value { display: block; font-family: var(--hud-font); font-size: 20px; font-weight: 600; color: var(--hud-title); font-variant-numeric: tabular-nums; letter-spacing: -0.01em; line-height: 1.1; }
    .status-item[data-load-tone="warning"] { border-color: var(--hud-warning-border); background: var(--hud-warning-soft); }
    .status-item[data-load-tone="warning"] .status-value { color: var(--hud-warning); }
    .status-item[data-load-tone="critical"] { border-color: var(--hud-critical-border); background: var(--hud-critical-soft); }
    .status-item[data-load-tone="critical"] .status-value { color: var(--hud-critical); }

    .load-warning { margin-bottom: var(--hud-gap); padding: 10px 12px; border: 1px solid var(--hud-warning-border); border-left: 3px solid var(--hud-warning); border-radius: var(--hud-radius-sm); background: var(--hud-warning-soft); color: var(--hud-text); font-size: 11px; line-height: 1.55; }
    .load-warning[hidden] { display: none !important; }
    .load-warning[data-tone="critical"] { border-color: var(--hud-critical-border); background: var(--hud-critical-soft); }
    .load-warning-text { margin: 0; }
    .load-warning[data-tone="critical"] .load-warning-text { color: var(--hud-critical); }
    .load-warning-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
    .load-warning-actions button { height: 26px; padding: 0 10px; border: 1px solid var(--hud-warning-border); border-radius: var(--hud-radius-sm); background: transparent; color: var(--hud-warning); font-size: 10.5px; font-weight: 650; cursor: pointer; transition: 140ms ease; }
    .load-warning[data-tone="critical"] .load-warning-actions button { border-color: var(--hud-critical-border); color: var(--hud-critical); }
    .load-warning-actions button:hover { background: var(--hud-hover); }

    .section { padding-top: 16px; margin-top: 16px; border-top: 1px solid var(--hud-border); }
    .section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
    .section-title { display: inline-flex; align-items: center; font: 650 12.5px/1.2 var(--hud-font); color: var(--hud-title); letter-spacing: 0.08em; text-transform: uppercase; }
    .section-title::before { content: ""; display: inline-block; width: 3px; height: 11px; margin-right: 9px; border-radius: var(--hud-radius-pill); background: var(--hud-accent); }
    .section-head .section-title { margin: 0; }
    .section-note { color: var(--hud-muted); font: 500 9.5px/1.4 var(--hud-mono); letter-spacing: 0.06em; text-transform: uppercase; text-align: right; }
    .section-group { padding: 14px 0 6px; }
    .section-group + .section-group { margin-top: 8px; border-top: 1px dashed var(--hud-border-soft); }
    .group-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
    .group-title { font: 600 11px/1.3 var(--hud-font); color: var(--hud-muted); letter-spacing: 0.09em; text-transform: uppercase; }
    .control-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 38px; margin-bottom: 6px; font-size: 12.5px; color: var(--hud-text); }
    .control-label { cursor: pointer; }

    .stepper { display: inline-flex; align-items: center; overflow: hidden; border: 1px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); transition: 140ms ease; }
    .stepper:hover { border-color: var(--hud-normal-border); }
    .stepper button { display: inline-grid; place-items: center; width: 28px; height: 28px; border: 0; background: transparent; color: var(--hud-muted); cursor: pointer; border-radius: 0; transition: 120ms ease; }
    .stepper button svg { display: block; }
    .stepper button:hover { background: var(--hud-hover); color: var(--hud-accent); }
    .stepper span { min-width: 34px; padding: 0 4px; text-align: center; font-size: 11px; font-family: var(--hud-mono); color: var(--hud-text); font-variant-numeric: tabular-nums; }
    .limit-control { display: inline-flex; align-items: center; gap: 6px; }
    .number-control { display: inline-flex; flex: 0 0 auto; align-items: center; overflow: hidden; border: 1px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); transition: border-color 140ms ease, box-shadow 140ms ease; }
    .number-control:hover { border-color: var(--hud-muted); }
    .number-control:focus-within { border-color: var(--hud-accent); box-shadow: 0 0 0 3px var(--hud-accent-soft); }
    .number-control .limit-input { min-width: 0; border: 0; border-radius: 0; background: transparent; text-align: center; appearance: textfield; -moz-appearance: textfield; }
    .number-control .limit-input::-webkit-inner-spin-button,
    .number-control .limit-input::-webkit-outer-spin-button { margin: 0; -webkit-appearance: none; appearance: none; }
    .number-control .limit-input:focus { box-shadow: none; }
    .number-control .limit-input:focus-visible { outline-offset: -3px; }
    .number-step { display: inline-grid; flex: 0 0 28px; place-items: center; width: 28px; height: 28px; align-self: center; margin: 0 2px; border: 0; border-radius: 6px; background: transparent; color: var(--hud-muted); cursor: pointer; transition: background-color 120ms ease, color 120ms ease; }
    .token-limit-control .number-step { height: 32px; }
    .number-step svg { display: block; }
    .number-step:hover { background: var(--hud-hover); color: var(--hud-accent-strong); }
    .number-step:active { background: var(--hud-accent-soft); }
    .hud-panel .number-step:focus-visible { outline-offset: -3px; }
    .limit-input { width: 58px; height: 28px; padding: 0 8px; border: 1px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); color: var(--hud-accent); font: 600 11px/1 var(--hud-mono); text-align: right; font-variant-numeric: tabular-nums; transition: 140ms ease; }
    .token-limit-input { width: 88px; height: 32px; font-size: 13px; }
    .limit-input:hover { border-color: var(--hud-muted); }
    .limit-input:focus { border-color: var(--hud-accent); outline: none; box-shadow: 0 0 0 3px var(--hud-accent-soft); }
    .limit-unit { color: var(--hud-subtle); font-size: 10px; letter-spacing: 0.02em; }
    .theme-select { height: 28px; padding: 0 8px; border: 1px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); color: var(--hud-text); font-size: 11.5px; cursor: pointer; transition: 140ms ease; }
    .theme-select:hover { border-color: var(--hud-muted); }
    .theme-select:focus { border-color: var(--hud-accent); outline: none; }

    .switch { position: relative; display: inline-flex; width: 38px; height: 22px; flex: 0 0 auto; }
    .switch input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; }
    .slider { position: absolute; inset: 0; border-radius: var(--hud-radius-pill); background: var(--hud-track); cursor: pointer; transition: 160ms cubic-bezier(0.16, 1, 0.3, 1); box-shadow: 0 0 0 1px var(--hud-border) inset; }
    .slider::before { content: ""; position: absolute; width: 16px; height: 16px; left: 3px; top: 3px; border-radius: 50%; background: var(--hud-muted); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); transition: 160ms cubic-bezier(0.16, 1, 0.3, 1); }
    .switch input:checked + .slider { background: var(--hud-accent); box-shadow: 0 0 0 1px var(--hud-accent) inset; }
    .switch input:checked + .slider::before { background: var(--hud-panel-solid); transform: translateX(16px); }
    .switch input:focus-visible + .slider { outline: 2px solid var(--hud-normal-tone); outline-offset: 2px; }

    .action-btn { width: 100%; min-height: 38px; padding: 8px 12px; margin-top: 8px; border: 1px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-card-bg); color: var(--hud-text); font: 600 11.5px/1.2 var(--hud-font); letter-spacing: 0.06em; cursor: pointer; transition: 140ms ease; }
    .action-btn:hover { background: var(--hud-hover); border-color: var(--hud-muted); color: var(--hud-title); }
    .action-btn.copied { background: var(--hud-accent-soft); color: var(--hud-accent-strong); border-color: var(--hud-normal-border); }
    .reset-btn { margin-top: 12px; }
    .reset-btn:hover { border-color: var(--hud-critical-border); color: var(--hud-critical); }
    .handoff-status { margin-top: 8px; color: var(--hud-muted); font-size: 10.5px; line-height: 1.5; overflow-wrap: anywhere; }
    .reasoning-status { margin: 2px 0 6px; color: var(--hud-muted); font-size: 10px; line-height: 1.5; overflow-wrap: anywhere; }
    .reasoning-status:empty { display: none; }
    .reasoning-status button { margin-left: 6px; padding: 1px 6px; border: 1px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: transparent; color: var(--hud-accent); font-size: 10px; line-height: 1.6; cursor: pointer; }
    .reasoning-status button:hover { border-color: var(--hud-normal-border); }

    .search-wrap { position: relative; margin-top: 8px; }
    .search-input { width: 100%; height: 38px; padding: 0 12px; border: 1px solid var(--hud-border); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); color: var(--hud-text); font-size: 12.5px; outline: none; transition: 140ms ease; }
    .search-input::placeholder { color: var(--hud-subtle); }
    .search-input:focus { border-color: var(--hud-accent); box-shadow: 0 0 0 3px var(--hud-accent-soft); }
    .results { max-height: 132px; overflow-y: auto; margin-top: 6px; display: grid; gap: 4px; }
    .results:empty { display: none; }
    .result-item, .result-empty, .result-pending { padding: 7px 9px; font-size: 10.5px; border-radius: var(--hud-radius-sm); background: var(--hud-card-bg); color: var(--hud-text); border: 1px solid transparent; text-align: left; }
    .result-item { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; cursor: pointer; }
    .result-item:hover { background: var(--hud-hover); color: var(--hud-accent); border-color: var(--hud-border-soft); }
    .result-empty, .result-pending { text-align: center; color: var(--hud-muted); }
    .result-pending { font-style: italic; }
    .footer-hint { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--hud-divider); font-size: 9.5px; color: var(--hud-subtle); text-align: center; }
    .settings-hint { margin: 2px 0 8px; color: var(--hud-muted); font-size: 11px; line-height: 1.6; }
    kbd { padding: 2px 5px; border: 1px solid var(--hud-border); border-radius: 5px; color: var(--hud-accent); font-family: var(--hud-mono); font-weight: 600; font-size: 9.5px; background: var(--hud-field-bg); }

    .advanced { margin-top: 16px; padding-top: 4px; }
    .advanced > summary { display: flex; align-items: center; gap: 9px; padding: 9px 0; font: 600 11px/1.2 var(--hud-font); color: var(--hud-muted); text-transform: uppercase; letter-spacing: 0.09em; cursor: pointer; list-style: none; transition: color 140ms ease; }
    .advanced > summary:hover { color: var(--hud-title); }
    .advanced > summary::-webkit-details-marker { display: none; }
    .advanced > summary::before {
      content: "";
      display: inline-block;
      flex: 0 0 auto;
      width: 16px;
      height: 16px;
      border: 1px solid var(--hud-border);
      border-radius: 6px;
      background:
        linear-gradient(var(--hud-muted), var(--hud-muted)) center / 7px 1.5px no-repeat,
        linear-gradient(var(--hud-muted), var(--hud-muted)) center / 1.5px 7px no-repeat;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .advanced[open] > summary { color: var(--hud-text); }
    .advanced[open] > summary::before {
      border-color: var(--hud-normal-border);
      background: linear-gradient(var(--hud-accent), var(--hud-accent)) center / 7px 1.5px no-repeat;
    }
    .advanced-body { padding: 2px 0 4px; }
    .diagnostics { margin-top: 12px; padding: 12px 14px; border: 1px solid var(--hud-border-soft); border-radius: var(--hud-radius-sm); background: var(--hud-field-bg); }
    .diagnostics .section-title { font-size: 10.5px; margin-bottom: 4px; }
    .diagnostics-line { color: var(--hud-muted); font: 10px/1.6 var(--hud-mono); overflow-wrap: anywhere; }
    .diagnostics-line + .diagnostics-line { margin-top: 1px; }

    .sr-live { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }

    .hud-panel button:focus-visible,
    .hud-panel input:focus-visible,
    .hud-panel select:focus-visible,
    .hud-panel summary:focus-visible,
    .docked-pill:focus-visible {
      outline: 2px solid var(--hud-normal-tone, #7fb7ab);
      outline-offset: 2px;
    }

    @media (max-width: 440px) {
      .status-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .hud-panel { padding: 18px 16px 16px; }
      .usage-percent { font-size: 34px; }
      .control-row { flex-wrap: wrap; gap: 8px 14px; }
      .control-row > .limit-control { margin-left: auto; }
    }

    @media (prefers-reduced-motion: reduce) {
      .modal-backdrop, .hud-panel, .modal-backdrop[data-dock] .hud-panel, .docked-pill, .pill-load-progress, .slider, .advanced > summary::before, .usage-progress, .action-btn, .switch .slider::before { transition: none !important; }
    }
  `;

