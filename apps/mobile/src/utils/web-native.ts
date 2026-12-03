/**
 * Browser-native baseline for the Expo web build.
 *
 * Everything here is guarded by `typeof document`, so importing and calling it
 * from Node (unit tests) or from a native runtime is a harmless no-op.
 */

const STYLE_ID = "falc-mobile-native";

const NATIVE_BASELINE_CSS = `
html {
  -webkit-tap-highlight-color: transparent;
  -webkit-text-size-adjust: 100%;
}
html,
body {
  overscroll-behavior: none;
}
button,
a,
[role="button"],
[role="tab"],
[role="checkbox"],
[role="switch"] {
  touch-action: manipulation;
}
button,
[role="button"],
[role="tab"] {
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
}
@media (hover: hover) and (pointer: fine) {
  a:hover,
  button:hover,
  [role="button"]:hover,
  [role="tab"]:hover {
    cursor: pointer;
    opacity: 0.92;
  }
}
`;

function upsertMeta(name: string, content: string): void {
  const head = document.head;
  if (!head) {
    return;
  }
  let meta = head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", name);
    head.appendChild(meta);
  }
  meta.setAttribute("content", content);
}

function ensureViewportFitCover(): void {
  const head = document.head;
  if (!head) {
    return;
  }
  let viewport = head.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!viewport) {
    viewport = document.createElement("meta");
    viewport.setAttribute("name", "viewport");
    viewport.setAttribute(
      "content",
      "width=device-width, initial-scale=1, viewport-fit=cover",
    );
    head.appendChild(viewport);
    return;
  }

  const tokens = (viewport.getAttribute("content") ?? "")
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)
    .filter(
      (token) =>
        !/^(?:user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0+)?)$/i.test(
          token,
        ),
    );
  if (!tokens.some((token) => /^viewport-fit\s*=\s*cover$/i.test(token))) {
    tokens.push("viewport-fit=cover");
  }
  viewport.setAttribute("content", tokens.join(", "));
}

/**
 * Injects the mobile-web baseline once and keeps the viewport safe-area ready.
 * User zoom is never disabled.
 */
export function installWebNativeBaseline(): void {
  if (typeof document === "undefined") {
    return;
  }
  const head = document.head;
  if (!head) {
    return;
  }

  let style = head.querySelector<HTMLStyleElement>(`style#${STYLE_ID}`);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    head.appendChild(style);
  }
  if (style.textContent !== NATIVE_BASELINE_CSS) {
    style.textContent = NATIVE_BASELINE_CSS;
  }

  ensureViewportFitCover();
}

/** Keeps the browser chrome colour in sync with the active app theme. */
export function syncWebThemeColor(color: string, isDark: boolean): void {
  if (typeof document === "undefined") {
    return;
  }
  upsertMeta("theme-color", color);
  upsertMeta("color-scheme", isDark ? "dark" : "light");
}
