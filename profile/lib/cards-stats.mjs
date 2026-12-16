import { buildCardSvg, buildStaggerCss, esc } from './svg.mjs';

function sampleBadge(theme, xRight, y) {
  return `
  <g>
    <rect x="${xRight - 102}" y="${y}" width="102" height="22" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="${xRight - 51}" y="${y + 15}" text-anchor="middle" font-size="11" font-weight="400" fill="${theme.secondary}">Sample data</text>
  </g>`;
}

export async function renderStats(stats, isSample, theme) {
  const width = 630;
  const height = 350;

  const items = [
    { label: 'Commits', value: stats.commits },
    { label: 'PRs', value: stats.prs },
    { label: 'Issues', value: stats.issues },
    { label: 'Stars', value: stats.stars },
    { label: 'Repos', value: stats.repos },
  ];

  const maxBlocks = 9;
  const maxLog = Math.max(1, ...items.map((i) => Math.log10(i.value + 1)));
  const colW = 86;
  const gapX = 24;
  const startX = 48;
  const baseY = 294;
  const blockSize = 18;
  const blockGap = 4;
  const stepY = blockSize + blockGap;

  const blocksSvg = [];
  const labelsSvg = [];
  const allText = ['Stats', 'Sample data'];

  items.forEach((item, colIdx) => {
    const cx = startX + colIdx * (colW + gapX) + colW / 2;
    const bx = cx - blockSize / 2;
    const logRatio = Math.log10(item.value + 1) / maxLog;
    const count = item.value === 0 ? 1 : Math.max(2, Math.round(logRatio * maxBlocks));

    allText.push(item.label, String(item.value));

    for (let b = 0; b < count; b++) {
      const by = baseY - (b + 1) * stepY;
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.9));
      const fill = theme.squares[shadeIdx];
      const step = Math.min(23, colIdx * 3 + b);
      blocksSvg.push(
        `<rect class="b${step}" x="${bx}" y="${by}" width="${blockSize}" height="${blockSize}" rx="4" fill="${fill}"/>`
      );
    }

    const topY = baseY - count * stepY - 10;
    labelsSvg.push(`
    <text class="v${colIdx}" x="${cx}" y="${topY}" text-anchor="middle" font-size="14" font-weight="700" fill="${theme.text}">${item.value}</text>
    <text x="${cx}" y="${baseY + 24}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.secondary}">${item.label}</text>`);
  });

  // Drop-in block keyframes
  const dropCss = Array.from({ length: 24 }, (_, i) => {
    const start = 65 + (i / 23) * 23;
    const mid = Math.min(start + 3.5, 96);
    const end = Math.min(start + 6, 98.5);
    return `
@keyframes drop${i} {
  0%, 60% { opacity: 1; transform: translateY(0); }
  64%, ${start.toFixed(1)}% { opacity: 0; transform: translateY(-16px); }
  ${mid.toFixed(1)}% { opacity: 1; transform: translateY(2px); }
  ${end.toFixed(1)}%, 100% { opacity: 1; transform: translateY(0); }
}
.b${i} { animation: drop${i} 12s cubic-bezier(0.22, 1, 0.36, 1) infinite; }`;
  }).join('\n');

  const valCss = buildStaggerCss({
    prefix: 'v',
    steps: items.length,
    holdPct: 60,
    clearPct: 65,
    buildWindowPct: 27,
    minOpacity: 0.05,
    useScale: false,
  });

  const body = `
  <text x="32" y="42" font-size="16" font-weight="700" fill="${theme.text}">Stats</text>
  ${isSample ? sampleBadge(theme, 598, 25) : ''}
  ${blocksSvg.join('\n  ')}
  ${labelsSvg.join('\n  ')}
  `;

  return buildCardSvg({
    width,
    height,
    title: 'GitHub Stats',
    theme,
    css: `${dropCss}\n${valCss}`,
    fontText: allText.join(' '),
    body,
  });
}

export async function renderLanguages(languages, isSample, theme) {
  const width = 630;
  const height = 350;

  const paletteList = [
    theme.accent1,
    theme.accent2,
    theme.accent3,
    '#5B8FF9',
    '#6ED6E8',
    theme.squares[1],
  ];

  const top = languages.slice(0, 5);
  const restPct = Math.max(0, 100 - top.reduce((s, l) => s + l.percent, 0));
  const entries = top.map((l, idx) => ({
    name: l.name,
    percent: l.percent,
    color: paletteList[idx % paletteList.length],
  }));
  if (restPct > 0.5) {
    entries.push({ name: 'Other', percent: restPct, color: paletteList[5] });
  }

  // Allocate exact 100 squares across entries
  const counts = entries.map((e) => Math.floor(e.percent));
  let remainder = 100 - counts.reduce((s, c) => s + c, 0);
  const fracOrder = entries
    .map((e, i) => ({ i, frac: e.percent - Math.floor(e.percent) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder; k++) {
    counts[fracOrder[k % fracOrder.length].i]++;
  }

  const cellColors = [];
  entries.forEach((e, idx) => {
    for (let c = 0; c < counts[idx]; c++) cellColors.push(e.color);
  });
  while (cellColors.length < 100) cellColors.push(theme.squares[0]);

  const gX = 36;
  const gY = 74;
  const sqSize = 20;
  const sqGap = 4;
  const pitch = sqSize + sqGap;

  const gridSquares = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gX + c * pitch;
    const y = gY + r * pitch;
    const step = Math.min(24, Math.floor((i / 99) * 25));
    gridSquares.push(
      `<rect class="l${step}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="4" fill="${cellColors[i]}"/>`
    );
  }

  const allText = ['Languages', '1% per square', 'Sample data'];
  const legendSvg = entries
    .map((e, idx) => {
      const ly = 96 + idx * 38;
      const pctStr = `${e.percent.toFixed(1)}%`;
      allText.push(e.name, pctStr);
      return `
      <g>
        <rect x="314" y="${ly - 13}" width="14" height="14" rx="3.5" fill="${e.color}"/>
        <text x="338" y="${ly - 1}" font-size="14" font-weight="600" fill="${theme.text}">${esc(e.name)}</text>
        <text x="594" y="${ly - 1}" text-anchor="end" font-size="13.5" font-weight="400" fill="${theme.secondary}">${pctStr}</text>
      </g>`;
    })
    .join('\n  ');

  const css = buildStaggerCss({
    prefix: 'l',
    steps: 25,
    holdPct: 60,
    clearPct: 66,
    buildWindowPct: 28,
    minOpacity: 0.08,
    minScale: 0.3,
  });

  const body = `
  <text x="32" y="42" font-size="16" font-weight="700" fill="${theme.text}">Languages</text>
  <text x="36" y="330" font-size="11.5" font-weight="400" fill="${theme.secondary}">100 squares · 1 square = 1%</text>
  ${isSample ? sampleBadge(theme, 598, 25) : ''}
  ${gridSquares.join('\n  ')}
  ${legendSvg}
  `;

  return buildCardSvg({
    width,
    height,
    title: 'Top Languages',
    theme,
    css,
    fontText: allText.join(' '),
    body,
  });
}

function computeStreaks(days) {
  let longest = { length: 0, start: null, end: null, indices: new Set() };
  let curLen = 0;
  let curStart = null;
  let curIndices = [];

  days.forEach((d, idx) => {
    if (d.contributionCount > 0) {
      if (curLen === 0) {
        curStart = d.date;
        curIndices = [];
      }
      curLen++;
      curIndices.push(idx);
      if (curLen > longest.length) {
        longest = {
          length: curLen,
          start: curStart,
          end: d.date,
          indices: new Set(curIndices),
        };
      }
    } else {
      curLen = 0;
      curStart = null;
      curIndices = [];
    }
  });

  // Current streak (allowing today to be 0 if day isn't over yet)
  let currentLen = 0;
  let currentEnd = null;
  let currentStart = null;
  let pos = days.length - 1;
  if (pos >= 0 && days[pos].contributionCount === 0) pos--;
  while (pos >= 0 && days[pos].contributionCount > 0) {
    if (!currentEnd) currentEnd = days[pos].date;
    currentStart = days[pos].date;
    currentLen++;
    pos--;
  }

  return {
    longest,
    current: { length: currentLen, start: currentStart, end: currentEnd },
  };
}

function levelToIdx(level) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

export async function renderStreak(calendar, isSample, theme) {
  const width = 1280;
  const height = 296;

  const weeks = calendar.weeks ?? [];
  const flatDays = [];
  weeks.forEach((w, wIdx) => {
    (w.contributionDays ?? []).forEach((d, dIdx) => {
      flatDays.push({ ...d, wIdx, dIdx });
    });
  });

  const streaks = computeStreaks(flatDays);
  const longestOrder = Array.from(streaks.longest.indices).sort((a, b) => a - b);
  const longestRank = new Map(longestOrder.map((idx, rank) => [idx, rank]));

  const gX = 40;
  const gY = 74;
  const sqSize = 13.5;
  const sqGap = 3.5;
  const pitch = sqSize + sqGap;

  const squaresSvg = [];
  const highlightSvg = [];

  flatDays.forEach((day, idx) => {
    const x = (gX + day.wIdx * pitch).toFixed(1);
    const y = (gY + day.dIdx * pitch).toFixed(1);
    const lvl = levelToIdx(day.contributionLevel);
    const fill = theme.squares[lvl];
    const step = Math.min(24, Math.floor((day.wIdx / Math.max(1, weeks.length - 1)) * 25));

    squaresSvg.push(
      `<rect class="g${step}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3" fill="${fill}"/>`
    );

    if (longestRank.has(idx)) {
      const rank = longestRank.get(idx);
      const hStep = Math.min(19, Math.floor((rank / Math.max(1, longestOrder.length - 1)) * 20));
      highlightSvg.push(
        `<rect class="h${hStep}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3" fill="${theme.accent1}" stroke="${theme.text}" stroke-width="1"/>`
      );
    }
  });

  const fmtRange = (s, e) => (s && e ? `${s} → ${e}` : '—');
  const totalStr = String(calendar.totalContributions ?? 0);
  const curStr = `${streaks.current.length} days`;
  const curRange = fmtRange(streaks.current.start, streaks.current.end);
  const longStr = `${streaks.longest.length} days`;
  const longRange = fmtRange(streaks.longest.start, streaks.longest.end);

  const infoX = 972;
  const allText = [
    'Contributions & Streak',
    'Sample data',
    'Total contributions',
    'Current streak',
    'Longest streak',
    totalStr,
    curStr,
    curRange,
    longStr,
    longRange,
  ];

  // Streak highlight lights up right after graph finishes (~82% -> 94%)
  const highlightCss = Array.from({ length: 20 }, (_, i) => {
    const start = 80 + (i / 19) * 14;
    const peak = Math.min(start + 2.5, 97);
    return `
@keyframes hi${i} {
  0%, 60% { opacity: 1; transform: scale(1); }
  65%, ${start.toFixed(1)}% { opacity: 0; transform: scale(0.5); }
  ${peak.toFixed(1)}%, 100% { opacity: 1; transform: scale(1); }
}
.h${i} {
  transform-box: fill-box;
  transform-origin: center;
  animation: hi${i} 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}`;
  }).join('\n');

  const css = `
    ${buildStaggerCss({ prefix: 'g', steps: 25, holdPct: 60, clearPct: 65, buildWindowPct: 17, minOpacity: 0.1, minScale: 0.4 })}
    ${highlightCss}
  `;

  const body = `
  <text x="40" y="42" font-size="16" font-weight="700" fill="${theme.text}">Contributions &amp; Streak</text>
  ${isSample ? sampleBadge(theme, 1240, 25) : ''}
  ${squaresSvg.join('\n  ')}
  ${highlightSvg.join('\n  ')}
  <line x1="948" y1="68" x2="948" y2="254" stroke="${theme.border}" stroke-width="1"/>
  <text x="${infoX}" y="86" font-size="12" font-weight="400" fill="${theme.secondary}">Total contributions</text>
  <text x="${infoX}" y="110" font-size="20" font-weight="700" fill="${theme.text}">${totalStr}</text>
  <text x="${infoX}" y="148" font-size="12" font-weight="400" fill="${theme.secondary}">Current streak</text>
  <text x="${infoX}" y="172" font-size="18" font-weight="700" fill="${theme.accent2}">${curStr}</text>
  <text x="${infoX}" y="190" font-size="11" font-weight="400" fill="${theme.secondary}">${esc(curRange)}</text>
  <text x="${infoX}" y="224" font-size="12" font-weight="400" fill="${theme.secondary}">Longest streak</text>
  <text x="${infoX}" y="248" font-size="18" font-weight="700" fill="${theme.accent1}">${longStr}</text>
  <text x="${infoX}" y="266" font-size="11" font-weight="400" fill="${theme.secondary}">${esc(longRange)}</text>
  `;

  return buildCardSvg({
    width,
    height,
    title: 'Contribution Streak',
    theme,
    css,
    fontText: allText.join(' '),
    body,
  });
}
