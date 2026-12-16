import { renderIcon } from './icons.mjs';
import { buildCardSvg, buildStaggerCss, esc, wrapText } from './svg.mjs';

const LANGUAGE_COLORS = {
  TypeScript: '#3178C6',
  JavaScript: '#F1E05A',
  Dart: '#00B4AB',
  Java: '#B07219',
  Python: '#3572A5',
};

export async function renderProjectsHeading(theme) {
  const width = 1280;
  const height = 74;

  const squares = Array.from({ length: 8 }, (_, i) => {
    const x = 1094 + i * 18;
    const fill = theme.squares[1 + (i % 4)];
    return `<rect class="ph${i}" x="${x}" y="31" width="12" height="12" rx="3" fill="${fill}"/>`;
  }).join('\n  ');

  const css = buildStaggerCss({
    prefix: 'ph',
    steps: 8,
    holdPct: 60,
    clearPct: 66,
    buildWindowPct: 24,
    minOpacity: 0.15,
    minScale: 0.4,
  });

  const body = `
  <rect x="40" y="29" width="14" height="14" rx="3.5" fill="${theme.accent1}"/>
  <text x="66" y="43" font-size="17" font-weight="700" fill="${theme.text}">Featured Projects</text>
  ${squares}
  `;

  return buildCardSvg({
    width,
    height,
    title: 'Featured Projects',
    theme,
    css,
    fontText: 'Featured Projects',
    body,
  });
}

export async function renderProjectCard(project, index, theme) {
  const width = 630;
  const height = 196;

  const descLines = wrapText(project.description, 56).slice(0, 2);
  const langColor = LANGUAGE_COLORS[project.language] ?? theme.accent1;
  const allText = [project.name, project.language, ...descLines];

  const miniSquares = Array.from({ length: 6 }, (_, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const fill = theme.squares[2 + ((i + index) % 3)];
    return `<rect class="pm${i}" x="${556 + col * 14}" y="${28 + row * 14}" width="10" height="10" rx="2.5" fill="${fill}"/>`;
  }).join('\n  ');

  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text x="34" y="${88 + idx * 23}" font-size="14" font-weight="400" fill="${theme.secondary}">${esc(line)}</text>`
    )
    .join('\n  ');

  const css = buildStaggerCss({
    prefix: 'pm',
    steps: 6,
    holdPct: 60,
    clearPct: 66,
    buildWindowPct: 24,
    minOpacity: 0.15,
    minScale: 0.35,
  });

  const body = `
  <rect x="34" y="30" width="12" height="12" rx="3" fill="${theme.accent2}"/>
  <text x="56" y="42" font-size="18" font-weight="700" fill="${theme.text}">${esc(project.name)}</text>
  ${miniSquares}
  ${descSvg}
  <circle cx="40" cy="158" r="5.5" fill="${langColor}"/>
  <text x="54" y="163" font-size="13.5" font-weight="600" fill="${theme.text}">${esc(project.language)}</text>
  `;

  return buildCardSvg({
    width,
    height,
    title: `${project.name} — ${project.description}`,
    theme,
    css,
    fontText: allText.join(' '),
    body,
  });
}

export async function renderLinkCard(link, index, theme) {
  const width = 300;
  const height = 104;

  const accents = [theme.accent1, theme.accent2, theme.accent3];
  const accent = accents[index % accents.length];
  const icon = renderIcon(link.slug, {
    x: 26,
    y: 26,
    size: 24,
    color: theme.text,
  });

  const pips = Array.from({ length: 4 }, (_, i) => {
    const fill = theme.squares[1 + ((i + index) % 4)];
    return `<rect class="lk${i}" x="${224 + i * 14}" y="22" width="9" height="9" rx="2" fill="${fill}"/>`;
  }).join('\n  ');

  const css = buildStaggerCss({
    prefix: 'lk',
    steps: 4,
    holdPct: 60,
    clearPct: 66,
    buildWindowPct: 22,
    minOpacity: 0.15,
    minScale: 0.35,
  });

  const body = `
  <rect x="20" y="20" width="36" height="36" rx="9" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
  ${icon}
  ${pips}
  <text x="70" y="40" font-size="15" font-weight="700" fill="${theme.text}">${esc(link.name)}</text>
  <rect x="20" y="70" width="6" height="6" rx="1.5" fill="${accent}"/>
  <text x="34" y="77" font-size="11.5" font-weight="400" fill="${theme.secondary}">${esc(link.handle)}</text>
  `;

  return buildCardSvg({
    width,
    height,
    title: `${link.name} — ${link.handle}`,
    theme,
    css,
    fontText: `${link.name} ${link.handle}`,
    body,
  });
}

export async function renderFooter(theme) {
  const width = 1280;
  const height = 116;

  const barCount = 30;
  const barX0 = 40;
  const barY = 58;
  const sqSize = 15;
  const sqGap = 5;

  const barSquares = Array.from({ length: barCount }, (_, i) => {
    const x = barX0 + i * (sqSize + sqGap);
    const ratio = i / (barCount - 1);
    const fill = ratio < 0.34 ? theme.accent3 : ratio < 0.68 ? theme.accent2 : theme.accent1;
    const step = Math.min(23, Math.floor(ratio * 24));
    return `
    <rect x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${theme.squares[0]}"/>
    <rect class="fp${step}" x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${fill}"/>`;
  }).join('\n  ');

  const barCss = buildStaggerCss({
    prefix: 'fp',
    steps: 24,
    holdPct: 60,
    clearPct: 65,
    buildWindowPct: 24,
    minOpacity: 0,
    minScale: 0.35,
  });

  const doneCss = `
@keyframes doneFade {
  0%, 60% { opacity: 1; }
  65%, 88% { opacity: 0.08; }
  93%, 100% { opacity: 1; }
}
.done-msg { animation: doneFade 12s ease-in-out infinite; }
  `;

  const body = `
  <text x="40" y="38" font-size="14" font-weight="700" fill="${theme.secondary}">$ <tspan fill="${theme.text}">git push origin main</tspan></text>
  ${barSquares}
  <text class="done-msg" x="670" y="71" font-size="14" font-weight="700" fill="${theme.accent1}">Everything up-to-date</text>
  `;

  return buildCardSvg({
    width,
    height,
    title: 'git push origin main — Everything up-to-date',
    theme,
    css: `${barCss}\n${doneCss}`,
    fontText: '$ git push origin main Everything up-to-date',
    body,
  });
}
