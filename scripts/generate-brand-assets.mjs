#!/usr/bin/env node
/**
 * Generate the Lucis FALC brand PNG assets (logo, banner, Expo icons, favicon).
 *
 * Rasterizer: the locally installed Microsoft Edge (Chromium) in headless mode
 * is used to screenshot self-contained offline HTML templates. Fonts are loaded
 * straight from `apps/mobile/assets/fonts/*.ttf` through `file:///` @font-face
 * rules, so zero network requests and zero npm installs are required.
 *
 * Exact command used per asset (dedicated temporary --user-data-dir):
 *   msedge.exe --headless=new --disable-gpu --hide-scrollbars
 *     --force-device-scale-factor=1 --window-size=W,H
 *     --default-background-color=00000000 --allow-file-access-from-files
 *     --virtual-time-budget=5000 --user-data-dir=<tempDir>/profile
 *     --screenshot=<out.png> <file:///.../asset.html>
 *
 * Run from the repository root:
 *   node scripts/generate-brand-assets.mjs
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FONTS_DIR = path.join(ROOT, "apps", "mobile", "assets", "fonts");

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

const PALETTE = {
  alabaster: "#F9F9F6",
  charcoal: "#151918",
  muted: "#272D2B",
  forest: "#15522F",
  paper: "#F4F3EC",
  pink: "#F776BA",
  peach: "#FDBE94",
  violet: "#8F7CF0",
  mint: "#A8E6CF",
};

/* ------------------------------------------------------------------------- */
/* Fonts                                                                     */
/* ------------------------------------------------------------------------- */

function fontUrl(file) {
  return pathToFileURL(path.join(FONTS_DIR, file)).href;
}

const FONT_FACES = `
  @font-face { font-family: 'Newsreader'; src: url('${fontUrl("Newsreader-Regular.ttf")}') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
  @font-face { font-family: 'Newsreader'; src: url('${fontUrl("Newsreader-Medium.ttf")}') format('truetype'); font-weight: 500; font-style: normal; font-display: block; }
  @font-face { font-family: 'Instrument Sans'; src: url('${fontUrl("InstrumentSans-Regular.ttf")}') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
  @font-face { font-family: 'Instrument Sans'; src: url('${fontUrl("InstrumentSans-Medium.ttf")}') format('truetype'); font-weight: 500; font-style: normal; font-display: block; }
  @font-face { font-family: 'Instrument Sans'; src: url('${fontUrl("InstrumentSans-SemiBold.ttf")}') format('truetype'); font-weight: 600; font-style: normal; font-display: block; }
  @font-face { font-family: 'Instrument Sans'; src: url('${fontUrl("InstrumentSans-Bold.ttf")}') format('truetype'); font-weight: 700; font-style: normal; font-display: block; }
  @font-face { font-family: 'IBM Plex Mono'; src: url('${fontUrl("IBMPlexMono-Regular.ttf")}') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
  @font-face { font-family: 'IBM Plex Mono'; src: url('${fontUrl("IBMPlexMono-Medium.ttf")}') format('truetype'); font-weight: 500; font-style: normal; font-display: block; }
  @font-face { font-family: 'IBM Plex Mono'; src: url('${fontUrl("IBMPlexMono-SemiBold.ttf")}') format('truetype'); font-weight: 600; font-style: normal; font-display: block; }
`;

const BASE_RESET = `
  * { box-sizing: border-box; -webkit-font-smoothing: antialiased; text-rendering: geometricPrecision; }
  html, body { margin: 0; padding: 0; overflow: hidden; }
`;

/* ------------------------------------------------------------------------- */
/* Brand primitives                                                          */
/* ------------------------------------------------------------------------- */

/** Folded-document monogram with `F` cutout — identical paths to FalcLogo.tsx and pdf.ts. */
function monogramSvg(color, size, extraStyle = "") {
  return `<svg viewBox="0 0 60 60" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;width:${size}px;height:${size}px;flex:0 0 auto;${extraStyle}"><path d="M17 3H38.5V12.5A4 4 0 0 0 42.5 16.5H52V48A9 9 0 0 1 43 57H17A9 9 0 0 1 8 48V12A9 9 0 0 1 17 3ZM22 21.5A3.5 3.5 0 0 0 18.5 25V45.25A3.25 3.25 0 0 0 25 45.25V39.5H33A3 3 0 0 0 33 33.5H25V27.5H38.5A3 3 0 0 0 38.5 21.5Z" fill="${color}" fill-rule="evenodd"/><path d="M41 3L52 14H42.5A1.5 1.5 0 0 1 41 12.5Z" fill="${color}"/></svg>`;
}

function page({ width, height, background, css, body }) {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>FALC brand asset</title>
<style>
${FONT_FACES}
${BASE_RESET}
  html, body { width: ${width}px; height: ${height}px; background: ${background}; }
${css}
</style>
</head>
<body>
${body}
</body>
</html>`;
}

/* ------------------------------------------------------------------------- */
/* Asset definitions                                                         */
/* ------------------------------------------------------------------------- */

function logoTemplate() {
  return page({
    width: 1024,
    height: 1024,
    background: "transparent",
    css: `
  body { position: relative; }
  .squircle {
    position: absolute; inset: 0; border-radius: 220px; overflow: hidden;
    background:
      radial-gradient(circle at 84% 88%, rgba(247, 118, 186, 0.50) 0%, rgba(247, 118, 186, 0) 42%),
      radial-gradient(circle at 102% 64%, rgba(143, 124, 240, 0.46) 0%, rgba(143, 124, 240, 0) 46%),
      radial-gradient(circle at 60% 104%, rgba(253, 190, 148, 0.40) 0%, rgba(253, 190, 148, 0) 44%),
      radial-gradient(circle at 16% 10%, rgba(249, 249, 246, 0.06) 0%, rgba(249, 249, 246, 0) 38%),
      #151918;
    box-shadow: inset 0 0 0 2px rgba(249, 249, 246, 0.07);
  }
  .center { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
`,
    body: `
  <div class="squircle"></div>
  <div class="center">${monogramSvg(PALETTE.alabaster, 520)}</div>
`,
  });
}

function bannerTemplate() {
  const plus = (color, size, style) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="position:absolute;${style}"><path d="M12 3.5V20.5M3.5 12H20.5" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/></svg>`;

  const check = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" style="flex:0 0 auto"><path d="M3.2 8.4L6.5 11.6L12.8 4.6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  return page({
    width: 1280,
    height: 640,
    background: PALETTE.alabaster,
    css: `
  body { position: relative; font-family: 'Instrument Sans', sans-serif; color: ${PALETTE.charcoal}; }
  .canvas { position: absolute; inset: 0; background:
      radial-gradient(1200px 460px at 92% 100%, rgba(168, 230, 207, 0.12), rgba(168, 230, 207, 0) 70%),
      ${PALETTE.alabaster}; overflow: hidden; }
  .content { position: absolute; left: 72px; top: 58px; width: 660px; }
  .brand-row { display: flex; align-items: center; gap: 6px; }
  .brand-word { font-family: 'Newsreader', serif; font-weight: 500; font-size: 56px; line-height: 1; letter-spacing: -0.045em; color: ${PALETTE.charcoal}; margin-top: -6px; }
  .eyebrow { margin-top: 48px; display: flex; align-items: center; gap: 14px; font-family: 'IBM Plex Mono', monospace; font-weight: 600; font-size: 15px; letter-spacing: 0.175em; color: ${PALETTE.forest}; text-transform: uppercase; }
  .eyebrow-line { display: block; width: 36px; height: 2px; border-radius: 2px; background: ${PALETTE.forest}; }
  .headline { margin-top: 22px; font-family: 'Newsreader', serif; font-weight: 500; font-size: 78px; line-height: 1.035; letter-spacing: -0.028em; color: ${PALETTE.charcoal}; max-width: 665px; }
  .pills { margin-top: 46px; display: flex; align-items: center; gap: 12px; }
  .pill { display: inline-flex; align-items: center; gap: 9px; padding: 11px 18px 11px 16px; border-radius: 999px; border: 1.5px solid rgba(21, 25, 24, 0.14); background: rgba(255, 255, 255, 0.62); font-family: 'IBM Plex Mono', monospace; font-weight: 600; font-size: 13.5px; letter-spacing: 0.11em; color: ${PALETTE.muted}; white-space: nowrap; }
  .pill-dot { width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }

  /* Right side: pastel aura + crosshairs + angled card */
  .aura { position: absolute; right: -90px; top: 22px; width: 650px; height: 600px; border-radius: 50%; filter: blur(52px); opacity: 0.78;
    background:
      radial-gradient(circle at 40% 36%, rgba(247, 118, 186, 0.58) 0%, rgba(247, 118, 186, 0) 42%),
      radial-gradient(circle at 72% 26%, rgba(253, 190, 148, 0.62) 0%, rgba(253, 190, 148, 0) 44%),
      radial-gradient(circle at 66% 72%, rgba(143, 124, 240, 0.55) 0%, rgba(143, 124, 240, 0) 46%),
      radial-gradient(circle at 26% 74%, rgba(168, 230, 207, 0.60) 0%, rgba(168, 230, 207, 0) 44%);
  }
  .card-wrap { position: absolute; right: 64px; top: 94px; width: 402px; transform: rotate(-4.5deg); transform-origin: center; }
  .card { position: relative; width: 402px; background: #FEFEFC; border-radius: 34px; border: 1px solid rgba(21, 25, 24, 0.08); padding: 28px 28px 26px; box-shadow: 0 38px 76px -22px rgba(21, 25, 24, 0.34), 0 14px 28px -10px rgba(21, 25, 24, 0.12); }
  .card-top { display: flex; align-items: center; justify-content: space-between; }
  .card-kicker { font-family: 'IBM Plex Mono', monospace; font-weight: 600; font-size: 11.5px; letter-spacing: 0.18em; color: rgba(39, 45, 43, 0.62); text-transform: uppercase; }
  .crosshair-badge { width: 42px; height: 42px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, ${PALETTE.pink} 0%, ${PALETTE.peach} 52%, ${PALETTE.violet} 100%); box-shadow: 0 6px 14px rgba(143, 124, 240, 0.28); }
  .score-row { margin-top: 16px; display: flex; align-items: center; gap: 13px; }
  .score { font-family: 'Newsreader', serif; font-weight: 500; font-size: 56px; line-height: 0.95; letter-spacing: -0.035em; color: ${PALETTE.charcoal}; white-space: nowrap; }
  .conforme { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px 7px 11px; border-radius: 999px; background: rgba(21, 82, 47, 0.10); color: ${PALETTE.forest}; font-weight: 600; font-size: 16.5px; letter-spacing: -0.005em; white-space: nowrap; }
  .divider { height: 1px; background: rgba(21, 25, 24, 0.10); margin: 20px 0 18px; }
  .steps { display: flex; flex-direction: column; gap: 12px; }
  .step { display: flex; align-items: center; gap: 11px; padding: 12px 13px; border-radius: 16px; background: ${PALETTE.paper}; border: 1px solid rgba(21, 25, 24, 0.06); }
  .step:first-child { background: #FBF4F7; border-color: rgba(247, 118, 186, 0.20); }
  .step-check { width: 27px; height: 27px; border-radius: 9px; flex: 0 0 auto; display: flex; align-items: center; justify-content: center; background: ${PALETTE.forest}; color: ${PALETTE.alabaster}; }
  .step-text { font-family: 'Instrument Sans', sans-serif; font-weight: 500; font-size: 17px; line-height: 1.22; letter-spacing: -0.008em; color: ${PALETTE.charcoal}; }
`,
    body: `
  <div class="canvas">
    <div class="aura"></div>
    ${plus(PALETTE.pink, 26, "left: 706px; top: 78px; transform: rotate(8deg);")}
    ${plus(PALETTE.violet, 22, "left: 1216px; top: 470px; transform: rotate(-6deg);")}
    ${plus(PALETTE.peach, 20, "left: 1204px; top: 98px; transform: rotate(10deg);")}
    ${plus(PALETTE.mint, 18, "left: 692px; top: 512px; transform: rotate(-10deg);")}
    ${plus(PALETTE.charcoal, 14, "left: 1232px; top: 300px; opacity: 0.38;")}

    <div class="content">
      <div class="brand-row">
        ${monogramSvg(PALETTE.charcoal, 44)}
        <span class="brand-word">falc</span>
      </div>
      <div class="eyebrow"><span class="eyebrow-line"></span>FACILE À LIRE ET À COMPRENDRE</div>
      <div class="headline">Chaque courrier mérite d'être compris.</div>
      <div class="pills">
        <span class="pill"><span class="pill-dot" style="background:${PALETTE.pink}"></span>MISTRAL AI</span>
        <span class="pill"><span class="pill-dot" style="background:${PALETTE.peach}"></span>SAS PII LOCAL</span>
        <span class="pill"><span class="pill-dot" style="background:${PALETTE.mint}"></span>ZÉRO STOCKAGE</span>
      </div>
    </div>

    <div class="card-wrap">
      <div class="card">
        <div class="card-top">
          <span class="card-kicker">Audit FALC</span>
          <span class="crosshair-badge">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 4V20M4 12H20" stroke="#FEFEFC" stroke-width="2.6" stroke-linecap="round"/></svg>
          </span>
        </div>
        <div class="score-row">
          <span class="score">100/100</span>
          <span class="conforme">${check}Conforme</span>
        </div>
        <div class="divider"></div>
        <div class="steps">
          <div class="step">
            <span class="step-check">${check}</span>
            <span class="step-text">Rembourser avant le 30/04/2026</span>
          </div>
          <div class="step">
            <span class="step-check">${check}</span>
            <span class="step-text">Demander un délai de paiement</span>
          </div>
        </div>
      </div>
    </div>
  </div>
`,
  });
}

function iconTemplate() {
  return page({
    width: 1024,
    height: 1024,
    background: PALETTE.charcoal,
    css: `
  body { position: relative; background:
      radial-gradient(circle at 86% 88%, rgba(247, 118, 186, 0.46) 0%, rgba(247, 118, 186, 0) 42%),
      radial-gradient(circle at 102% 62%, rgba(143, 124, 240, 0.42) 0%, rgba(143, 124, 240, 0) 46%),
      radial-gradient(circle at 58% 106%, rgba(253, 190, 148, 0.36) 0%, rgba(253, 190, 148, 0) 44%),
      radial-gradient(circle at 16% 8%, rgba(249, 249, 246, 0.05) 0%, rgba(249, 249, 246, 0) 38%),
      #151918; }
  .center { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
`,
    body: `<div class="center">${monogramSvg(PALETTE.alabaster, 520)}</div>`,
  });
}

function adaptiveIconTemplate() {
  return page({
    width: 1024,
    height: 1024,
    background: "transparent",
    css: `
  body { position: relative; }
  .center { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
`,
    body: `<div class="center">${monogramSvg(PALETTE.alabaster, 460)}</div>`,
  });
}

function splashIconTemplate() {
  return page({
    width: 1024,
    height: 1024,
    background: PALETTE.alabaster,
    css: `
  body { position: relative; background:
      radial-gradient(circle at 50% 44%, rgba(168, 230, 207, 0.16) 0%, rgba(168, 230, 207, 0) 36%),
      ${PALETTE.alabaster}; }
  .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; transform: translateY(-10px); }
  .word { font-family: 'Newsreader', serif; font-weight: 500; font-size: 236px; line-height: 0.9; letter-spacing: -0.045em; color: ${PALETTE.charcoal}; margin-top: 22px; }
`,
    body: `
  <div class="center">
    ${monogramSvg(PALETTE.charcoal, 336)}
    <div class="word">falc</div>
  </div>
`,
  });
}

function faviconTemplate(scale = 1) {
  const px = 64 * scale;
  return page({
    width: px,
    height: px,
    background: "transparent",
    css: `
  body { position: relative; background: transparent; }
  .tile { position: absolute; left: 0; top: 0; width: 64px; height: 64px; border-radius: 14px; background:
      radial-gradient(circle at 86% 88%, rgba(247, 118, 186, 0.42) 0%, rgba(247, 118, 186, 0) 46%),
      radial-gradient(circle at 100% 60%, rgba(143, 124, 240, 0.36) 0%, rgba(143, 124, 240, 0) 48%),
      ${PALETTE.charcoal}; display: flex; align-items: center; justify-content: center; transform: scale(${scale}); transform-origin: top left; }
`,
    body: `<div class="tile">${monogramSvg(PALETTE.alabaster, 40)}</div>`,
  });
}

/* ------------------------------------------------------------------------- */
/* PNG helpers (pure Node, no dependencies)                                  */
/* ------------------------------------------------------------------------- */

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngInfo(file) {
  const buf = fs.readFileSync(file);
  if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`${file} is not a PNG file`);
  }
  return {
    buf,
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
    bytes: buf.length,
  };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

/** Decode an 8-bit RGB/RGBA, non-interlaced PNG into { width, height, data: RGBA }. */
function decodeRgbaPng(file) {
  const { buf, width, height, bitDepth, colorType } = pngInfo(file);
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format for ${file}: bitDepth=${bitDepth} colorType=${colorType}`);
  }
  let offset = 8;
  const idat = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    if (type === "IDAT") idat.push(buf.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const scanlines = Buffer.alloc(height * stride);
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? scanlines[y * stride + x - bpp] : 0;
      const b = y > 0 ? scanlines[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? scanlines[(y - 1) * stride + x - bpp] : 0;
      let value = raw[src++];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) {
        throw new Error(`Unsupported PNG filter ${filter}`);
      }
      scanlines[y * stride + x] = value & 0xff;
    }
  }
  if (bpp === 4) return { width, height, data: scanlines };
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += 3) {
    data[i * 4] = scanlines[j];
    data[i * 4 + 1] = scanlines[j + 1];
    data[i * 4 + 2] = scanlines[j + 2];
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

function pixelAt(image, x, y) {
  const i = (y * image.width + x) * 4;
  return [image.data[i], image.data[i + 1], image.data[i + 2], image.data[i + 3]];
}

function encodeRgbaPng(image) {
  const { width, height, data } = image;
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Box-downsample an RGBA image by an integer factor (premultiplied alpha). */
function downsampleBox(image, factor) {
  const width = image.width / factor;
  const height = image.height / factor;
  const out = Buffer.alloc(width * height * 4);
  const samples = factor * factor;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const i = ((y * factor + dy) * image.width + (x * factor + dx)) * 4;
          const alpha = image.data[i + 3];
          sr += image.data[i] * alpha;
          sg += image.data[i + 1] * alpha;
          sb += image.data[i + 2] * alpha;
          sa += alpha;
        }
      }
      const o = (y * width + x) * 4;
      out[o] = sa > 0 ? Math.round(sr / sa) : 0;
      out[o + 1] = sa > 0 ? Math.round(sg / sa) : 0;
      out[o + 2] = sa > 0 ? Math.round(sb / sa) : 0;
      out[o + 3] = Math.round(sa / samples);
    }
  }
  return { width, height, data: out };
}

/* ------------------------------------------------------------------------- */
/* Edge headless rasterization                                               */
/* ------------------------------------------------------------------------- */

function resolveEdge() {
  for (const candidate of EDGE_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Microsoft Edge not found. Set EDGE_PATH or install Edge. Tried:\n  ${EDGE_CANDIDATES.join("\n  ")}`,
  );
}

function screenshot(edge, url, outFile, width, height, profileDir) {
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--window-size=${width},${height}`,
    "--default-background-color=00000000",
    "--allow-file-access-from-files",
    "--virtual-time-budget=5000",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-features=Translate,MediaRouter,OptimizationHints",
    `--user-data-dir=${profileDir}`,
    `--screenshot=${outFile}`,
    url,
  ];
  const result = spawnSync(edge, args, { encoding: "utf8", timeout: 90_000 });
  if (result.error) throw result.error;
  if (!fs.existsSync(outFile)) {
    throw new Error(
      `Edge did not produce ${outFile} (status ${result.status}).\n${result.stderr ?? ""}`,
    );
  }
}

/* ------------------------------------------------------------------------- */
/* Main                                                                      */
/* ------------------------------------------------------------------------- */

const ASSETS = [
  {
    key: "logo",
    out: ".github/assets/logo.png",
    width: 1024,
    height: 1024,
    template: logoTemplate,
    checks: [
      { name: "corner alpha=0", pixel: [0, 0], alpha: 0 },
      { name: "center opaque", pixel: [512, 512], alpha: 255 },
    ],
  },
  {
    key: "banner",
    out: ".github/assets/banner.png",
    width: 1280,
    height: 640,
    template: bannerTemplate,
    checks: [
      { name: "corner opaque", pixel: [0, 0], alpha: 255 },
      { name: "center opaque", pixel: [640, 320], alpha: 255 },
    ],
  },
  {
    key: "icon",
    out: "apps/mobile/assets/icon.png",
    width: 1024,
    height: 1024,
    template: iconTemplate,
    checks: [
      { name: "top-left opaque", pixel: [0, 0], alpha: 255 },
      { name: "top-right opaque", pixel: [1023, 0], alpha: 255 },
      { name: "bottom-left opaque", pixel: [0, 1023], alpha: 255 },
      { name: "bottom-right opaque", pixel: [1023, 1023], alpha: 255 },
    ],
  },
  {
    key: "adaptive-icon",
    out: "apps/mobile/assets/adaptive-icon.png",
    width: 1024,
    height: 1024,
    template: adaptiveIconTemplate,
    checks: [
      { name: "corner alpha=0", pixel: [0, 0], alpha: 0 },
      { name: "center opaque", pixel: [512, 512], alpha: 255 },
      { name: "F cutout alpha=0", pixel: [449, 562], alpha: 0 },
      { name: "fold flap opaque", pixel: [623, 366], alpha: 255 },
      { name: "fold crease alpha=0", pixel: [642, 399], alpha: 0 },
    ],
  },
  {
    key: "splash-icon",
    out: "apps/mobile/assets/splash-icon.png",
    width: 1024,
    height: 1024,
    template: splashIconTemplate,
    checks: [
      { name: "corner opaque", pixel: [0, 0], alpha: 255 },
      { name: "center opaque", pixel: [512, 512], alpha: 255 },
    ],
  },
  {
    key: "favicon",
    out: "apps/mobile/assets/favicon.png",
    width: 64,
    height: 64,
    template: () => faviconTemplate(1),
    checks: [
      { name: "corner alpha=0", pixel: [0, 0], alpha: 0 },
      { name: "center opaque", pixel: [32, 32], alpha: 255 },
    ],
  },
];

function generateAsset(edge, tempDir, profileDir, asset) {
  const htmlFile = path.join(tempDir, `${asset.key}.html`);
  const shotFile = path.join(tempDir, `${asset.key}.png`);
  fs.writeFileSync(htmlFile, asset.template(), "utf8");
  const url = pathToFileURL(htmlFile).href;

  screenshot(edge, url, shotFile, asset.width, asset.height, profileDir);

  let info = pngInfo(shotFile);
  if (info.width !== asset.width || info.height !== asset.height) {
    if (asset.key === "favicon" && asset.width === 64) {
      // Fallback for Edge builds enforcing a minimum OS window size: render a
      // 4x (256x256) tile and box-downsample cleanly to 64x64 in pure Node.
      const bigHtml = path.join(tempDir, "favicon@4x.html");
      const bigShot = path.join(tempDir, "favicon@4x.png");
      fs.writeFileSync(bigHtml, faviconTemplate(4), "utf8");
      screenshot(edge, pathToFileURL(bigHtml).href, bigShot, 256, 256, profileDir);
      const big = pngInfo(bigShot);
      if (big.width !== 256 || big.height !== 256) {
        throw new Error(`favicon@4x rendered as ${big.width}x${big.height}, expected 256x256`);
      }
      const small = downsampleBox(decodeRgbaPng(bigShot), 4);
      fs.writeFileSync(shotFile, encodeRgbaPng(small));
      info = pngInfo(shotFile);
    }
    if (info.width !== asset.width || info.height !== asset.height) {
      throw new Error(
        `${asset.key}: rendered ${info.width}x${info.height}, expected ${asset.width}x${asset.height}`,
      );
    }
  }

  const destination = path.join(ROOT, asset.out);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(shotFile, destination);
}

function main() {
  const edge = resolveEdge();
  const stamp = `${process.pid}-${Date.now()}`;
  const tempDir = path.join(os.tmpdir(), `falc-brand-assets-${stamp}`);
  const profileDir = path.join(tempDir, "edge-profile");
  fs.mkdirSync(profileDir, { recursive: true });

  console.log(`Rasterizer: ${edge}`);
  try {
    for (const asset of ASSETS) {
      generateAsset(edge, tempDir, profileDir, asset);
    }
  } finally {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
        break;
      } catch {
        // Edge can briefly hold a lock on its profile directory on Windows.
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
      }
    }
  }

  console.log("\nGenerated brand assets:");
  let failed = false;
  for (const asset of ASSETS) {
    const destination = path.join(ROOT, asset.out);
    const info = pngInfo(destination);
    const okDims = info.width === asset.width && info.height === asset.height;
    const image = decodeRgbaPng(destination);
    const checkResults = asset.checks.map((check) => {
      const [r, g, b, a] = pixelAt(image, check.pixel[0], check.pixel[1]);
      const pass = check.alpha === undefined || a === check.alpha;
      return { ...check, rgba: [r, g, b, a], pass };
    });
    const okChecks = checkResults.every((c) => c.pass);
    if (!okDims || !okChecks) failed = true;
    const checkSummary = checkResults
      .map((c) => `${c.pass ? "OK" : "FAIL"} ${c.name} rgba(${c.rgba.join(",")})`)
      .join("; ");
    console.log(
      `  ${okDims && okChecks ? "OK  " : "FAIL"} ${asset.out.padEnd(36)} ${info.width}x${info.height} bitDepth=${info.bitDepth} colorType=${info.colorType} bytes=${info.bytes} | ${checkSummary}`,
    );
  }
  if (failed) {
    process.exitCode = 1;
    throw new Error("One or more generated assets failed verification");
  }
}

main();
