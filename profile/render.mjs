import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAbout, renderHeader, renderStack } from './lib/cards-top.mjs';
import { renderLanguages, renderStats, renderStreak } from './lib/cards-stats.mjs';
import {
  renderFooter,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeading,
} from './lib/cards-bottom.mjs';
import { esc, mulberry32 } from './lib/svg.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const githubDataPath = path.join(__dirname, 'data', 'github.json');
const cardsDir = path.join(__dirname, 'cards');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));

function buildSampleGithubData() {
  const rng = mulberry32(20261216);
  const end = new Date('2026-12-16T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364);
  // Align to Sunday
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());

  const weeks = [];
  const days = [];
  let cursor = new Date(start);
  let totalContributions = 0;

  while (cursor <= end) {
    const weekDays = [];
    for (let d = 0; d < 7; d++) {
      if (cursor > end) break;
      const iso = cursor.toISOString().slice(0, 10);
      const dayIdx = days.length;
      // Inject an illustrative longest streak window so the animation demonstrates cleanly
      const inDemoStreak = dayIdx >= 210 && dayIdx <= 230;
      const inCurrentStreak = cursor >= new Date('2026-12-12T00:00:00Z');
      let count = 0;
      if (inDemoStreak || inCurrentStreak) {
        count = 3 + Math.floor(rng() * 7);
      } else {
        const r = rng();
        if (r > 0.48) count = 1 + Math.floor(rng() * 6);
        if (r > 0.84) count = 6 + Math.floor(rng() * 6);
      }
      const level =
        count === 0
          ? 'NONE'
          : count <= 2
            ? 'FIRST_QUARTILE'
            : count <= 5
              ? 'SECOND_QUARTILE'
              : count <= 8
                ? 'THIRD_QUARTILE'
                : 'FOURTH_QUARTILE';
      const entry = { date: iso, contributionCount: count, contributionLevel: level };
      weekDays.push(entry);
      days.push(entry);
      totalContributions += count;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    if (weekDays.length) weeks.push({ contributionDays: weekDays });
  }

  return {
    isSample: true,
    stats: {
      commits: 420,
      prs: 34,
      issues: 18,
      stars: 26,
      repos: 14,
    },
    languages: [
      { name: 'TypeScript', percent: 38.0 },
      { name: 'JavaScript', percent: 28.0 },
      { name: 'Java', percent: 18.0 },
      { name: 'Dart', percent: 10.0 },
      { name: 'HTML', percent: 6.0 },
    ],
    calendar: {
      totalContributions,
      weeks,
      days,
    },
  };
}

let githubData = null;
try {
  const raw = await fs.readFile(githubDataPath, 'utf8');
  githubData = { ...JSON.parse(raw), isSample: false };
} catch {
  githubData = buildSampleGithubData();
}

function validateSvg(svg, fileName) {
  if (!svg.startsWith('<svg ') || !svg.trimEnd().endsWith('</svg>')) {
    throw new Error(`Invalid SVG root tags in ${fileName}`);
  }
  const openStyle = (svg.match(/<style>/g) ?? []).length;
  const closeStyle = (svg.match(/<\/style>/g) ?? []).length;
  if (openStyle !== closeStyle || openStyle === 0) {
    throw new Error(`Mismatched <style> tags in ${fileName}`);
  }
  if (/javascript:|<script/i.test(svg)) {
    throw new Error(`Disallowed script content in ${fileName}`);
  }
}

await fs.mkdir(cardsDir, { recursive: true });

const cardFiles = [];

async function writeCard(baseName, renderer) {
  for (const mode of ['light', 'dark']) {
    const theme = config.palette[mode];
    const isDark = mode === 'dark';
    const svg = await renderer(theme, isDark);
    const fileName = `${baseName}-${mode}.svg`;
    validateSvg(svg, fileName);
    await fs.writeFile(path.join(cardsDir, fileName), svg, 'utf8');
    cardFiles.push(fileName);
  }
}

await writeCard('header', (theme, isDark) => renderHeader(config, theme, isDark, rootDir));
await writeCard('about', (theme) => renderAbout(config, theme));
await writeCard('stack', (theme) => renderStack(config, theme));
await writeCard('stats', (theme) => renderStats(githubData.stats, githubData.isSample, theme));
await writeCard('languages', (theme) =>
  renderLanguages(githubData.languages, githubData.isSample, theme)
);
await writeCard('streak', (theme) => renderStreak(githubData.calendar, githubData.isSample, theme));
await writeCard('projects-heading', (theme) => renderProjectsHeading(theme));

for (let i = 0; i < config.projects.length; i++) {
  await writeCard(`project-${i + 1}`, (theme) =>
    renderProjectCard(config.projects[i], i, theme)
  );
}

for (let i = 0; i < config.links.length; i++) {
  await writeCard(`link-${i + 1}`, (theme) => renderLinkCard(config.links[i], i, theme));
}

await writeCard('footer', (theme) => renderFooter(theme));

function pictureTag(baseName, alt, width = '100%') {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg" /><img alt="${esc(alt)}" src="profile/cards/${baseName}-light.svg" width="${width}" /></picture>`;
}

function linkedPicture(baseName, href, alt, width) {
  return `<a href="${esc(href)}">${pictureTag(baseName, alt, width)}</a>`;
}

const projectRow1 = [
  linkedPicture(
    'project-1',
    config.projects[0].url,
    `${config.projects[0].name} — ${config.projects[0].description}`,
    '49%'
  ),
  linkedPicture(
    'project-2',
    config.projects[1].url,
    `${config.projects[1].name} — ${config.projects[1].description}`,
    '49%'
  ),
].join(' ');

const projectRow2 = linkedPicture(
  'project-3',
  config.projects[2].url,
  `${config.projects[2].name} — ${config.projects[2].description}`,
  '49%'
);

const linksRow = config.links
  .map((link, idx) => linkedPicture(`link-${idx + 1}`, link.url, `${link.name} — ${link.handle}`, '23%'))
  .join(' ');

const readme = `<div align="center">

${pictureTag('header', `${config.shortName} — ${config.role}`)}

${pictureTag('about', 'About — git log')}

${pictureTag('stack', 'Tech Stack')}

<p align="center">
${pictureTag('stats', 'GitHub Stats', '49%')} ${pictureTag('languages', 'Top Languages', '49%')}
</p>

${pictureTag('streak', 'Contributions and Streak')}

${pictureTag('projects-heading', 'Featured Projects')}

<p align="center">
${projectRow1}
</p>

<p align="center">
${projectRow2}
</p>

<p align="center">
${linksRow}
</p>

${pictureTag('footer', 'git push origin main — Everything up-to-date')}

</div>
`;

await fs.writeFile(path.join(rootDir, 'README.md'), readme, 'utf8');

// Local preview HTML (gitignored) showing both light and dark modes at GitHub README width
const previewHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(config.username)} — GitHub Profile Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #0d1117;
      color: #f0f6fc;
      transition: background 0.2s ease, color 0.2s ease;
    }
    body.light {
      background: #ffffff;
      color: #1f2328;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 24px;
      background: rgba(13, 17, 23, 0.9);
      border-bottom: 1px solid #30363d;
      backdrop-filter: blur(8px);
    }
    body.light header {
      background: rgba(255, 255, 255, 0.92);
      border-bottom: 1px solid #d0d7de;
    }
    .btn {
      padding: 7px 14px;
      border-radius: 8px;
      border: 1px solid #2967D6;
      background: #2967D6;
      color: #fff;
      font-weight: 600;
      cursor: pointer;
    }
    main {
      max-width: 896px;
      margin: 28px auto 64px;
      padding: 24px;
      border: 1px solid #30363d;
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    body.light main { border-color: #d0d7de; }
    .row {
      display: flex;
      justify-content: center;
      gap: 1.5%;
      flex-wrap: wrap;
    }
    .full { width: 100%; display: block; }
    .half { width: 49%; display: inline-block; }
    .quarter { width: 23%; display: inline-block; }
    img { display: block; width: 100%; height: auto; }
    a { text-decoration: none; }
  </style>
</head>
<body>
  <header>
    <div><strong>${esc(config.username)}/${esc(config.username)}</strong> · GitHub README Preview (896px width)</div>
    <button class="btn" id="toggleBtn" type="button">Switch to Light Mode</button>
  </header>
  <main id="canvas"></main>
  <script>
    let mode = 'dark';
    const canvas = document.getElementById('canvas');
    const btn = document.getElementById('toggleBtn');
    const projects = ${JSON.stringify(config.projects)};
    const links = ${JSON.stringify(config.links)};

    function render() {
      document.body.className = mode;
      btn.textContent = mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
      const src = (name) => 'cards/' + name + '-' + mode + '.svg';
      canvas.innerHTML = \`
        <img class="full" src="\${src('header')}" alt="Header" />
        <img class="full" src="\${src('about')}" alt="About" />
        <img class="full" src="\${src('stack')}" alt="Stack" />
        <div class="row">
          <img class="half" src="\${src('stats')}" alt="Stats" />
          <img class="half" src="\${src('languages')}" alt="Languages" />
        </div>
        <img class="full" src="\${src('streak')}" alt="Streak" />
        <img class="full" src="\${src('projects-heading')}" alt="Projects" />
        <div class="row">
          <a class="half" href="\${projects[0].url}" target="_blank" rel="noreferrer"><img src="\${src('project-1')}" alt="\${projects[0].name}" /></a>
          <a class="half" href="\${projects[1].url}" target="_blank" rel="noreferrer"><img src="\${src('project-2')}" alt="\${projects[1].name}" /></a>
        </div>
        <div class="row">
          <a class="half" href="\${projects[2].url}" target="_blank" rel="noreferrer"><img src="\${src('project-3')}" alt="\${projects[2].name}" /></a>
        </div>
        <div class="row">
          \${links.map((l, i) => \`<a class="quarter" href="\${l.url}" target="_blank" rel="noreferrer"><img src="\${src('link-' + (i + 1))}" alt="\${l.name}" /></a>\`).join('')}
        </div>
        <img class="full" src="\${src('footer')}" alt="Footer" />
      \`;
    }

    btn.addEventListener('click', () => {
      mode = mode === 'dark' ? 'light' : 'dark';
      render();
    });
    render();
  </script>
</body>
</html>
`;

await fs.writeFile(path.join(__dirname, 'preview.html'), previewHtml, 'utf8');

console.log(
  `Rendered ${cardFiles.length} SVG cards (${githubData.isSample ? 'sample data' : 'live GitHub data'}), README.md, and profile/preview.html.`
);
