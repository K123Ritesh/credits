export const YEAR = 2026;
export const SITE_URL = 'https://k123ritesh.github.io/credits/';

const API = 'https://api.github.com';
const CONTRIB_API = 'https://github-contributions-api.jogruber.de/v4';
const YEAR_RANGE = `${YEAR}-01-01..${YEAR}-12-31`;
const SAMPLE_SIZE = 100;
const CACHE_MS = 3_600_000;
const CACHE_PREFIX = 'credits:v1:';
const RATE_LIMIT_FALLBACK_MS = 60_000;
const NIGHT_HOURS = Object.freeze([22, 23, 0, 1, 2, 3]);
const EARLY_HOURS = Object.freeze([5, 6, 7, 8]);
const WEEKEND_DAYS = Object.freeze([0, 6]);
const TOP_LANGUAGES = 4;
const USERNAME_PATTERN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export const WEEKDAYS = Object.freeze(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
const MONTHS = Object.freeze(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);

export const AI_COAUTHORS = Object.freeze([
  Object.freeze({ key: 'claude', name: 'Claude', phrase: 'Co-Authored-By: Claude' }),
  Object.freeze({ key: 'copilot', name: 'Copilot', phrase: 'Co-authored-by: Copilot' }),
  Object.freeze({ key: 'cursor', name: 'Cursor', phrase: 'cursoragent' }),
]);

export const LOOKUP_ERROR = Object.freeze({
  INVALID: 'invalid',
  NOT_FOUND: 'not-found',
  RATE_LIMIT: 'rate-limit',
  NETWORK: 'network',
});

export const ARCHETYPE = Object.freeze({
  DIRECTOR: 'director',
  NIGHT_OWL: 'night-owl',
  MARATHON: 'marathon',
  CLOSER: 'closer',
  WEEKENDER: 'weekender',
  POLYGLOT: 'polyglot',
  EARLY_RISER: 'early-riser',
  STEADY: 'steady',
});

export class LookupError extends Error {
  constructor(kind, message, retryAt = null) {
    super(message);
    this.kind = kind;
    this.retryAt = retryAt;
  }
}

export function isValidUsername(value) {
  return USERNAME_PATTERN.test(value);
}

async function getJson(url) {
  let response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  } catch {
    throw new LookupError(LOOKUP_ERROR.NETWORK, 'Could not reach GitHub. Check your connection and try again.');
  }
  if (response.status === 404 || response.status === 422) {
    throw new LookupError(LOOKUP_ERROR.NOT_FOUND, 'No GitHub account by that name.');
  }
  if (response.status === 403 || response.status === 429) {
    const resetSeconds = Number(response.headers.get('x-ratelimit-reset'));
    const retryAt = resetSeconds ? resetSeconds * 1000 : Date.now() + RATE_LIMIT_FALLBACK_MS;
    throw new LookupError(LOOKUP_ERROR.RATE_LIMIT, 'GitHub limits how many lookups one network can make.', retryAt);
  }
  if (!response.ok) {
    throw new LookupError(LOOKUP_ERROR.NETWORK, `GitHub answered with error ${response.status}. Try again in a minute.`);
  }
  return response.json();
}

async function getContributions(login) {
  try {
    const response = await fetch(`${CONTRIB_API}/${encodeURIComponent(login)}?y=${YEAR}`);
    if (!response.ok) return null;
    const body = await response.json();
    return Array.isArray(body.contributions) ? body.contributions : null;
  } catch {
    return null;
  }
}

function searchCommitsUrl(login, phrase, perPage) {
  const quoted = phrase ? ` "${phrase}"` : '';
  const query = `author:${login} author-date:${YEAR_RANGE}${quoted}`;
  return `${API}/search/commits?q=${encodeURIComponent(query)}&per_page=${perPage}`;
}

function searchPullsUrl(login, merged) {
  const query = `author:${login} type:pr created:${YEAR_RANGE}${merged ? ' is:merged' : ''}`;
  return `${API}/search/issues?q=${encodeURIComponent(query)}&per_page=1`;
}

export function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function computeContributionStats(days, lastDay) {
  const inYear = days.filter((day) => day.date.startsWith(`${YEAR}-`) && day.date <= lastDay);
  let longestStreak = 0;
  let run = 0;
  let busiestDay = null;
  const weekdayTotals = new Array(7).fill(0);
  for (const day of inYear) {
    if (day.count > 0) {
      run++;
      longestStreak = Math.max(longestStreak, run);
    } else {
      run = 0;
    }
    if (!busiestDay || day.count > busiestDay.count) busiestDay = { date: day.date, count: day.count };
    const [year, month, date] = day.date.split('-').map(Number);
    weekdayTotals[new Date(Date.UTC(year, month - 1, date)).getUTCDay()] += day.count;
  }
  const total = inYear.reduce((sum, day) => sum + day.count, 0);
  const favoriteWeekday = total > 0 ? weekdayTotals.indexOf(Math.max(...weekdayTotals)) : null;
  return {
    total,
    activeDays: inYear.filter((day) => day.count > 0).length,
    longestStreak,
    busiestDay: busiestDay && busiestDay.count > 0 ? busiestDay : null,
    favoriteWeekday,
    days: inYear.map((day) => ({ date: day.date, count: day.count, level: day.level })),
  };
}

export function timeHistograms(isoDates) {
  const hours = new Array(24).fill(0);
  const weekdays = new Array(7).fill(0);
  for (const iso of isoDates) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) continue;
    hours[date.getHours()]++;
    weekdays[date.getDay()]++;
  }
  return { hours, weekdays, size: isoDates.length };
}

function share(part, whole) {
  return whole > 0 ? part / whole : 0;
}

export function rhythm(histograms) {
  const { hours, weekdays, size } = histograms;
  const sum = (list, picks) => picks.reduce((total, index) => total + list[index], 0);
  const peakHour = size > 0 ? hours.indexOf(Math.max(...hours)) : null;
  return {
    peakHour,
    nightShare: share(sum(hours, NIGHT_HOURS), size),
    earlyShare: share(sum(hours, EARLY_HOURS), size),
    weekendShare: share(sum(weekdays, WEEKEND_DAYS), size),
  };
}

export function summarizeRepos(repos) {
  const owned = repos.filter((repo) => !repo.fork);
  const activeThisYear = owned.filter((repo) => (repo.pushed_at || '').startsWith(`${YEAR}-`));
  const languageCounts = new Map();
  for (const repo of activeThisYear) {
    if (repo.language) languageCounts.set(repo.language, (languageCounts.get(repo.language) || 0) + 1);
  }
  const languages = [...languageCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_LANGUAGES)
    .map(([name, count]) => ({ name, count }));
  const top = [...activeThisYear].sort((a, b) => b.stargazers_count - a.stargazers_count)[0];
  return {
    created: owned.filter((repo) => (repo.created_at || '').startsWith(`${YEAR}-`)).length,
    stars: owned.reduce((sum, repo) => sum + (repo.stargazers_count || 0), 0),
    languages,
    languageTotal: languageCounts.size,
    top: top && top.stargazers_count > 0 ? { name: top.name, stars: top.stargazers_count } : null,
  };
}

export function summarizeAi(commitTotal, counts) {
  const byCoauthor = AI_COAUTHORS.map((coauthor) => ({ ...coauthor, count: counts[coauthor.key] || 0 }))
    .sort((a, b) => b.count - a.count);
  const total = Math.min(commitTotal, byCoauthor.reduce((sum, coauthor) => sum + coauthor.count, 0));
  return { byCoauthor, total, share: share(total, commitTotal), lead: byCoauthor[0].count > 0 ? byCoauthor[0] : null };
}

export function pickArchetype(stats) {
  const { ai, rhythm: beat, contributions, prs, repos } = stats;
  const streak = contributions ? contributions.longestStreak : 0;
  const sampleOk = stats.commits.sampleSize >= 20;
  if (ai.share >= 0.3 && ai.lead) {
    return { key: ARCHETYPE.DIRECTOR, title: `Directed by Me, Written with ${ai.lead.name}`, genre: 'a buddy film' };
  }
  if (sampleOk && beat.nightShare >= 0.35) return { key: ARCHETYPE.NIGHT_OWL, title: 'Commits After Midnight', genre: 'a noir' };
  if (streak >= 30) return { key: ARCHETYPE.MARATHON, title: `${streak} Days Without a Break`, genre: 'an epic' };
  if (prs.merged >= 100) return { key: ARCHETYPE.CLOSER, title: `${prs.merged} Merges`, genre: 'a heist' };
  if (sampleOk && beat.weekendShare >= 0.35) return { key: ARCHETYPE.WEEKENDER, title: 'Saturday Shipping', genre: 'an indie' };
  if (repos.languageTotal >= 5) return { key: ARCHETYPE.POLYGLOT, title: `${repos.languageTotal} Languages Deep`, genre: 'an anthology' };
  if (sampleOk && beat.earlyShare >= 0.25) return { key: ARCHETYPE.EARLY_RISER, title: 'Before the Standup', genre: 'a sunrise drama' };
  return { key: ARCHETYPE.STEADY, title: 'One Commit at a Time', genre: 'a slow-burn drama' };
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatPercent(value) {
  return `${Math.round(value * 100)}%`;
}

export function formatDayKey(dayKey) {
  const [, month, day] = dayKey.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

export function formatHour(hour) {
  const suffix = hour < 12 ? 'am' : 'pm';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

export function buildCredits(stats) {
  const credits = [{ role: 'Written and directed by', name: `@${stats.login}` }];
  for (const coauthor of stats.ai.byCoauthor) {
    if (coauthor.count > 0) {
      credits.push({ role: 'Co-written by', name: `${coauthor.name}, ${formatNumber(coauthor.count)} commits` });
    }
  }
  if (stats.contributions) {
    credits.push({ role: 'Shot over', name: `${formatNumber(stats.contributions.activeDays)} days` });
    if (stats.contributions.longestStreak > 1) {
      credits.push({ role: 'Longest take', name: `${stats.contributions.longestStreak} days in a row` });
    }
    if (stats.contributions.busiestDay) {
      credits.push({ role: 'Biggest day on set', name: formatDayKey(stats.contributions.busiestDay.date) });
    }
  }
  if (stats.rhythm.peakHour !== null) credits.push({ role: 'Most scenes filmed at', name: formatHour(stats.rhythm.peakHour) });
  if (stats.repos.languages.length) {
    credits.push({ role: 'Languages', name: stats.repos.languages.map((language) => language.name).join(', ') });
  }
  if (stats.prs.merged > 0) credits.push({ role: 'Pull requests merged', name: formatNumber(stats.prs.merged) });
  if (stats.repos.top) credits.push({ role: 'Box office hit', name: `${stats.repos.top.name}, ${formatNumber(stats.repos.top.stars)} stars` });
  credits.push({ role: 'Filmed on location', name: 'GitHub' });
  return credits;
}

function readCache(login) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CACHE_PREFIX + login.toLowerCase()));
    if (saved && Date.now() - saved.savedAt < CACHE_MS) return saved.stats;
  } catch {
    return null;
  }
  return null;
}

function writeCache(login, stats) {
  try {
    window.localStorage.setItem(CACHE_PREFIX + login.toLowerCase(), JSON.stringify({ savedAt: Date.now(), stats }));
  } catch {
    return;
  }
}

export async function loadYear(rawLogin) {
  const login = rawLogin.trim().replace(/^@/, '');
  if (!isValidUsername(login)) {
    throw new LookupError(LOOKUP_ERROR.INVALID, 'GitHub usernames use letters, numbers and single hyphens.');
  }
  const cached = readCache(login);
  if (cached) return cached;
  const user = await getJson(`${API}/users/${encodeURIComponent(login)}`);
  const canonical = user.login;
  const [repos, days, commits, prsOpened, prsMerged, ...aiResults] = await Promise.all([
    getJson(`${API}/users/${encodeURIComponent(canonical)}/repos?per_page=100&sort=pushed`),
    getContributions(canonical),
    getJson(searchCommitsUrl(canonical, '', SAMPLE_SIZE)),
    getJson(searchPullsUrl(canonical, false)),
    getJson(searchPullsUrl(canonical, true)),
    ...AI_COAUTHORS.map((coauthor) => getJson(searchCommitsUrl(canonical, coauthor.phrase, 1))),
  ]);
  const histograms = timeHistograms(commits.items.map((item) => item.commit.author.date));
  const aiCounts = Object.fromEntries(AI_COAUTHORS.map((coauthor, index) => [coauthor.key, aiResults[index].total_count]));
  const stats = {
    login: canonical,
    name: user.name || canonical,
    avatarUrl: user.avatar_url,
    contributions: days ? computeContributionStats(days, todayKey()) : null,
    commits: { total: commits.total_count, sampleSize: histograms.size, hours: histograms.hours },
    rhythm: rhythm(histograms),
    ai: summarizeAi(commits.total_count, aiCounts),
    prs: { opened: prsOpened.total_count, merged: prsMerged.total_count },
    repos: summarizeRepos(repos),
  };
  stats.archetype = pickArchetype(stats);
  stats.credits = buildCredits(stats);
  writeCache(canonical, stats);
  return stats;
}
