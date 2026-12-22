import type {
  FalcAction,
  FalcDocument,
  FalcSection,
  TranslateResult,
  UrgencyLevel,
} from "@falc/core";

import { DEFAULT_ACCESSIBILITY_PREFS, getThemeTokens } from "../theme";

/**
 * Printable FALC document builder + PDF export.
 *
 * `escapeHtml` and `buildFalcPrintHtml` are pure functions with zero React
 * Native imports, so they are unit tested directly in Node. The platform
 * specific export path lazily imports Expo modules only when needed.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes every HTML metacharacter in a dynamic string. */
export function escapeHtml(str: string): string {
  return String(str).replace(/[&<>"']/gu, (character) => {
    return HTML_ESCAPES[character] ?? character;
  });
}

function escapeOptional(value: string | null | undefined): string {
  return escapeHtml(value ?? "");
}

function renderList(lines: readonly string[], className: string): string {
  const items = lines
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join("\n");

  return `<ul class="${className}">\n${items}\n</ul>`;
}

function renderSection(section: FalcSection): string {
  const icon = section.icon.trim();
  const iconHtml =
    icon.length > 0
      ? `<span class="section-icon" aria-hidden="true">${escapeHtml(icon)}</span> `
      : "";

  return `<section class="falc-section">
  <h2>${iconHtml}${escapeHtml(section.heading)}</h2>
  ${renderList(section.lines, "section-lines")}
</section>`;
}

function urgencyLabel(urgency: UrgencyLevel): {
  icon: string;
  label: string;
  className: string;
} {
  switch (urgency) {
    case "haute":
      return { icon: "🚨", label: "Urgent", className: "urgency-high" };
    case "moyenne":
      return {
        icon: "📅",
        label: "À faire bientôt",
        className: "urgency-medium",
      };
    default:
      return {
        icon: "ℹ️",
        label: "Pour information",
        className: "urgency-low",
      };
  }
}

const SERIF_STACK = `"Newsreader", Georgia, "Times New Roman", serif`;
const SANS_STACK = `"Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif`;
const MONO_STACK = `"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;

/**
 * Static folded-document Lucis monogram with `F` cutout. Never interpolate
 * dynamic data into this markup so the brand asset stays byte-identical for
 * every document.
 */
const FALC_MONOGRAM_SVG =
  '<svg width="20" height="20" viewBox="0 0 60 60" fill="none" aria-hidden="true"><path d="M17 3H38.5V12.5A4 4 0 0 0 42.5 16.5H52V48A9 9 0 0 1 43 57H17A9 9 0 0 1 8 48V12A9 9 0 0 1 17 3ZM22 21.5A3.5 3.5 0 0 0 18.5 25V45.25A3.25 3.25 0 0 0 25 45.25V39.5H33A3 3 0 0 0 33 33.5H25V27.5H38.5A3 3 0 0 0 38.5 21.5Z" fill="#151918" fill-rule="evenodd"/><path d="M41 3L52 14H42.5A1.5 1.5 0 0 1 41 12.5Z" fill="#151918"/></svg>';

function renderAction(action: FalcAction, index: number): string {
  const details: string[] = [];

  if (action.deadline !== null && action.deadline.trim().length > 0) {
    details.push(
      `<span class="detail"><strong>Échéance :</strong> ${escapeHtml(action.deadline)}</span>`,
    );
  }

  if (action.contact !== null && action.contact.trim().length > 0) {
    details.push(
      `<span class="detail"><strong>Contact :</strong> ${escapeHtml(action.contact)}</span>`,
    );
  }

  const docs =
    action.requiredDocs.length > 0
      ? `<div class="required-docs"><strong>Documents à fournir :</strong>${renderList(action.requiredDocs, "docs-list")}</div>`
      : "";

  return `<li class="action">
  <span class="action-checkbox" aria-hidden="true"></span>
  <div class="action-body">
    <p class="action-label"><span class="action-number" aria-hidden="true">${index + 1}.</span> ${escapeHtml(action.label)}</p>
    <p class="action-details">${details.join(" ")}</p>
    ${docs}
  </div>
</li>`;
}

function renderGlossary(document: FalcDocument): string {
  if (document.glossary.length === 0) {
    return "";
  }

  const entries = document.glossary
    .map(
      (entry) =>
        `<div class="glossary-entry"><dt>${escapeHtml(entry.term)}</dt><dd>${escapeHtml(entry.simpleExplanation)}</dd></div>`,
    )
    .join("\n");

  return `<section class="falc-section glossary">
  <h2>Mots expliqués</h2>
  <dl>${entries}</dl>
</section>`;
}

function renderScore(result: TranslateResult): string {
  const finalScore = Math.round(result.finalAudit.score);
  const initialScore = Math.round(result.initialAudit.score);
  const refinedLine =
    result.refined && initialScore !== finalScore
      ? `<p class="score-detail">Score initial : ${initialScore}/100 → Score final : ${finalScore}/100</p>`
      : `<p class="score-detail">Document vérifié et validé par l'auditeur FALC.</p>`;

  return `<div class="score-card" role="status">
  <p class="score-title">Score FALC : ${finalScore}/100</p>
  ${refinedLine}
</div>`;
}

function renderPiiBadge(count: number): string {
  if (count > 0) {
    const label = count === 1 ? "donnée personnelle protégée" : "données personnelles protégées";
    return `<p class="pii-badge">🔒 ${count} ${label}</p>`;
  }

  return `<p class="pii-badge">🔒 Aucune donnée personnelle détectée</p>`;
}

/**
 * Light "Calm Editorial Paper" tokens shared with the on-screen design system.
 * Both helpers are pure TypeScript, so the printable sheet stays unit-testable
 * with plain `tsx` while never drifting from the app palette.
 */
const LIGHT_TOKENS = getThemeTokens(DEFAULT_ACCESSIBILITY_PREFS);

const PRINT_CSS = `
  @page { margin: 18mm; }
  * { box-sizing: border-box; }
  html { background: ${LIGHT_TOKENS.bg}; }
  body {
    margin: 0;
    background: ${LIGHT_TOKENS.bg};
    color: ${LIGHT_TOKENS.text};
    font-family: ${SANS_STACK};
    font-size: 17px;
    line-height: 1.55;
    text-align: left;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  main { max-width: 780px; margin: 0 auto; padding: 32px 20px 48px; text-align: left; }
  .sheet {
    background: ${LIGHT_TOKENS.surface};
    border: 1px solid ${LIGHT_TOKENS.border};
    border-radius: 20px;
    padding: 36px 36px 40px;
    box-shadow: 0 16px 40px rgba(21, 25, 24, 0.06);
  }
  header {
    background: ${LIGHT_TOKENS.surface};
    border-bottom: 1.5px solid ${LIGHT_TOKENS.primary};
    padding-bottom: 18px;
    margin-bottom: 22px;
  }
  .brand { display: flex; align-items: center; gap: 8px; margin: 0 0 18px; }
  .brand svg { flex: 0 0 auto; display: block; }
  .brand-wordmark { color: ${LIGHT_TOKENS.primary}; font-family: ${SERIF_STACK}; font-size: 21px; font-weight: 500; letter-spacing: -0.01em; line-height: 1; }
  h1 { margin: 0 0 6px; font-family: ${SERIF_STACK}; font-size: 34px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.12; text-align: left; }
  .sender { margin: 0; color: ${LIGHT_TOKENS.muted}; font-family: ${SANS_STACK}; font-size: 17px; font-weight: 600; }
  .badges { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 22px; }
  .badge, .pii-badge { display: inline-block; padding: 6px 12px; border-radius: 999px; font-family: ${MONO_STACK}; font-size: 13px; font-weight: 600; letter-spacing: 0.01em; border: 1.5px solid transparent; margin: 0; }
  .urgency-high { background: ${LIGHT_TOKENS.dangerBg}; color: ${LIGHT_TOKENS.dangerText}; border-color: ${LIGHT_TOKENS.dangerText}; }
  .urgency-medium { background: ${LIGHT_TOKENS.warnBg}; color: ${LIGHT_TOKENS.warnText}; border-color: ${LIGHT_TOKENS.warnText}; }
  .urgency-low { background: ${LIGHT_TOKENS.successBg}; color: ${LIGHT_TOKENS.successText}; border-color: ${LIGHT_TOKENS.successText}; }
  .pii-badge { background: ${LIGHT_TOKENS.successBg}; color: ${LIGHT_TOKENS.successText}; border-color: ${LIGHT_TOKENS.successText}; }
  .score-card { background: ${LIGHT_TOKENS.surface}; border: 1.5px solid ${LIGHT_TOKENS.primary}; border-radius: 14px; padding: 16px 20px; margin-bottom: 24px; }
  .score-title { margin: 0; font-family: ${MONO_STACK}; font-size: 19px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .score-detail { margin: 4px 0 0; color: ${LIGHT_TOKENS.muted}; font-family: ${SANS_STACK}; font-size: 15px; font-variant-numeric: tabular-nums; }
  h2 { font-family: ${SERIF_STACK}; font-size: 24px; font-weight: 500; letter-spacing: -0.015em; line-height: 1.25; margin: 28px 0 10px; text-align: left; }
  p, li, dt, dd { text-align: left; }
  .summary-lines { padding-left: 22px; margin: 0 0 8px; }
  .summary-lines li { margin: 6px 0; font-size: 18px; }
  .section-lines { padding-left: 22px; margin: 0; }
  .section-lines li { margin: 8px 0; }
  .falc-section { break-inside: avoid; margin-bottom: 8px; }
  .actions { list-style: none; padding: 0; margin: 0; }
  .action { display: flex; align-items: flex-start; gap: 14px; border: 1px solid ${LIGHT_TOKENS.border}; border-radius: 14px; background: ${LIGHT_TOKENS.surfaceSand}; padding: 16px 18px; margin: 12px 0; break-inside: avoid; }
  .action-checkbox { flex: 0 0 auto; display: inline-block; width: 20px; height: 20px; margin-top: 2px; border: 2px solid ${LIGHT_TOKENS.primary}; border-radius: 3px; background: ${LIGHT_TOKENS.surface}; }
  .action-body { flex: 1 1 auto; min-width: 0; }
  .action-number { font-family: ${MONO_STACK}; font-weight: 600; font-variant-numeric: tabular-nums; }
  .action-label { margin: 0 0 6px; font-size: 18px; font-weight: 700; }
  .action-details { margin: 0; font-size: 16px; }
  .detail { display: block; margin: 2px 0; }
  .required-docs { margin-top: 6px; font-size: 16px; }
  .docs-list { margin: 4px 0 0; padding-left: 22px; }
  dl { margin: 0; }
  .glossary-entry { border-left: 2px solid ${LIGHT_TOKENS.primary}; padding: 4px 0 4px 12px; margin: 12px 0; break-inside: avoid; }
  dt { font-family: ${SERIF_STACK}; font-weight: 500; font-size: 18px; }
  dd { margin: 2px 0 0; color: ${LIGHT_TOKENS.muted}; }
  .disclaimer { margin-top: 32px; border-top: 1px solid ${LIGHT_TOKENS.border}; padding-top: 16px; color: ${LIGHT_TOKENS.muted}; font-size: 15px; }
  .disclaimer h2 { font-size: 20px; }
  footer { margin-top: 28px; border-top: 1px solid ${LIGHT_TOKENS.border}; padding-top: 14px; color: ${LIGHT_TOKENS.muted}; font-family: ${MONO_STACK}; font-size: 12px; text-align: left; }
  @media print {
    html, body { background: #FFFFFF; }
    main { max-width: none; padding: 0; }
    .sheet { border: none; border-radius: 0; padding: 0; box-shadow: none; }
    .action, .falc-section, .score-card, .glossary-entry { break-inside: avoid; }
  }
`;

function renderActions(document: FalcDocument): string {
  if (document.actions.length === 0) {
    return "";
  }

  return `<section class="falc-section">
  <h2>À faire</h2>
  <ol class="actions">
    ${document.actions.map(renderAction).join("\n")}
  </ol>
</section>`;
}

/**
 * Builds a fully self-contained, print-ready HTML document.
 * Every dynamic value is HTML-escaped: titles, sender, summary, sections,
 * actions, deadlines, contacts, required documents, glossary and disclaimer.
 */
export function buildFalcPrintHtml(result: TranslateResult): string {
  const document = result.document;
  const urgency = urgencyLabel(document.urgency);
  const modeLabel = result.metrics.mode === "live" ? "Mode live (Mistral)" : "Mode démo";
  const title = escapeHtml(document.title);

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Courrier FALC — ${title}</title>
  <style>${PRINT_CSS}</style>
</head>
<body>
  <main>
    <div class="sheet">
    <header>
      <p class="brand">${FALC_MONOGRAM_SVG}<span class="brand-wordmark">falc</span></p>
      <h1>${title}</h1>
      <p class="sender">${escapeHtml(document.sender)}</p>
    </header>

    <div class="badges">
      <span class="badge ${urgency.className}">${urgency.icon} ${urgency.label}</span>
      ${renderPiiBadge(result.metrics.piiMaskedCount)}
    </div>

    ${renderScore(result)}

    <section class="falc-section summary">
      <h2>L'essentiel</h2>
      ${renderList(document.summary, "summary-lines")}
    </section>

    ${document.sections.map(renderSection).join("\n")}

    ${renderActions(document)}

    ${renderGlossary(document)}

    <section class="falc-section disclaimer">
      <h2>À savoir</h2>
      <p>${escapeHtml(document.disclaimer)}</p>
    </section>

    <footer>
      <p>${modeLabel}. Aucune donnée n'est stockée : ce document vit uniquement dans la mémoire de l'appareil.</p>
    </footer>
    </div>
  </main>
</body>
</html>`;
}

function printHtmlOnWeb(html: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("L'impression web n'est pas disponible dans cet environnement.");
  }

  const printWindow = window.open("", "_blank");

  if (printWindow === null) {
    // Popup blocked: fall back to a downloadable, printable HTML file.
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "courrier-falc.html";
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 2_000);
    return;
  }

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();

  setTimeout(() => {
    try {
      printWindow.focus();
      printWindow.print();
    } catch {
      // The user may have closed the window before printing: nothing to do.
    }
  }, 350);
}

/**
 * Web detection equivalent to `Platform.OS === "web"`, but synchronous and
 * safe in Node: `EXPO_OS` is inlined by Expo at bundle time, and React Native
 * Web always provides `window` + `document`. Avoiding a static React Native
 * import keeps `pdf.ts` unit-testable with plain `tsx`.
 */
function isWebRuntime(): boolean {
  const expoOs =
    typeof process !== "undefined" ? process.env.EXPO_OS : undefined;

  return (
    expoOs === "web" ||
    (typeof window !== "undefined" && typeof document !== "undefined")
  );
}

/**
 * Exports the FALC document:
 * - web: opens a dedicated print window, or downloads the HTML if popups are
 *   blocked (call stays inside the user gesture, so the popup is allowed);
 * - iOS/Android: renders a PDF file then opens the native sharing sheet.
 */
export async function exportFalcPdf(result: TranslateResult): Promise<void> {
  const html = buildFalcPrintHtml(result);

  if (isWebRuntime()) {
    printHtmlOnWeb(html);
    return;
  }

  const [Print, Sharing] = await Promise.all([
    import("expo-print"),
    import("expo-sharing"),
  ]);

  const { uri } = await Print.printToFileAsync({ html });
  const sharingAvailable = await Sharing.isAvailableAsync();

  if (!sharingAvailable) {
    throw new Error(
      "Le partage de fichiers n'est pas disponible sur cet appareil.",
    );
  }

  await Sharing.shareAsync(uri, {
    mimeType: "application/pdf",
    dialogTitle: "Partager le courrier FALC",
    UTI: "com.adobe.pdf",
  });
}
