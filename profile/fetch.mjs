import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const outDir = path.join(__dirname, 'data');
const outPath = path.join(outDir, 'github.json');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
const username = config.username;
const token = process.env.GITHUB_TOKEN;
const usePublicFallback = process.argv.includes('--public');

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': `${username}-profile-cards`,
      Accept: 'application/vnd.github+json',
      ...headers,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Request failed (${res.status}) for ${url}: ${body}`);
  }
  return res.json();
}

function levelFromAttr(num) {
  switch (String(num)) {
    case '1':
      return 'FIRST_QUARTILE';
    case '2':
      return 'SECOND_QUARTILE';
    case '3':
      return 'THIRD_QUARTILE';
    case '4':
      return 'FOURTH_QUARTILE';
    default:
      return 'NONE';
  }
}

async function fetchPublicProfileData() {
  const [user, repos, prSearch, issueSearch, contribRes] = await Promise.all([
    fetchJson(`https://api.github.com/users/${username}`),
    fetchJson(`https://api.github.com/users/${username}/repos?per_page=100&type=owner`),
    fetchJson(`https://api.github.com/search/issues?q=author:${encodeURIComponent(username)}+type:pr`),
    fetchJson(`https://api.github.com/search/issues?q=author:${encodeURIComponent(username)}+type:issue`),
    fetch(`https://github.com/users/${username}/contributions`, {
      headers: { 'User-Agent': `${username}-profile-cards` },
    }),
  ]);

  if (!contribRes.ok) {
    throw new Error(`Failed to fetch public contributions page (${contribRes.status})`);
  }
  const contribHtml = await contribRes.text();

  const ownedRepos = Array.isArray(repos) ? repos.filter((r) => !r.fork) : [];
  const totalStars = ownedRepos.reduce((sum, r) => sum + (r.stargazerCount ?? r.stargazers_count ?? 0), 0);

  // Aggregate real language byte counts across all owned non-fork repos
  const langResponses = await Promise.all(
    ownedRepos.map((repo) => fetchJson(repo.languages_url).catch(() => ({})))
  );
  const langMap = new Map();
  for (const langObj of langResponses) {
    for (const [name, size] of Object.entries(langObj)) {
      if (typeof size !== 'number' || size <= 0) continue;
      langMap.set(name, (langMap.get(name) ?? 0) + size);
    }
  }
  const totalLangSize = Array.from(langMap.values()).reduce((s, v) => s + v, 0);
  const languages = Array.from(langMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, size]) => ({
      name,
      size,
      color: null,
      percent: totalLangSize > 0 ? (size / totalLangSize) * 100 : 0,
    }));

  // Parse contribution days & counts from GitHub's public contributions markup
  const tooltipCounts = new Map();
  const tipRegex = /<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g;
  let tipMatch;
  while ((tipMatch = tipRegex.exec(contribHtml)) !== null) {
    const [, id, text] = tipMatch;
    const m = text.match(/(\d+)\s+contribution/i);
    tooltipCounts.set(id, m ? Number(m[1]) : 0);
  }

  const dayMap = new Map();
  const cellRegex = /<td\b[^>]*class="[^"]*ContributionCalendar-day[^"]*"[^>]*>/g;
  let cellMatch;
  while ((cellMatch = cellRegex.exec(contribHtml)) !== null) {
    const tag = cellMatch[0];
    const dateMatch = tag.match(/data-date="(\d{4}-\d{2}-\d{2})"/);
    const levelMatch = tag.match(/data-level="(\d)"/);
    const idMatch = tag.match(/id="([^"]+)"/);
    if (!dateMatch) continue;
    const date = dateMatch[1];
    const levelNum = levelMatch ? Number(levelMatch[1]) : 0;
    const tipCount = idMatch && tooltipCounts.has(idMatch[1]) ? tooltipCounts.get(idMatch[1]) : null;
    const count = tipCount !== null ? tipCount : levelNum;
    dayMap.set(date, {
      date,
      contributionCount: count,
      contributionLevel: levelFromAttr(levelNum),
    });
  }

  const days = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [];
  let currentWeek = [];
  for (const d of days) {
    const dow = new Date(`${d.date}T00:00:00Z`).getUTCDay();
    if (dow === 0 && currentWeek.length > 0) {
      weeks.push({ contributionDays: currentWeek });
      currentWeek = [];
    }
    currentWeek.push(d);
  }
  if (currentWeek.length > 0) weeks.push({ contributionDays: currentWeek });

  const totalMatch = contribHtml.match(/([\d,]+)\s+contributions?\s+in the last year/i);
  const sumDays = days.reduce((s, d) => s + d.contributionCount, 0);
  const totalContributions = totalMatch ? Number(totalMatch[1].replaceAll(',', '')) : sumDays;

  return {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    followers: user.followers ?? 0,
    stats: {
      commits: totalContributions,
      prs: prSearch.total_count ?? 0,
      issues: issueSearch.total_count ?? 0,
      stars: totalStars,
      repos: user.public_repos ?? ownedRepos.length,
    },
    languages,
    calendar: {
      totalContributions,
      weeks,
      days,
    },
  };
}

async function fetchGraphQLData() {
  const now = new Date();
  const from = new Date(now);
  from.setUTCFullYear(from.getUTCFullYear() - 1);

  const query = `
    query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        login
        name
        followers {
          totalCount
        }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: UPDATED_AT, direction: DESC }) {
          totalCount
          nodes {
            name
            stargazerCount
            forkCount
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node {
                  name
                  color
                }
              }
            }
          }
        }
        pullRequests(first: 1) {
          totalCount
        }
        issues(first: 1) {
          totalCount
        }
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
          totalPullRequestContributions
          totalIssueContributions
          totalRepositoryContributions
          restrictedContributionsCount
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                contributionLevel
              }
            }
          }
        }
      }
    }
  `;

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({
      query,
      variables: {
        login: username,
        from: from.toISOString(),
        to: now.toISOString(),
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub GraphQL API failed (${response.status}): ${body}`);
  }

  const json = await response.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const repos = user.repositories?.nodes ?? [];
  const totalStars = repos.reduce((sum, repo) => sum + (repo.stargazerCount ?? 0), 0);

  const langMap = new Map();
  for (const repo of repos) {
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      const size = edge.size ?? 0;
      if (!name || size <= 0) continue;
      const prev = langMap.get(name) ?? { name, size: 0, color: edge.node?.color ?? null };
      prev.size += size;
      langMap.set(name, prev);
    }
  }

  const totalLangSize = Array.from(langMap.values()).reduce((s, l) => s + l.size, 0);
  const languages = Array.from(langMap.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      size: l.size,
      color: l.color,
      percent: totalLangSize > 0 ? (l.size / totalLangSize) * 100 : 0,
    }));

  const cc = user.contributionsCollection;
  const calendar = cc?.contributionCalendar;
  const days = (calendar?.weeks ?? []).flatMap((w) => w.contributionDays ?? []);

  return {
    fetchedAt: now.toISOString(),
    username: user.login,
    followers: user.followers?.totalCount ?? 0,
    stats: {
      commits: (cc?.totalCommitContributions ?? 0) + (cc?.restrictedContributionsCount ?? 0),
      prs: user.pullRequests?.totalCount ?? cc?.totalPullRequestContributions ?? 0,
      issues: user.issues?.totalCount ?? cc?.totalIssueContributions ?? 0,
      stars: totalStars,
      repos: user.repositories?.totalCount ?? repos.length,
    },
    languages,
    calendar: {
      totalContributions: calendar?.totalContributions ?? 0,
      weeks: calendar?.weeks ?? [],
      days,
    },
  };
}

if (!token && !usePublicFallback) {
  console.log('GITHUB_TOKEN is not set; skipping GitHub GraphQL fetch (renderer will use sample data).');
  process.exit(0);
}

const payload = token ? await fetchGraphQLData() : await fetchPublicProfileData();

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(`Saved GitHub data for ${username} to ${path.relative(rootDir, outPath)}`);
