import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const fontDir = path.join(rootDir, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

let font400Buf = null;
let font700Buf = null;

async function loadFontBuffers() {
  if (!font400Buf) {
    font400Buf = await fs.readFile(path.join(fontDir, 'jetbrains-mono-latin-400-normal.woff2'));
  }
  if (!font700Buf) {
    font700Buf = await fs.readFile(path.join(fontDir, 'jetbrains-mono-latin-700-normal.woff2'));
  }
  return { font400Buf, font700Buf };
}

export function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Wraps long text into lines of maxChars without breaking words.
 */
export function wrapText(text, maxChars) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates CSS rules for a 12-second loop whose resting state (0% and 100%,
 * plus prefers-reduced-motion) is the completed card:
 *   0% -> holdEnd%: finished & readable
 *   holdEnd% -> clearEnd%: smooth clear
 *   clearEnd% -> buildEnd%: staggered pop-in
 *   buildEnd% -> 100%: finished & readable
 */
export function buildStaggerCss({
  prefix = 's',
  steps = 20,
  duration = 12,
  holdPct = 60,
  clearPct = 66,
  buildWindowPct = 28,
  minOpacity = 0.08,
  minScale = 0.3,
  useScale = true,
}) {
  const rules = [];
  for (let i = 0; i < steps; i++) {
    const frac = steps === 1 ? 0 : i / (steps - 1);
    const start = clearPct + frac * (buildWindowPct - 6);
    const peak = Math.min(start + 4.2, 97);
    const settle = Math.min(start + 7, 98.5);
    const name = `${prefix}Anim${i}`;

    const scaleClear = useScale ? `transform: scale(${minScale});` : '';
    const scalePeak = useScale ? `transform: scale(1.06);` : '';
    const scaleFull = useScale ? `transform: scale(1);` : '';

    rules.push(`
@keyframes ${name} {
  0%, ${holdPct.toFixed(1)}% { opacity: 1; ${scaleFull} }
  ${clearPct.toFixed(1)}%, ${start.toFixed(1)}% { opacity: ${minOpacity}; ${scaleClear} }
  ${peak.toFixed(1)}% { opacity: 1; ${scalePeak} }
  ${settle.toFixed(1)}%, 100% { opacity: 1; ${scaleFull} }
}
.${prefix}${i} {
  ${useScale ? 'transform-box: fill-box; transform-origin: center;' : ''}
  animation: ${name} ${duration}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}`);
  }
  return rules.join('\n');
}

export async function buildSubsetFontCss(textContent) {
  const uniqueChars = Array.from(new Set((textContent + ' 0123456789.%-+->').split(''))).join('');
  const { font400Buf: f4, font700Buf: f7 } = await loadFontBuffers();
  const [sub400, sub700] = await Promise.all([
    subsetFont(f4, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(f7, uniqueChars, { targetFormat: 'woff2' }),
  ]);

  return `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${Buffer.from(sub400).toString('base64')}') format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url('data:font/woff2;base64,${Buffer.from(sub700).toString('base64')}') format('woff2');
}`;
}

/**
 * Builds a complete, standalone, GitHub-safe SVG card.
 */
export async function buildCardSvg({
  width,
  height,
  title,
  theme,
  css = '',
  fontText = '',
  defs = '',
  body,
}) {
  const fontCss = await buildSubsetFontCss(fontText);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <defs>
    ${defs}
    <style>
      ${fontCss}
      text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
      ${css}
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation: none !important;
          transition: none !important;
        }
      }
    </style>
  </defs>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}
