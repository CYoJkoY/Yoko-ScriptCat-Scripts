// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { NAV_CSS } from "../scripts/heybox-up/src/ui/navigation";

const HOVER_MEDIA = "(hover: hover) and (pointer: fine)";
const DARK_GATE = ':root.heybox-up-theme[data-heybox-up-dark="true"]';
// Mall sku cards live in the mall tab container and in the combined tab list.
const MALL_LIST = ":is(.search-result__list, .search-result__list--mall)";

interface RuleRecord {
  selector: string;
  style: CSSStyleDeclaration;
  media: string;
}

let themeRules: RuleRecord[] = [];
let readerCss = "";

function collectRules(css: string): RuleRecord[] {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  const sheet = style.sheet;
  if (sheet === null) throw new Error("Expected a style sheet for the supplied CSS");
  const collected: RuleRecord[] = [];
  const visit = (rules: CSSRuleList, media: string): void => {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule) {
        visit(rule.cssRules, rule.conditionText);
        continue;
      }
      if (!(rule instanceof CSSStyleRule)) continue;
      collected.push({ selector: rule.selectorText, style: rule.style, media });
    }
  };
  visit(sheet.cssRules, "");
  style.remove();
  return collected;
}

function navHoverRules(rules: RuleRecord[]): RuleRecord[] {
  return rules.filter((rule) => rule.selector.includes(":hover") && rule.selector.includes(".hbu-nav-icon"));
}

function rulesInMedia(rules: RuleRecord[], media: string, selector: string): RuleRecord | undefined {
  return rules.find((rule) => rule.media === media && rule.selector === selector);
}

beforeAll(async () => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: (): void => undefined,
      removeListener: (): void => undefined,
      addEventListener: (): void => undefined,
      removeEventListener: (): void => undefined,
      dispatchEvent: (): boolean => true,
    }),
  });
  const reader = await import("../scripts/heybox-up/src/ui/reader");
  readerCss = reader.READER_CSS;
  const theme = await import("../scripts/heybox-up/src/ui/theme");
  const style = document.createElement("style");
  style.textContent = theme.THEME_CSS;
  document.head.append(style);
  themeRules = collectRules(theme.THEME_CSS);
});

describe("navigation motion contract", () => {
  it("limits hover motion to devices that report a fine pointer", () => {
    const hovered = navHoverRules(collectRules(NAV_CSS));
    expect(hovered).toHaveLength(3);
    for (const rule of hovered) expect(rule.media).toBe(HOVER_MEDIA);
    expect(hovered.slice(0, 2).map((rule) => rule.selector)).toEqual([
      ".hbu-nav-link:hover .hbu-nav-icon.hbu-ico-anim",
      '.hbu-nav-link[data-nav="article"]:hover .hbu-nav-icon.hbu-ico-anim',
    ]);
    expect(hovered.slice(0, 2).map((rule) => rule.style.transform)).toEqual([
      "translateY(-2px) scale(1.14)",
      "rotate(-7deg) translateY(-2px) scale(1.1)",
    ]);
    const spedUp = rulesInMedia(collectRules(NAV_CSS), HOVER_MEDIA, ".hbu-nav-link:hover .hbu-nav-icon.hbu-ico-anim path.hbu-ico-flow");
    expect(spedUp?.style.getPropertyValue("animation-duration")).toBe("1.3s");
  });

  it("runs the dynamic flow animation without any hover, focus, or press state", () => {
    const rules = collectRules(NAV_CSS);
    const flow = rules.find((rule) => rule.selector === ".hbu-ico-anim path.hbu-ico-flow");
    expect(flow).toBeDefined();
    expect(flow?.media).toBe("");
    expect(flow?.style.getPropertyValue("animation")).toBe("hbu-nav-ico-flow 3.2s ease-in-out infinite");
    expect(flow?.style.getPropertyValue("stroke-dasharray")).toBe(".3 .7");
    const breathe = rules.find((rule) => rule.selector === ".hbu-nav-icon.hbu-ico-anim svg");
    expect(breathe?.media).toBe("");
    expect(breathe?.style.getPropertyValue("animation")).toBe("hbu-nav-ico-breathe 3.8s ease-in-out infinite");
    // Only the unconditional rule may start the flow animation; every other
    // mention changes just the duration instead of re-declaring the shorthand.
    const start = rules.filter((rule) => rule.style.getPropertyValue("animation").includes("hbu-nav-ico-flow"));
    expect(start).toHaveLength(1);
    expect(start[0]?.selector).toBe(".hbu-ico-anim path.hbu-ico-flow");
    expect(NAV_CSS).toContain("@keyframes hbu-nav-ico-flow");
  });

  it("keeps focus and press feedback outside the hover gate", () => {
    const rules = collectRules(NAV_CSS);
    const focus = rules.filter((rule) => rule.selector.includes(":focus-visible") && rule.selector.includes(".hbu-nav-icon"));
    expect(focus).toHaveLength(3);
    expect(focus.slice(0, 2).map((rule) => rule.selector)).toEqual([
      ".hbu-nav-link:focus-visible .hbu-nav-icon.hbu-ico-anim",
      '.hbu-nav-link[data-nav="article"]:focus-visible .hbu-nav-icon.hbu-ico-anim',
    ]);
    const focusDraw = focus.find((rule) => rule.selector.includes("path.hbu-ico-flow"));
    expect(focusDraw?.selector).toBe(".hbu-nav-link:focus-visible .hbu-nav-icon.hbu-ico-anim path.hbu-ico-flow");
    expect(focusDraw?.style.getPropertyValue("animation-duration")).toBe("1.3s");
    for (const rule of focus) expect(rule.media).toBe("");
    const press = rules.filter((rule) => rule.selector.includes(":active") && rule.selector.includes(".hbu-nav-icon"));
    expect(press).toHaveLength(3);
    const pressDraw = press.find((rule) => rule.selector.includes("path.hbu-ico-flow"));
    expect(pressDraw?.selector).toBe(".hbu-nav-link:active .hbu-nav-icon.hbu-ico-anim path.hbu-ico-flow");
    expect(pressDraw?.style.getPropertyValue("animation-duration")).toBe("0.9s");
    for (const rule of press) {
      expect(rule.media).toBe("");
      if (rule.selector.includes("path")) {
        expect(rule.style.getPropertyValue("animation-duration")).toBe("0.9s");
      } else {
        expect(rule.style.transform).toContain("scale(.9)");
      }
    }
    const underline = rules.find((rule) => rule.selector.includes(".hbu-nav-link.is-active::after"));
    expect(underline?.style.transform).toBe("scaleX(1)");
  });

  it("zeroes transform, transition, and animation for static and reduced motion", () => {
    const rules = collectRules(NAV_CSS);
    const staticRule = rules.find((rule) => rule.selector === ":root.heybox-up-nav-static .hbu-nav-icon");
    expect(staticRule).toBeDefined();
    expect(staticRule?.style.getPropertyValue("transform")).toBe("none");
    expect(staticRule?.style.getPropertyValue("transition")).toBe("none");
    expect(staticRule?.style.getPropertyValue("animation")).toBe("none");
    const staticStroke = rules.find((rule) => rule.selector === ":root.heybox-up-nav-static .hbu-nav-icon path");
    expect(staticStroke?.style.getPropertyValue("stroke-dasharray")).toBe("none");
    expect(staticStroke?.style.getPropertyValue("stroke-dashoffset")).toBe("0");
    const staticFlow = rules.find((rule) => rule.selector === ":root.heybox-up-nav-static .hbu-nav-icon path.hbu-ico-flow");
    expect(staticFlow?.style.getPropertyValue("display")).toBe("none");
    const reduced = rules.find((rule) => rule.media === "(prefers-reduced-motion: reduce)"
      && rule.selector.startsWith(":root:not(.heybox-up-nav-anim) .hbu-nav-icon,"));
    expect(reduced).toBeDefined();
    expect(reduced?.style.getPropertyValue("transform")).toBe("none");
    expect(reduced?.style.getPropertyValue("transition")).toBe("none");
    expect(reduced?.style.getPropertyValue("animation")).toBe("none");
    const reducedStroke = rules.find((rule) => rule.media === "(prefers-reduced-motion: reduce)"
      && rule.selector === ":root:not(.heybox-up-nav-anim) .hbu-nav-icon path");
    expect(reducedStroke?.style.getPropertyValue("stroke-dasharray")).toBe("none");
    expect(reducedStroke?.style.getPropertyValue("stroke-dashoffset")).toBe("0");
    const reducedFlow = rules.find((rule) => rule.media === "(prefers-reduced-motion: reduce)"
      && rule.selector === ":root:not(.heybox-up-nav-anim) .hbu-nav-icon path.hbu-ico-flow");
    expect(reducedFlow?.style.getPropertyValue("display")).toBe("none");
    expect(NAV_CSS).toContain("@keyframes hbu-nav-ico-flow");
  });

  it("preserves the 18px icon layout box", () => {
    const icon = collectRules(NAV_CSS).find((rule) => rule.selector === ".hbu-nav-icon");
    expect(icon?.style.getPropertyValue("width")).toBe("18px");
    expect(icon?.style.getPropertyValue("height")).toBe("18px");
    // jsdom expands the flex shorthand to longhands, which still prove a fixed box.
    expect(icon?.style.getPropertyValue("flex-grow")).toBe("0");
    expect(icon?.style.getPropertyValue("flex-shrink")).toBe("0");
    expect(icon?.style.getPropertyValue("flex-basis")).toBe("auto");
  });
});

describe("search suggestion contrast contract", () => {
  it("scopes every suggestion rule to the dark gate", () => {
    const suggestion = themeRules.filter((rule) =>
      rule.selector.includes(".search__pull-list")
      && !rule.selector.includes(":has(> .search__suggestion:empty)")
    );
    expect(suggestion).toHaveLength(9);
    for (const rule of suggestion) expect(rule.selector.startsWith(DARK_GATE)).toBe(true);
    expect(suggestion.map((rule) => rule.selector)).toEqual(expect.arrayContaining([
      DARK_GATE + " .search__pull-list .suggestion__item-desc",
      DARK_GATE + " .search__pull-list .suggestion__item-icon",
      DARK_GATE + " .search__pull-list .suggestion__item:focus-visible",
    ]));
    const fragment = suggestion.find((rule) =>
      rule.selector === DARK_GATE + " .search__pull-list .suggestion__item :is(em, b, strong, mark)"
    );
    expect(fragment?.style.getPropertyValue("color")).toBe("var(--heybox-up-accent)");
  });

  it("keeps the suggestion surface dark without preset-id coupling", () => {
    const suggestion = themeRules.filter((rule) =>
      rule.selector.includes(".search__pull-list")
      && !rule.selector.includes(":has(> .search__suggestion:empty)")
    );
    expect(suggestion.some((rule) => rule.selector.includes("data-heybox-up-theme"))).toBe(false);
    const panel = suggestion.find((rule) => rule.style.getPropertyValue("background-color") === "var(--heybox-up-surface)");
    expect(panel).toBeDefined();
    expect(panel?.selector.startsWith(DARK_GATE)).toBe(true);
  });

  it("resolves dark and OLED text tokens, leaving light untouched", () => {
    const readTokens = (): { text: string; muted: string; accent: string; surface: string } => {
      const style = window.getComputedStyle(document.documentElement);
      return {
        text: style.getPropertyValue("--heybox-up-text").trim(),
        muted: style.getPropertyValue("--heybox-up-muted").trim(),
        accent: style.getPropertyValue("--heybox-up-accent").trim(),
        surface: style.getPropertyValue("--heybox-up-surface").trim(),
      };
    };
    const root = document.documentElement;
    root.className = "heybox-up-theme";
    root.dataset["heyboxUpDark"] = "true";
    root.dataset["heyboxUpTheme"] = "dark";
    expect(readTokens()).toEqual({ text: "#dce5ef", muted: "#8593a3", accent: "#8fb0cf", surface: "#171d24" });
    root.dataset["heyboxUpTheme"] = "oled";
    expect(readTokens()).toEqual({ text: "#e6ebf2", muted: "#9aa4b2", accent: "#a8c0d8", surface: "#08090b" });
    delete root.dataset["heyboxUpDark"];
    root.dataset["heyboxUpTheme"] = "light";
    expect(readTokens().text).toBe("#14191e");
  });
});

describe("HeyBox search page theme contract", () => {
  it("removes promo/footer blocks and raises the dark search logo contrast", () => {
    const hidden = themeRules.find((rule) =>
      rule.selector === ":root.heybox-up-theme #page-bbs-search :is(.bbs-search-download.download, footer.hb-footer)"
    );
    expect(hidden?.style.getPropertyValue("display")).toBe("none");
    const logoImage = themeRules.find((rule) =>
      rule.selector === DARK_GATE + " #page-bbs-search > .logo img"
    );
    expect(logoImage?.style.getPropertyValue("filter")).toBe("brightness(0) invert(1)");
  });

  it("recolors game, user and hashtag results and adapts mall cards", () => {
    const resultText = themeRules.find((rule) =>
      rule.selector.includes(".search-result__hashtag")
      && rule.selector.includes(".user-line__username")
      && rule.selector.includes(".game-rank__game-card")
      && rule.selector.includes(".line-1")
    );
    expect(resultText?.style.getPropertyValue("color")).toBe("var(--heybox-up-text)");
    expect(resultText?.style.getPropertyPriority("color")).toBe("important");
    const noticeText = themeRules.find((rule) =>
      rule.selector === DARK_GATE + " #page-bbs-list .search-result__middle"
    );
    expect(noticeText?.style.getPropertyValue("color")).toBe("var(--heybox-up-text)");
    const gamePriceText = themeRules.find((rule) =>
      rule.selector.includes("#page-bbs-list .search-result__game .price-box :is(.price-content-box, .current-price)")
      && rule.selector.includes("#page-bbs-list " + MALL_LIST + " .mall-sku-card__name")
    );
    expect(gamePriceText?.style.getPropertyValue("color")).toBe("var(--heybox-up-text)");
    expect(gamePriceText?.style.getPropertyPriority("color")).toBe("important");
    expect(gamePriceText?.selector).not.toContain(DARK_GATE);
    const gamePriceSymbol = themeRules.find((rule) =>
      rule.selector.includes(
        "#page-bbs-list .search-result__game .price-box .price-content-box .crash-svg path"
      )
    );
    // CSSOM normalises the keyword, so the stored value is lowercased.
    expect(gamePriceSymbol?.style.getPropertyValue("fill")).toBe("currentcolor");
    expect(gamePriceSymbol?.style.getPropertyPriority("fill")).toBe("important");
    const productSurface = themeRules.find((rule) =>
      rule.selector.includes(MALL_LIST + " .mall-sku-card__content")
    );
    expect(productSurface?.style.getPropertyValue("background-color")).toBe("var(--heybox-up-surface)");
    expect(productSurface?.style.getPropertyValue("border-color")).toBe("var(--heybox-up-border)");
    const productPrice = themeRules.find((rule) =>
      rule.selector.includes("#page-bbs-list " + MALL_LIST)
      && rule.selector.includes(".mall-sku-card__yuan path")
    );
    expect(productPrice?.style.getPropertyValue("color")).toBe("var(--heybox-up-accent)");
    expect(productPrice?.style.getPropertyValue("fill")).toBe("var(--heybox-up-accent)");
    const discount = themeRules.find((rule) =>
      rule.selector.includes(MALL_LIST + " .mall-sku-card__discount")
    );
    expect(discount?.style.getPropertyValue("background-color")).toBe("var(--heybox-up-accent)");
    expect(discount?.style.getPropertyValue("color")).toBe("var(--heybox-up-on-accent)");
  });

  it("recolors mall chips through both list containers", () => {
    // The mall tab carries a single `search-result__list--mall` class while the
    // combined tab keeps `.search-result__list`; chips must match both.
    const broadResultText = themeRules.find((rule) =>
      rule.selector.startsWith(DARK_GATE + " #page-bbs-list .search-result__list :is(")
    );
    expect(broadResultText).toBeDefined();
    expect(broadResultText?.selector).not.toContain(".mall-sku-card__tag");
    expect(broadResultText?.selector).not.toContain(".mall-sku-card__original-price");
    const tag = themeRules.find((rule) =>
      rule.selector === DARK_GATE + " #page-bbs-list " + MALL_LIST + " .mall-sku-card__tag"
    );
    expect(tag?.style.getPropertyValue("color")).toBe("var(--heybox-up-text-2)");
    expect(tag?.style.getPropertyPriority("color")).toBe("important");
    expect(tag?.style.getPropertyValue("box-shadow")).toContain("var(--heybox-up-border)");
    const originalPrice = themeRules.find((rule) =>
      rule.selector === DARK_GATE + " #page-bbs-list " + MALL_LIST + " .mall-sku-card__original-price"
    );
    expect(originalPrice?.style.getPropertyValue("color")).toBe("var(--heybox-up-muted)");
    expect(originalPrice?.style.getPropertyPriority("color")).toBe("important");
  });
});

describe("HeyBox redundant rail and article-page layout contract", () => {
  it("hides promotional rails while allowing topic and editor content to expand", () => {
    const rail = themeRules.find((rule) =>
      rule.selector.includes("#page-topic-link")
      && rule.selector.includes(".cpt-right-side.right")
    );
    expect(rail?.style.getPropertyValue("display")).toBe("none");
    const miniProgram = themeRules.find((rule) => rule.selector === "#page-topic-link .topic__aside-miniprogram");
    expect(miniProgram?.style.getPropertyValue("display")).toBe("none");
    const expandedContent = themeRules.find((rule) =>
      rule.selector.includes("#page-topic-link .topic-link__main")
      && rule.selector.includes("#page-creator-editor > .content > .list")
    );
    expect(expandedContent?.style.cssText).toContain("flex: 1 1 auto");
  });

  it("preserves article engagement icons and paints route backgrounds without transitions", () => {
    const icons = themeRules.find((rule) =>
      rule.selector.includes("#page-creator-content-management .creator-content-item__data-item .hb-icon")
    );
    expect(icons?.style.getPropertyValue("display")).toBe("inline-flex");
    expect(icons?.style.getPropertyPriority("display")).toBe("important");
    const page = themeRules.find((rule) =>
      rule.selector.includes(":root.heybox-up-theme #page-creator-content-management,")
    );
    expect(page?.style.getPropertyValue("background-color")).toBe("var(--heybox-up-bg)");
    expect(page?.style.getPropertyValue("transition")).toBe("none");
  });
});

describe("community homepage surface contract", () => {
  it("hides only the navigation download group on the community route", () => {
    const downloads = themeRules.find((rule) =>
      rule.selector.includes(":has(#page-bbs-community)")
      && rule.selector.includes(".nav-actions > .nav-downloads")
    );
    expect(downloads?.style.getPropertyValue("display")).toBe("none");
    expect(downloads?.style.getPropertyPriority("display")).toBe("important");
    expect(downloads?.selector).not.toContain("#page-bbs-link");
    expect(downloads?.selector).not.toContain("#page-bbs-search");
  });

  it("leaves the page background visible around the feed cards", () => {
    const outerSurface = themeRules.find((rule) =>
      rule.selector.includes("#page-bbs-community main.list")
      && rule.selector.includes(":is(.hb-bbs-home, .bbs-home__content-list)")
    );
    expect(outerSurface?.style.getPropertyValue("background-color")).toBe("transparent");
    expect(outerSurface?.style.getPropertyPriority("background-color")).toBe("important");

    const card = themeRules.find((rule) => rule.selector === "#page-bbs-community .bbs-home__content-item");
    expect(card?.style.getPropertyValue("background-color")).toBe("var(--heybox-up-surface)");
    expect(card?.style.getPropertyValue("border-radius")).toBe("var(--heybox-up-radius-card)");

    const edgeBars = themeRules.find((rule) =>
      rule.selector.includes("#page-bbs-community main.list::before")
      && rule.selector.includes("#page-bbs-community main.list::after")
    );
    expect(edgeBars?.style.getPropertyValue("background-color")).toBe("transparent");
    expect(edgeBars?.style.getPropertyPriority("background-color")).toBe("important");

    const edgeInteraction = themeRules.find((rule) =>
      rule.selector.includes("#page-bbs-community main.list::before")
      && rule.selector.includes("#page-bbs-community main.list::after")
      && rule.style.getPropertyValue("pointer-events") === "none"
    );
    expect(edgeInteraction).toBeDefined();
  });
});

describe("immersive reader centering contract", () => {
  it("docks the history column at the viewport edge and keeps the article within the available row", () => {
    const rules = collectRules(readerCss);
    const scroll = rules.find((rule) =>
      rule.selector === "#heybox-up-reader.hbu-reader-has-timeline .hbu-reader-scroll"
    );
    expect(scroll?.media).toBe("(min-width: 901px)");
    expect(scroll?.style.getPropertyValue("margin-left")).toBe("auto");
    expect(scroll?.style.getPropertyValue("margin-right")).toBe("80px");
    expect(scroll?.style.getPropertyValue("width")).toBe("min(var(--hbu-reader-stage), calc(100% - 80px))");

    const wideTimeline = rules.find((rule) => rule.selector === "#heybox-up-reader.hbu-reader-has-timeline .hbu-reader-history-menu");
    expect(wideTimeline?.style.getPropertyValue("left")).toBe("auto");
    expect(wideTimeline?.style.getPropertyValue("right")).toBe("16px");

    const rail = rules.find((rule) =>
      rule.selector === "#heybox-up-reader.hbu-reader-has-timeline .hbu-reader-rail"
      && rule.media === "(min-width: 901px)"
    );
    expect(rail?.style.getPropertyValue("right")).toBe("0px");
    expect(rail?.style.getPropertyValue("transform")).toBe("none");
    const wideHeader = rules.find((rule) =>
      rule.selector === "#heybox-up-reader.hbu-reader-has-timeline .hbu-reader-progress"
      && rule.media === "(min-width: 901px)"
    );
    expect(wideHeader?.style.getPropertyValue("width")).toBe("min(var(--hbu-reader-stage), calc(100% - 80px))");
    expect(wideHeader?.style.getPropertyValue("margin-right")).toBe("80px");

    const narrowScroll = rules.find((rule) =>
      rule.selector === "#heybox-up-reader.hbu-reader-has-timeline .hbu-reader-scroll"
      && rule.media === "(max-width: 900px)"
    );
    expect(narrowScroll?.style.getPropertyValue("margin-left")).toBe("0px");
    const narrowRail = rules.find((rule) =>
      rule.selector === "#heybox-up-reader.hbu-reader-has-timeline .hbu-reader-rail"
      && rule.media === "(max-width: 900px)"
    );
    expect(narrowRail?.style.getPropertyValue("right")).toBe("14px");
    const drawer = rules.find((rule) => rule.selector === ".hbu-reader-history-menu" && rule.media === "(max-width: 900px)");
    expect(drawer?.style.getPropertyValue("right")).toBe("0px");
  });
});

describe("login modal theme contract", () => {
  const LOGIN_GATE = ':root.heybox-up-theme:not([data-heybox-up-theme="light"])';
  const loginRules = (): RuleRecord[] => themeRules.filter((rule) => rule.selector.includes(".website-login"));
  const loginRule = (suffix: string): RuleRecord | undefined =>
    loginRules().find((rule) => rule.selector === `${LOGIN_GATE} .website-login ${suffix}`);

  it("scopes every login rule to non-light presets and drops the forced official light form", () => {
    const rules = loginRules();
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule.selector.startsWith(LOGIN_GATE)).toBe(true);
    expect(rules.some((rule) => rule.style.getPropertyValue("color-scheme") !== "")).toBe(false);
    expect(rules.some((rule) => rule.style.getPropertyValue("background-color") === "#fff")).toBe(false);
  });

  it("paints the panel, form fields and submit button with theme tokens", () => {
    const panel = loginRule(".website-login__panel");
    expect(panel?.style.getPropertyValue("border-radius")).toBe("var(--heybox-up-radius-card)");
    expect(panel?.style.getPropertyValue("box-shadow")).toContain("var(--heybox-up-border)");
    expect(loginRule(".website-login__left")?.style.getPropertyValue("background")).toBe("var(--heybox-up-surface)");
    expect(loginRule(".website-login__field")?.style.getPropertyValue("background-color")).toBe("var(--heybox-up-subtle)");
    expect(loginRule(".website-login__submit")?.style.getPropertyValue("background")).toBe("var(--heybox-up-accent)");
    expect(loginRule(".website-login__submit")?.style.getPropertyValue("color")).toBe("var(--heybox-up-on-accent)");
    expect(loginRule(".website-login__tab.is-active::after")?.style.getPropertyValue("background")).toBe("var(--heybox-up-accent)");
  });

  it("keeps text inputs transparent and the QR canvas on a light background", () => {
    const input = loginRules().find((rule) => rule.selector.includes(".website-login :is(input"));
    expect(input?.style.getPropertyValue("background-color")).toBe("transparent");
    expect(input?.style.getPropertyValue("color")).toBe("var(--heybox-up-text)");
    const qrBox = loginRule(".website-login__qr-box");
    expect(qrBox?.style.getPropertyValue("background-color")).toBe("");
    expect(qrBox?.style.getPropertyValue("box-shadow")).toContain("var(--heybox-up-border) inset");
  });
});

