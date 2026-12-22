import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_FALC_DISCLAIMER,
  SAMPLE_LETTERS,
  type AuditReport,
  type FalcDocument,
  type TranslateResult,
} from "@falc/core";

import {
  DEFAULT_ACCESSIBILITY_PREFS,
  DYS_FONTS,
  getCardShadow,
  getPillShadow,
  getThemeTokens,
  headingLineHeightFor,
  headingTracking,
  STANDARD_FONTS,
} from "../src/theme.js";
import {
  EASE_IN_OUT_BEZIER,
  EASE_OUT_BEZIER,
  EASE_SHEET_BEZIER,
  MOTION_DURATIONS,
  projectMomentum,
  rubberbandClamp,
} from "../src/utils/motion-math.js";
import {
  resolveApiBaseUrl,
  setApiBaseUrl,
  translateLetter,
} from "../src/services/api.js";
import { buildFalcPrintHtml, escapeHtml } from "../src/utils/pdf.js";
import {
  installWebNativeBaseline,
  syncWebThemeColor,
} from "../src/utils/web-native.js";

const SAMPLE_DOCUMENT = SAMPLE_LETTERS[0]!.demoDocument;

function makeAudit(score: number): AuditReport {
  return {
    score,
    passed: score >= 85,
    violations: [],
    stats: {
      totalSentences: 12,
      avgWordsPerSentence: 8,
      maxWordsInSentence: 14,
      datesFoundInSource: 2,
      datesPreserved: 2,
      amountsFoundInSource: 2,
      amountsPreserved: 2,
      unexplainedAcronyms: [],
      piiLeaks: 0,
    },
  };
}

function makeResult(
  document: FalcDocument,
  options: {
    refined?: boolean;
    initialScore?: number;
    finalScore?: number;
    piiMaskedCount?: number;
  } = {},
): TranslateResult {
  const initialScore = options.initialScore ?? 100;
  const finalScore = options.finalScore ?? initialScore;

  return {
    document,
    sourceText: "Courrier source de test.",
    initialAudit: makeAudit(initialScore),
    finalAudit: makeAudit(finalScore),
    refined: options.refined ?? false,
    metrics: {
      latencyMs: 12,
      ocrMs: 0,
      writerMs: 8,
      refineMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostEur: 0,
      piiMaskedCount: options.piiMaskedCount ?? 0,
      piiMaskedTypes: [],
      mode: "demo",
      model: "demo-falc-fr",
    },
  };
}

describe("resolveApiBaseUrl", () => {
  it("extracts the LAN host from an Expo hostUri and uses port 3001", () => {
    assert.equal(
      resolveApiBaseUrl("192.168.1.42:8081"),
      "http://192.168.1.42:3001",
    );
    assert.equal(
      resolveApiBaseUrl("exp://192.168.1.42:8081"),
      "http://192.168.1.42:3001",
    );
    assert.equal(
      resolveApiBaseUrl("http://10.0.0.5:8081"),
      "http://10.0.0.5:3001",
    );
  });

  it("falls back to localhost when no usable host is available", () => {
    assert.equal(resolveApiBaseUrl(null), "http://localhost:3001");
    assert.equal(resolveApiBaseUrl(undefined), "http://localhost:3001");
    assert.equal(resolveApiBaseUrl(""), "http://localhost:3001");
    assert.equal(resolveApiBaseUrl("localhost:8081"), "http://localhost:3001");
    assert.equal(resolveApiBaseUrl("127.0.0.1:8081"), "http://localhost:3001");
  });

  it("lets an explicit env URL override both host and fallback", () => {
    assert.equal(
      resolveApiBaseUrl("192.168.1.42:8081", "https://api.falc.fr"),
      "https://api.falc.fr",
    );
    assert.equal(
      resolveApiBaseUrl(null, "https://api.falc.fr/"),
      "https://api.falc.fr",
    );
    assert.equal(
      resolveApiBaseUrl("192.168.1.42:8081", "https://api.falc.fr///"),
      "https://api.falc.fr",
    );
  });
});

describe("getThemeTokens", () => {
  it("scales every font size for normal, large and xlarge", () => {
    const normal = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.equal(normal.baseFontSize, 17);
    assert.equal(normal.headingFontSize, 22);
    assert.equal(normal.smallFontSize, 14);

    const large = getThemeTokens({ ...DEFAULT_ACCESSIBILITY_PREFS, textScale: "large" });
    assert.equal(large.baseFontSize, 20);
    assert.equal(large.headingFontSize, 26);
    assert.equal(large.smallFontSize, 16);

    const xlarge = getThemeTokens({ ...DEFAULT_ACCESSIBILITY_PREFS, textScale: "xlarge" });
    assert.equal(xlarge.baseFontSize, 24);
    assert.equal(xlarge.headingFontSize, 30);
    assert.equal(xlarge.smallFontSize, 18);
    assert.ok(xlarge.baseFontSize >= 22);
  });

  it("increases letter spacing and line height in dyslexia mode", () => {
    const standard = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.equal(standard.letterSpacing, 0);
    assert.equal(standard.lineHeightMultiplier, 1.45);

    const dys = getThemeTokens({ ...DEFAULT_ACCESSIBILITY_PREFS, dysMode: true });
    assert.ok(dys.letterSpacing > 0);
    assert.ok(dys.letterSpacing >= 1.2);
    assert.ok(dys.lineHeightMultiplier >= 1.6);
  });

  it("uses a WCAG AAA black and white palette in high contrast mode", () => {
    const highContrast = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      highContrast: true,
    });

    assert.equal(highContrast.bg, "#000000");
    assert.equal(highContrast.text, "#FFFFFF");
    assert.equal(highContrast.surface, "#111111");
    assert.equal(highContrast.primary, "#FACC15");
    assert.equal(highContrast.primaryText, "#000000");
    assert.equal(highContrast.border, "#FFFFFF");
  });

  it("ships accessible defaults", () => {
    assert.deepEqual(DEFAULT_ACCESSIBILITY_PREFS, {
      textScale: "normal",
      highContrast: false,
      dysMode: false,
      speechRate: "normal",
    });
  });
});

describe("Lucis FALC AAA tokens", () => {
  const LIGHT_SURFACE_NAMES = [
    "bg",
    "surface",
    "surfaceMuted",
    "primarySoft",
    "surfaceSand",
    "surfaceLavender",
    "surfaceBlush",
    "surfaceSage",
  ] as const;

  it("exposes the Lucis FALC AAA palette verbatim in light mode", () => {
    const tokens = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.equal(tokens.bg, "#F9F9F6");
    assert.equal(tokens.surface, "#FFFFFF");
    assert.equal(tokens.surfaceMuted, "#F4F3EC");
    assert.equal(tokens.surfaceSand, "#F4F3EC");
    assert.equal(tokens.surfaceLavender, "#EEECF9");
    assert.equal(tokens.surfaceBlush, "#F9EFEF");
    assert.equal(tokens.surfaceSage, "#E7F2EE");
    assert.equal(tokens.text, "#151918");
    assert.equal(tokens.muted, "#494F4E");
    assert.equal(tokens.primary, "#151918");
    assert.equal(tokens.primarySoft, "#F4F3EC");
    assert.equal(tokens.primaryText, "#FFFFFF");
    assert.equal(tokens.border, "#E4E6E9");
    assert.equal(tokens.borderStrong, "#C9CBC8");
    assert.equal(tokens.controlBorder, "#5F6664");
    assert.equal(tokens.successBg, "#E6F3EB");
    assert.equal(tokens.successText, "#15522F");
    assert.equal(tokens.warnBg, "#FBF2DF");
    assert.equal(tokens.warnText, "#7A3B00");
    assert.equal(tokens.dangerBg, "#FCEAEA");
    assert.equal(tokens.dangerText, "#8C1D1D");
    assert.equal(tokens.borderWidth, 1);
    assert.equal(tokens.elevationEnabled, true);
    assert.equal(tokens.isDysMode, false);
  });

  it("exposes the high-contrast palette verbatim with hard 2px borders and no aura", () => {
    const tokens = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      highContrast: true,
    });
    assert.equal(tokens.bg, "#000000");
    assert.equal(tokens.surface, "#111111");
    assert.equal(tokens.surfaceMuted, "#1C1C1C");
    assert.equal(tokens.surfaceSand, "#141414");
    assert.equal(tokens.surfaceLavender, "#141414");
    assert.equal(tokens.surfaceBlush, "#141414");
    assert.equal(tokens.surfaceSage, "#141414");
    assert.equal(tokens.text, "#FFFFFF");
    assert.equal(tokens.muted, "#E5E7EB");
    assert.equal(tokens.primary, "#FACC15");
    assert.equal(tokens.primarySoft, "#2A2400");
    assert.equal(tokens.primaryText, "#000000");
    assert.equal(tokens.border, "#FFFFFF");
    assert.equal(tokens.borderStrong, "#FFFFFF");
    assert.equal(tokens.controlBorder, "#FFFFFF");
    assert.equal(tokens.successBg, "#052E16");
    assert.equal(tokens.successText, "#BBF7D0");
    assert.equal(tokens.warnBg, "#451A03");
    assert.equal(tokens.warnText, "#FDE68A");
    assert.equal(tokens.dangerBg, "#450A0A");
    assert.equal(tokens.dangerText, "#FECACA");
    assert.equal(tokens.borderWidth, 2);
    assert.equal(tokens.elevationEnabled, false);
    assert.equal(tokens.isHighContrast, true);
  });

  it("clears WCAG 1.4.11 non-text contrast for control borders on every surface", () => {
    const palettes = [
      getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS),
      getThemeTokens({ ...DEFAULT_ACCESSIBILITY_PREFS, highContrast: true }),
    ];

    for (const tokens of palettes) {
      const themeName = tokens.isHighContrast ? "high contrast" : "light";
      for (const surfaceName of LIGHT_SURFACE_NAMES) {
        const background = tokens[surfaceName];
        const ratio = contrastRatio(tokens.controlBorder, background);
        assert.ok(
          ratio >= 3,
          `${themeName}: controlBorder on ${surfaceName} is ${ratio.toFixed(2)}:1`,
        );
      }
    }
  });

  it("tracks isDysMode with the text scale preference", () => {
    const dys = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      dysMode: true,
    });
    assert.equal(dys.isDysMode, true);
    assert.equal(dys.elevationEnabled, true);
  });

  it("switches display fonts to Instrument Sans SemiBold in dyslexia mode", () => {
    const standard = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.equal(standard.fonts.display, "Newsreader_400Regular");
    assert.equal(standard.fonts.displayMedium, "Newsreader_500Medium");
    assert.equal(standard.fonts.body, "InstrumentSans_400Regular");
    assert.equal(standard.fonts.bodyMedium, "InstrumentSans_500Medium");
    assert.equal(standard.fonts.bodySemiBold, "InstrumentSans_600SemiBold");
    assert.equal(standard.fonts.bodyBold, "InstrumentSans_700Bold");
    assert.equal(standard.fonts.mono, "IBMPlexMono_400Regular");
    assert.equal(standard.fonts.monoMedium, "IBMPlexMono_500Medium");
    assert.equal(standard.fonts.monoSemiBold, "IBMPlexMono_600SemiBold");
    assert.deepEqual(standard.fonts, STANDARD_FONTS);

    const dys = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      dysMode: true,
    });
    assert.equal(dys.fonts.display, "InstrumentSans_600SemiBold");
    assert.equal(dys.fonts.displayMedium, "InstrumentSans_600SemiBold");
    assert.deepEqual(dys.fonts, DYS_FONTS);
  });

  it("enables the aura in light mode only", () => {
    const light = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.equal(light.auraEnabled, true);

    const highContrast = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      highContrast: true,
    });
    assert.equal(highContrast.auraEnabled, false);
  });

  it("clears every WCAG AAA text pairing across all 8 light surfaces", () => {
    const tokens = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    const foregrounds = {
      text: tokens.text,
      muted: tokens.muted,
      primary: tokens.primary,
    };

    for (const surfaceName of LIGHT_SURFACE_NAMES) {
      const background = tokens[surfaceName];
      for (const [tokenName, foreground] of Object.entries(foregrounds)) {
        const ratio = contrastRatio(foreground, background);
        assert.ok(
          ratio >= 7,
          `${tokenName} on ${surfaceName} is ${ratio.toFixed(2)}:1`,
        );
      }
    }

    const pairings: Array<[string, string, string]> = [
      ["primaryText", tokens.primaryText, tokens.primary],
      ["successText", tokens.successText, tokens.successBg],
      ["warnText", tokens.warnText, tokens.warnBg],
      ["dangerText", tokens.dangerText, tokens.dangerBg],
    ];
    for (const [tokenName, foreground, background] of pairings) {
      const ratio = contrastRatio(foreground, background);
      assert.ok(ratio >= 7, `${tokenName} is ${ratio.toFixed(2)}:1`);
    }
  });

  it("clears every WCAG AAA text pairing in high contrast mode", () => {
    const tokens = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      highContrast: true,
    });

    for (const background of [tokens.bg, tokens.surface]) {
      for (const [tokenName, foreground] of Object.entries({
        text: tokens.text,
        muted: tokens.muted,
        primary: tokens.primary,
      })) {
        const ratio = contrastRatio(foreground, background);
        assert.ok(
          ratio >= 7,
          `${tokenName} on ${background} is ${ratio.toFixed(2)}:1`,
        );
      }
    }

    const primaryRatio = contrastRatio(tokens.primaryText, tokens.primary);
    assert.ok(primaryRatio >= 7, `primaryText is ${primaryRatio.toFixed(2)}:1`);
  });
});

describe("optical typography helpers", () => {
  it("tightens tracking only for large display headings", () => {
    const tokens = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.equal(headingTracking(30, tokens), -0.7);
    assert.equal(headingTracking(28, tokens), -0.7);
    assert.equal(headingTracking(26, tokens), -0.5);
    assert.equal(headingTracking(22, tokens), -0.5);
    assert.equal(headingTracking(20, tokens), -0.3);
    assert.equal(headingTracking(18, tokens), -0.3);
    assert.equal(headingTracking(17, tokens), 0);
  });

  it("keeps dyslexia-mode tracking loose at every size", () => {
    const tokens = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      dysMode: true,
    });
    assert.equal(tokens.letterSpacing, 1.2);
    assert.equal(headingTracking(30, tokens), 1.2);
    assert.equal(headingTracking(16, tokens), 1.2);
  });

  it("uses compact heading leading, airy in dyslexia mode", () => {
    const tokens = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.equal(headingLineHeightFor(22, tokens), 26);
    assert.equal(headingLineHeightFor(26, tokens), 31);

    const dys = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      dysMode: true,
    });
    assert.equal(headingLineHeightFor(22, dys), 32);
  });
});

describe("getCardShadow", () => {
  it("floats cards in the light theme", () => {
    const tokens = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.deepEqual(getCardShadow(tokens), {
      shadowColor: tokens.text,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 16,
      elevation: 2,
    });
  });

  it("stays flat in high contrast mode", () => {
    const tokens = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      highContrast: true,
    });
    assert.deepEqual(getCardShadow(tokens), {});
  });
});

describe("getPillShadow", () => {
  it("gives pills a soft floating shadow in the light theme", () => {
    const tokens = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);
    assert.deepEqual(getPillShadow(tokens), {
      shadowColor: "#151918",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.08,
      shadowRadius: 24,
      elevation: 4,
    });
  });

  it("stays flat in high contrast mode", () => {
    const tokens = getThemeTokens({
      ...DEFAULT_ACCESSIBILITY_PREFS,
      highContrast: true,
    });
    assert.deepEqual(getPillShadow(tokens), {});
  });
});

describe("motion math", () => {
  it("publishes the interaction duration budget", () => {
    assert.deepEqual(MOTION_DURATIONS, {
      press: 120,
      chip: 160,
      tab: 220,
      progress: 240,
      enter: 240,
      exit: 190,
      sheetSpring: 300,
    });
    assert.deepEqual(EASE_OUT_BEZIER, [0.23, 1, 0.32, 1]);
    assert.deepEqual(EASE_IN_OUT_BEZIER, [0.77, 0, 0.175, 1]);
    assert.deepEqual(EASE_SHEET_BEZIER, [0.32, 0.72, 0, 1]);
  });

  it("projects iOS-style momentum from a fling velocity", () => {
    assert.ok(Math.abs(projectMomentum(1000, 0.998) - 499) < 1e-9);
    assert.equal(projectMomentum(0, 0.998), 0);
    assert.ok(projectMomentum(-1000, 0.998) < 0);
    assert.ok(Math.abs(projectMomentum(1000, 0.99) - 99) < 1e-9);
  });

  it("returns zero for unusable momentum inputs", () => {
    assert.equal(projectMomentum(Number.NaN), 0);
    assert.equal(projectMomentum(Number.POSITIVE_INFINITY), 0);
    assert.equal(projectMomentum(Number.NEGATIVE_INFINITY), 0);
    assert.equal(projectMomentum(1000, Number.NaN), 0);
    assert.equal(projectMomentum(1000, 0), 0);
    assert.equal(projectMomentum(1000, 1), 0);
    assert.equal(projectMomentum(1000, 1.5), 0);
  });

  it("damps overshoot progressively and stays symmetric", () => {
    const damped = rubberbandClamp(100, 300);
    assert.ok(damped > 0);
    assert.ok(damped < 100);
    assert.equal(Number(damped.toFixed(2)), 46.48);
    assert.equal(rubberbandClamp(0, 300), 0);
    assert.equal(rubberbandClamp(-100, 300), -damped);
  });

  it("asymptotically caps rubber-band travel", () => {
    const huge = rubberbandClamp(100000, 300);
    assert.ok(huge > 295);
    assert.ok(huge < 300);
    assert.ok(rubberbandClamp(100000, 300) > rubberbandClamp(10000, 300));
  });

  it("returns zero for unusable rubber-band inputs", () => {
    assert.equal(rubberbandClamp(Number.NaN, 300), 0);
    assert.equal(rubberbandClamp(Number.POSITIVE_INFINITY, 300, 0.55), 0);
    assert.equal(rubberbandClamp(Number.NEGATIVE_INFINITY, 300, 0.55), 0);
    assert.equal(rubberbandClamp(100, Number.NaN), 0);
    assert.equal(rubberbandClamp(100, 0), 0);
    assert.equal(rubberbandClamp(100, -20), 0);
    assert.equal(rubberbandClamp(100, Number.POSITIVE_INFINITY), 0);
    assert.equal(rubberbandClamp(100, 300, 0), 0);
    assert.equal(rubberbandClamp(100, 300, -1), 0);
    assert.equal(rubberbandClamp(100, 300, Number.NaN), 0);
    assert.equal(rubberbandClamp(100, 300, Number.POSITIVE_INFINITY), 0);
  });
});

describe("web-native baseline", () => {
  it("is a harmless no-op outside the browser", () => {
    assert.doesNotThrow(() => installWebNativeBaseline());
    assert.doesNotThrow(() => syncWebThemeColor("#F6F5F1", false));
    assert.doesNotThrow(() => syncWebThemeColor("#000000", true));
  });

  it("injects the baseline style tag exactly once (idempotent)", () => {
    const { head, restore } = installFakeDocument();
    try {
      installWebNativeBaseline();
      installWebNativeBaseline();

      const styles = head.children.filter((child) => child.id === "falc-mobile-native");
      assert.equal(styles.length, 1);
      assert.equal(styles[0]!.tagName, "style");
      assert.match(styles[0]!.textContent ?? "", /user-select:\s*none/);

      const viewports = head.children.filter(
        (child) => child.tagName === "meta" && child.getAttribute("name") === "viewport",
      );
      assert.equal(viewports.length, 1);
      assert.equal(
        viewports[0]!.getAttribute("content"),
        "width=device-width, initial-scale=1, viewport-fit=cover",
      );
    } finally {
      restore();
    }
  });

  it("strips every equivalent zoom-blocking viewport token", () => {
    const { head, createElement, restore } = installFakeDocument();
    try {
      const viewport = createElement("meta");
      viewport.setAttribute("name", "viewport");
      viewport.setAttribute(
        "content",
        [
          "width=device-width",
          "initial-scale=1",
          "User-Scalable=NO",
          "user-scalable=0",
          "maximum-scale=1",
          "maximum-scale=1.0",
          "maximum-scale=1.00",
          "viewport-fit=cover",
        ].join(", "),
      );
      head.appendChild(viewport);

      installWebNativeBaseline();

      const content = viewport.getAttribute("content") ?? "";
      assert.ok(!/user-scalable/i.test(content), content);
      assert.ok(!/maximum-scale/i.test(content), content);
      assert.match(content, /width=device-width/);
      assert.match(content, /initial-scale=1/);
      assert.match(content, /viewport-fit=cover/);
      assert.equal(
        content,
        "width=device-width, initial-scale=1, viewport-fit=cover",
      );
    } finally {
      restore();
    }
  });

  it("applies user-select:none to controls only, never body/html", () => {
    const { head, restore } = installFakeDocument();
    try {
      installWebNativeBaseline();
      const css =
        head.querySelector('style#falc-mobile-native')?.textContent ?? "";
      assert.match(css, /user-select:\s*none/);

      const rules = css.match(/[^{}]+\{[^}]*user-select\s*:\s*none[^}]*\}/gi) ?? [];
      assert.ok(rules.length > 0, "expected at least one user-select rule");
      for (const rule of rules) {
        const selector = rule.slice(0, rule.indexOf("{"));
        assert.ok(
          !/\b(?:body|html)\b/i.test(selector),
          `user-select:none must not target ${selector.trim()}`,
        );
      }
    } finally {
      restore();
    }
  });

  it("upserts theme-color and color-scheme meta tags in place", () => {
    const { head, restore } = installFakeDocument();
    try {
      syncWebThemeColor("#F6F5F1", false);
      syncWebThemeColor("#000000", true);

      const themeColors = head.children.filter(
        (child) =>
          child.tagName === "meta" &&
          child.getAttribute("name") === "theme-color",
      );
      const schemes = head.children.filter(
        (child) =>
          child.tagName === "meta" &&
          child.getAttribute("name") === "color-scheme",
      );

      assert.equal(themeColors.length, 1);
      assert.equal(themeColors[0]!.getAttribute("content"), "#000000");
      assert.equal(schemes.length, 1);
      assert.equal(schemes[0]!.getAttribute("content"), "dark");

      syncWebThemeColor("#FFFFFF", false);
      assert.equal(themeColors[0]!.getAttribute("content"), "#FFFFFF");
      assert.equal(schemes[0]!.getAttribute("content"), "light");
    } finally {
      restore();
    }
  });
});

/** Minimal DOM fake: only the handful of APIs `web-native.ts` touches. */
class FakeElement {
  readonly tagName: string;
  readonly attributes = new Map<string, string>();
  readonly children: FakeElement[] = [];
  id = "";
  textContent: string | null = null;

  constructor(tagName: string) {
    this.tagName = tagName;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  appendChild(child: FakeElement): FakeElement {
    this.children.push(child);
    return child;
  }

  querySelector(selector: string): FakeElement | null {
    for (const child of this.children) {
      if (child.matches(selector)) {
        return child;
      }
      const nested = child.querySelector(selector);
      if (nested) {
        return nested;
      }
    }
    return null;
  }

  private matches(selector: string): boolean {
    const meta = /^meta\[name="([^"]+)"\]$/.exec(selector);
    if (meta) {
      return this.tagName === "meta" && this.getAttribute("name") === meta[1];
    }
    const style = /^style#([\w-]+)$/.exec(selector);
    if (style) {
      return this.tagName === "style" && this.id === style[1];
    }
    return false;
  }
}

function installFakeDocument(): {
  head: FakeElement;
  createElement: (tagName: string) => FakeElement;
  restore: () => void;
} {
  const head = new FakeElement("head");
  const globalObject = globalThis as { document?: Document };
  const original = globalObject.document;
  const fakeDocument = {
    head,
    createElement: (tagName: string) => new FakeElement(tagName),
  };

  globalObject.document = fakeDocument as unknown as Document;

  return {
    head,
    createElement: fakeDocument.createElement,
    restore: () => {
      if (original === undefined) {
        delete globalObject.document;
      } else {
        globalObject.document = original;
      }
    },
  };
}

function relativeLuminance(hex: string): number {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((index) => {
    const channel = Number.parseInt(value.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrastRatio(foreground: string, background: string): number {
  const values = [relativeLuminance(foreground), relativeLuminance(background)]
    .sort((a, b) => b - a);
  return (values[0]! + 0.05) / (values[1]! + 0.05);
}

describe("escapeHtml", () => {
  it("neutralises every HTML metacharacter", () => {
    assert.equal(
      escapeHtml(`<script>alert("x & y")</script> 'quote'`),
      "&lt;script&gt;alert(&quot;x &amp; y&quot;)&lt;/script&gt; &#39;quote&#39;",
    );
  });

  it("leaves harmless French text untouched", () => {
    assert.equal(escapeHtml("Remboursez 1 250,00 € avant le 30 avril 2026."),
      "Remboursez 1 250,00 € avant le 30 avril 2026.");
  });
});

describe("buildFalcPrintHtml", () => {
  it("escapes every dynamic text field against XSS", () => {
    const document: FalcDocument = {
      title: `<script>alert("xss")</script>`,
      sender: `<img src=x onerror=alert(1)>`,
      urgency: "haute",
      summary: [`<b>gras</b> & <i>italique</i>`],
      sections: [
        {
          icon: `<svg/onload=alert(2)>`,
          heading: `<iframe src="javascript:alert(3)">`,
          lines: [`<style>body{display:none}</style>`],
        },
      ],
      actions: [
        {
          id: "a<script>",
          label: `<a href="javascript:alert(4)">clic</a>`,
          deadline: `<script>deadline()</script>`,
          contact: `a&b`,
          requiredDocs: [`<object data="evil">`],
        },
      ],
      glossary: [
        {
          term: `<script>glossary()</script>`,
          simpleExplanation: `5 < 6 & 7 > 2`,
        },
      ],
      disclaimer: `<script>disclaimer()</script>`,
    };

    const html = buildFalcPrintHtml(
      makeResult(document, { initialScore: 78, finalScore: 100, refined: true }),
    );

    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("<img src=x"));
    assert.ok(!html.includes("<iframe"));
    assert.ok(!html.includes("<svg/onload"));
    assert.ok(!html.includes("<object"));
    assert.ok(!html.includes("<a href=\"javascript"));
    assert.ok(html.includes("&lt;script&gt;"));
    assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
    assert.ok(html.includes("5 &lt; 6 &amp; 7 &gt; 2"));
    assert.ok(html.includes("&amp;"));
  });

  it("renders the FALC title, summary, sections, deadlines, glossary and score", () => {
    const html = buildFalcPrintHtml(
      makeResult(SAMPLE_DOCUMENT, {
        initialScore: 82,
        finalScore: 96,
        refined: true,
        piiMaskedCount: 5,
      }),
    );

    assert.ok(html.includes('lang="fr"'));
    assert.ok(html.includes('charset="utf-8"'));
    assert.ok(html.includes("@media print"));
    assert.ok(html.includes("text-align: left"));
    assert.ok(html.includes("Rembourser un trop-perçu de 1 250,00 €"));
    assert.ok(html.includes("CAF du Rhône"));
    assert.ok(html.includes("Bonjour Madame Claire Dupont."));
    assert.ok(html.includes("Ce qui s&#39;est passé"));
    assert.ok(html.includes("Remboursez 1 250,00 € avant le 30 avril 2026."));
    assert.ok(html.includes("30/04/2026"));
    assert.ok(html.includes("04 72 00 12 34"));
    assert.ok(html.includes("CAF"));
    assert.ok(html.includes("Caisse d&#39;allocations familiales."));
    assert.ok(html.includes(escapeHtml(DEFAULT_FALC_DISCLAIMER)));
    assert.ok(html.includes("Score FALC"));
    assert.ok(html.includes("96/100"));
    assert.ok(html.includes("82/100"));
    assert.ok(html.includes("5 données personnelles protégées"));
    assert.ok(html.includes("Urgent"));
  });

  it("shows a clear zero-PII badge when nothing was masked", () => {
    const html = buildFalcPrintHtml(makeResult(SAMPLE_DOCUMENT));
    assert.ok(html.includes("Aucune donnée personnelle détectée"));
  });

  it("shares the Lucis FALC AAA palette with the app theme", () => {
    const html = buildFalcPrintHtml(makeResult(SAMPLE_DOCUMENT));
    assert.ok(html.includes("#F9F9F6"), "alabaster paper background token");
    assert.ok(html.includes("#151918"), "ink and accent token");
    assert.ok(html.includes("#F4F3EC"), "warm sand action token");
    assert.ok(html.includes("font-variant-numeric: tabular-nums"));
    assert.ok(html.includes("letter-spacing: -0.02em"));
    assert.ok(html.includes("html, body { background: #FFFFFF; }"));
    assert.ok(
      /@media print\s*\{[\s\S]*?html, body \{ background: #FFFFFF; \}/.test(html),
      "white reset must live inside @media print",
    );
  });

  it("embeds the static inline SVG folded-F monogram and lowercase falc wordmark", () => {
    const html = buildFalcPrintHtml(makeResult(SAMPLE_DOCUMENT));
    const monogram =
      '<svg width="20" height="20" viewBox="0 0 60 60" fill="none" aria-hidden="true"><path d="M17 3H38.5V12.5A4 4 0 0 0 42.5 16.5H52V48A9 9 0 0 1 43 57H17A9 9 0 0 1 8 48V12A9 9 0 0 1 17 3ZM22 21.5A3.5 3.5 0 0 0 18.5 25V45.25A3.25 3.25 0 0 0 25 45.25V39.5H33A3 3 0 0 0 33 33.5H25V27.5H38.5A3 3 0 0 0 38.5 21.5Z" fill="#151918" fill-rule="evenodd"/><path d="M41 3L52 14H42.5A1.5 1.5 0 0 1 41 12.5Z" fill="#151918"/></svg>';
    assert.ok(html.includes(monogram), "exact static monogram markup");
    assert.ok(html.includes('viewBox="0 0 60 60"'));
    assert.ok(html.includes(">falc<"), "lowercase wordmark");
    assert.ok(!html.includes(">FALC<"), "legacy uppercase wordmark removed");
    assert.ok(
      /<header>[\s\S]*viewBox="0 0 60 60"[\s\S]*<\/header>/.test(html),
      "monogram lives inside <header>",
    );
  });

  it("keeps the monogram byte-identical even with hostile document text", () => {
    const hostile: FalcDocument = {
      ...SAMPLE_DOCUMENT,
      title: `</svg><script>alert("svg")</script>`,
      sender: `<path d="M0 0"/>`,
    };
    const html = buildFalcPrintHtml(makeResult(hostile));
    const monogram =
      '<svg width="20" height="20" viewBox="0 0 60 60" fill="none" aria-hidden="true"><path d="M17 3H38.5V12.5A4 4 0 0 0 42.5 16.5H52V48A9 9 0 0 1 43 57H17A9 9 0 0 1 8 48V12A9 9 0 0 1 17 3ZM22 21.5A3.5 3.5 0 0 0 18.5 25V45.25A3.25 3.25 0 0 0 25 45.25V39.5H33A3 3 0 0 0 33 33.5H25V27.5H38.5A3 3 0 0 0 38.5 21.5Z" fill="#151918" fill-rule="evenodd"/><path d="M41 3L52 14H42.5A1.5 1.5 0 0 1 41 12.5Z" fill="#151918"/></svg>';
    assert.ok(html.includes(monogram));
    assert.equal(html.split("viewBox=\"0 0 60 60\"").length - 1, 1);
    assert.ok(!html.includes("<script>"));
  });

  it("renders a printable square checkbox on every action item", () => {
    const html = buildFalcPrintHtml(makeResult(SAMPLE_DOCUMENT));
    const checkboxes = html.match(/<span class="action-checkbox" aria-hidden="true"><\/span>/g) ?? [];
    assert.equal(
      checkboxes.length,
      SAMPLE_DOCUMENT.actions.length,
      "one checkbox per action",
    );
    assert.ok(checkboxes.length > 0, "sample document must contain actions");
    const actionItems = html.match(/<li class="action">[\s\S]*?<\/li>/g) ?? [];
    assert.equal(
      actionItems.length,
      SAMPLE_DOCUMENT.actions.length,
      "one action row per action",
    );
    for (const actionItem of actionItems) {
      assert.ok(
        actionItem.includes('<span class="action-checkbox" aria-hidden="true"></span>'),
        "checkbox is rendered inside each action row",
      );
    }
  });

  it("uses Lucis editorial typography, offline-only font stacks and paper surfaces", () => {
    const html = buildFalcPrintHtml(makeResult(SAMPLE_DOCUMENT));
    assert.ok(html.includes('"Newsreader", Georgia, "Times New Roman", serif'));
    assert.ok(
      html.includes(
        '"Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
      ),
    );
    assert.ok(
      html.includes('"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'),
    );
    assert.ok(html.includes("1.5px solid #151918"), "header bottom rule");
    assert.ok(html.includes("border-left: 2px solid #151918"), "hairline glossary rule");
    assert.ok(html.includes("#FFFFFF"), "inner printable card surface");
    assert.ok(!/fonts\.googleapis|fonts\.gstatic|<link\b/i.test(html), "no external CDN or font links");
    assert.ok(!/https?:\/\//i.test(html), "zero remote URLs in printable HTML");
  });

  it("formats the score box as a tabular 'Score FALC : X/100' badge", () => {
    const html = buildFalcPrintHtml(
      makeResult(SAMPLE_DOCUMENT, { initialScore: 82, finalScore: 96, refined: true }),
    );
    assert.ok(html.includes("Score FALC : 96/100"));
    assert.ok(html.includes("Score initial : 82/100"));
  });
});

describe("translateLetter offline fallback", () => {
  it("falls back to the local demo pipeline when the API is unreachable", async () => {
    const originalFetch = globalThis.fetch;
    setApiBaseUrl("http://127.0.0.1:9");
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;

    try {
      const result = await translateLetter({
        sampleId: "caf-trop-percu",
        piiProtection: true,
      });

      assert.equal(result.metrics.mode, "demo");
      assert.match(result.document.title, /trop-perçu/);
      assert.ok(result.finalAudit.score > 0);
    } finally {
      globalThis.fetch = originalFetch;
      setApiBaseUrl(null);
    }
  });

  it("does not mask an unknown sample into a fake demo result", async () => {
    const originalFetch = globalThis.fetch;
    setApiBaseUrl("http://127.0.0.1:9");
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;

    try {
      await assert.rejects(
        translateLetter({ sampleId: "unknown-sample" }),
        /Impossible de joindre le service FALC/i,
      );
    } finally {
      globalThis.fetch = originalFetch;
      setApiBaseUrl(null);
    }
  });
});
