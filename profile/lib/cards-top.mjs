import path from 'node:path';
import sharp from 'sharp';
import { renderIcon } from './icons.mjs';
import { textToPixelMatrix } from './pixel-font.mjs';
import {
  buildCardSvg,
  buildStaggerCss,
  esc,
  mulberry32,
  shortHash,
  wrapText,
} from './svg.mjs';

function mapBrightnessToShade(val, isDark) {
  // Pure black outer background stays empty (shade 0)
  if (val <= 10) return 0;
  const norm = Math.min(1, Math.max(0, (val - 10) / 245));
  if (isDark) {
    // Dark mode: brighter skin -> brighter cyan, darker hoodie -> deep indigo
    const idx = Math.round(1 + Math.pow(norm, 0.78) * 5);
    return Math.min(6, Math.max(1, idx));
  }
  // Light mode: dark hair/glasses/hoodie -> deep indigo, bright skin -> bright cyan
  const inv = 1 - Math.pow(norm, 0.8);
  const idx = Math.round(1 + inv * 5);
  return Math.min(6, Math.max(1, idx));
}

export async function renderHeader(config, theme, isDark, rootDir) {
  const width = 1280;
  const height = 420;

  const avatarPath = path.resolve(rootDir, config.avatar);
  const gridDim = 108;
  const { data } = await sharp(avatarPath)
    .resize(gridDim, gridDim, {
      fit: config.avatarCrop === 'full' ? 'contain' : 'cover',
      background: { r: 0, g: 0, b: 0, alpha: 1 },
      kernel: 'lanczos3',
    })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const portraitRects = [];
  const pX0 = 42;
  const pY0 = 41;
  const pPitch = 3.12;
  const pSize = 2.45;

  for (let r = 0; r < gridDim; r++) {
    for (let c = 0; c < gridDim; c++) {
      const val = data[r * gridDim + c];
      const shadeIdx = mapBrightnessToShade(val, isDark);
      if (shadeIdx === 0) continue;
      const fill = theme.portrait[shadeIdx];
      const step = Math.min(23, Math.floor(((r + c) / (2 * gridDim - 2)) * 24));
      const x = (pX0 + c * pPitch).toFixed(1);
      const y = (pY0 + r * pPitch).toFixed(1);
      portraitRects.push(
        `<rect class="p${step}" x="${x}" y="${y}" width="${pSize}" height="${pSize}" rx="0.6" fill="${fill}"/>`
      );
    }
  }

  // Name matrix (5x7 pixel font embedded inside a 35x11 contribution-style grid)
  const nameMatrix = textToPixelMatrix(config.shortName);
  const nameRows = nameMatrix.length;
  const nameCols = nameMatrix[0].length;
  const padX = 3;
  const padY = 2;
  const gridCols = nameCols + padX * 2;
  const gridRows = nameRows + padY * 2;
  const cellPitch = 21.5;
  const cellSize = 17.5;
  const nX0 = 432;
  const nY0 = 42;

  const rng = mulberry32(42019);
  const bgSquares = [];
  const nameSquares = [];
  const sweepRects = [];

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const x = (nX0 + c * cellPitch).toFixed(1);
      const y = (nY0 + r * cellPitch).toFixed(1);
      const inNameRow = r >= padY && r < padY + nameRows;
      const inNameCol = c >= padX && c < padX + nameCols;
      const isNameCell = inNameRow && inNameCol && nameMatrix[r - padY][c - padX];

      const randLevel = rng() < 0.55 ? 0 : rng() < 0.72 ? 1 : 2;
      const bgFill = theme.squares[randLevel];
      const bgOpacity = randLevel === 0 ? '0.65' : isDark ? '0.35' : '0.20';
      bgSquares.push(
        `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${bgFill}" opacity="${bgOpacity}"/>`
      );

      if (isNameCell) {
        const accentFill = theme.accent3;
        const step = Math.min(23, Math.floor((c / Math.max(1, gridCols - 1)) * 24));
        nameSquares.push(
          `<rect class="n${step}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${accentFill}"/>`
        );
        sweepRects.push(
          `<rect class="sw${step}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="#FFFFFF"/>`
        );
      }
    }
  }

  const roleLines = wrapText(config.role, 64);
  const roleSvg = roleLines
    .map(
      (line, idx) =>
        `<text x="434" y="${312 + idx * 24}" font-size="15.5" font-weight="400" fill="${theme.text}">${esc(line)}</text>`
    )
    .join('\n  ');

  const locationY = 312 + roleLines.length * 24 + 14;
  const locationSvg = `
  <g transform="translate(434, ${locationY - 13})">
    <rect x="0" y="0" width="14" height="14" rx="3" fill="${theme.accent1}" opacity="0.22"/>
    <rect x="4" y="4" width="6" height="6" rx="1.5" fill="${theme.accent1}"/>
  </g>
  <text x="458" y="${locationY}" font-size="14" font-weight="400" fill="${theme.secondary}">${esc(config.location)}</text>`;

  // Sweep highlight across lit name squares after build finishes
  const sweepCss = Array.from({ length: 24 }, (_, i) => {
    const t = 28 + (i / 23) * 14;
    return `
@keyframes swAnim${i} {
  0%, ${(t - 2).toFixed(1)}% { opacity: 0; }
  ${t.toFixed(1)}% { opacity: 0.45; }
  ${(t + 4).toFixed(1)}%, 100% { opacity: 0; }
}
.sw${i} {
  opacity: 0;
  animation: swAnim${i} 12s ease-in-out infinite;
}`;
  }).join('\n');

  const css = `
    ${buildStaggerCss({ prefix: 'p', steps: 24, holdPct: 60, clearPct: 66, buildWindowPct: 26, minOpacity: 0.08, minScale: 0.35 })}
    ${buildStaggerCss({ prefix: 'n', steps: 24, holdPct: 60, clearPct: 66, buildWindowPct: 28, minOpacity: 0.0, minScale: 0.25 })}
    ${sweepCss}
  `;

  const body = `
  <!-- Portrait fine-dot grid -->
  <rect x="40" y="39" width="340" height="340" rx="10" fill="${theme.squares[0]}" opacity="0.22"/>
  <g>
    ${portraitRects.join('\n    ')}
  </g>
  <!-- Name contribution matrix -->
  <g>
    ${bgSquares.join('\n    ')}
    ${nameSquares.join('\n    ')}
    ${sweepRects.join('\n    ')}
  </g>
  <!-- Role & Location -->
  ${roleSvg}
  ${locationSvg}
  `;

  return buildCardSvg({
    width,
    height,
    title: `${config.shortName} — ${config.username} GitHub Profile Header`,
    theme,
    css,
    fontText: `${config.role} ${config.location}`,
    body,
  });
}

export async function renderAbout(config, theme) {
  const width = 1280;
  const commits = config.about;
  const rowHeight = 46;
  const startY = 82;
  const height = startY + commits.length * rowHeight + 24;

  const lineTop = startY - 6;
  const lineBottom = startY + (commits.length - 1) * rowHeight;
  const lineLen = lineBottom - lineTop;

  const rowsSvg = [];
  const allText = ['git log --graph --oneline', '(HEAD -> main)'];

  commits.forEach((item, idx) => {
    const hash = shortHash(item.message);
    const y = startY + idx * rowHeight;
    const isHead = idx === 0;
    const nodeColor = isHead ? theme.accent1 : theme.accent2;
    allText.push(hash, item.message);

    const headBadge = isHead
      ? `<rect x="134" y="${y - 16}" width="128" height="22" rx="6" fill="${theme.accent2}" opacity="0.16" stroke="${theme.accent1}" stroke-width="1"/>
         <text x="144" y="${y - 1}" font-size="12.5" font-weight="700" fill="${theme.accent1}">(HEAD -&gt; main)</text>`
      : '';
    const msgX = isHead ? 276 : 134;

    rowsSvg.push(`
    <g class="c${idx}">
      <rect x="49" y="${y - 11}" width="12" height="12" rx="3" fill="${nodeColor}"/>
      <text x="74" y="${y}" font-size="13.5" font-weight="700" fill="${theme.accent1}">${hash}</text>
      ${headBadge}
      <text x="${msgX}" y="${y}" font-size="14.5" font-weight="400" fill="${theme.text}">${esc(item.message)}</text>
    </g>`);
  });

  const css = `
    @keyframes branchDraw {
      0%, 60% { stroke-dashoffset: 0; opacity: 1; }
      65%, 67% { stroke-dashoffset: ${lineLen}; opacity: 0.2; }
      92%, 100% { stroke-dashoffset: 0; opacity: 1; }
    }
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: branchDraw 12s ease-in-out infinite;
    }
    ${buildStaggerCss({
      prefix: 'c',
      steps: commits.length,
      holdPct: 60,
      clearPct: 66,
      buildWindowPct: 26,
      minOpacity: 0.05,
      useScale: false,
    })}
  `;

  const body = `
  <text x="42" y="42" font-size="13.5" font-weight="700" fill="${theme.secondary}">$ git log --graph --oneline</text>
  <rect x="1202" y="28" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
  <rect x="1216" y="28" width="10" height="10" rx="2" fill="${theme.squares[3]}"/>
  <rect x="1230" y="28" width="10" height="10" rx="2" fill="${theme.squares[4]}"/>
  <line class="branch-line" x1="55" y1="${lineTop}" x2="55" y2="${lineBottom}" stroke="${theme.accent2}" stroke-width="2.5" stroke-linecap="round"/>
  ${rowsSvg.join('\n  ')}
  `;

  return buildCardSvg({
    width,
    height,
    title: 'About — git log',
    theme,
    css,
    fontText: allText.join(' '),
    body,
  });
}

export async function renderStack(config, theme) {
  const width = 1280;
  const cols = 8;
  const rows = Math.ceil(config.stack.length / cols);
  const tileW = 136;
  const tileH = 92;
  const gapX = 16;
  const gapY = 16;
  const startX = 40;
  const startY = 72;
  const height = startY + rows * tileH + (rows - 1) * gapY + 32;

  const tiles = [];
  const allText = ['Stack', '16 tools'];

  config.stack.forEach((tool, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tileW + gapX);
    const y = startY + r * (tileH + gapY);
    const accent = theme.squares[2 + ((idx + r) % 3)];
    allText.push(tool.name);

    const icon = renderIcon(tool.slug, {
      x: x + tileW / 2 - 15,
      y: y + 18,
      size: 30,
      color: theme.text,
    });

    tiles.push(`
    <g class="t${idx}">
      <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <rect x="${x + tileW - 16}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${accent}"/>
      ${icon}
      <text x="${x + tileW / 2}" y="${y + 73}" text-anchor="middle" font-size="12.5" font-weight="600" fill="${theme.text}">${esc(tool.name)}</text>
    </g>`);
  });

  // Flip-in animation per tile (scaleX)
  const flipCss = config.stack
    .map((_, i) => {
      const frac = config.stack.length === 1 ? 0 : i / (config.stack.length - 1);
      const start = 66 + frac * 22;
      const mid = Math.min(start + 3.5, 96);
      const end = Math.min(start + 6, 98.5);
      return `
@keyframes flip${i} {
  0%, 60% { opacity: 1; transform: scaleX(1); }
  65%, ${start.toFixed(1)}% { opacity: 0.1; transform: scaleX(0.08); }
  ${mid.toFixed(1)}% { opacity: 1; transform: scaleX(1.04); }
  ${end.toFixed(1)}%, 100% { opacity: 1; transform: scaleX(1); }
}
.t${i} {
  transform-box: fill-box;
  transform-origin: center;
  animation: flip${i} 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}`;
    })
    .join('\n');

  const body = `
  <text x="40" y="44" font-size="16" font-weight="700" fill="${theme.text}">Stack</text>
  <text x="1240" y="44" text-anchor="end" font-size="12.5" font-weight="400" fill="${theme.secondary}">${config.stack.length} tools</text>
  ${tiles.join('\n  ')}
  `;

  return buildCardSvg({
    width,
    height,
    title: 'Tech Stack',
    theme,
    css: flipCss,
    fontText: allText.join(' '),
    body,
  });
}
