export const SITE_URL = 'https://k123ritesh.github.io/credits/';
export const HOUR_SAMPLE_MIN = 15;

const API = 'https://api.github.com';
const CONTRIB_API = 'https://github-contributions-api.jogruber.de/v4';
const CLAUDE_TRAILER = 'noreply@anthropic.com';
const CLAUDE_EARLIEST_DAY = '2025-02-01';
const BEFORE_WINDOW_DAYS = 365;
const MIN_BEFORE_DAYS = 28;
const MIN_AFTER_DAYS = 14;
const MAX_TIMELINE_BARS = 64;
const COMMIT_SAMPLE = 100;
const REPO_PAGE = 100;
const FIRST_MESSAGE_MAX = 72;
const DAY_MS = 86_400_000;
const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 30.44;
const SLEEP_SHIFT = 0.1;
const NIGHT_HEAVY = 0.3;
const LONG_STREAK = 14;
const CACHE_MS = 3_600_000;
const CACHE_PREFIX = 'credits:v2:';
const RATE_LIMIT_FALLBACK_MS = 60_000;
const NIGHT_HOURS = Object.freeze([22, 23, 0, 1, 2, 3]);
const USERNAME_PATTERN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const MONTHS = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

export const PACE_UNIT = Object.freeze({ CONTRIBUTIONS: 'contributions', COMMITS: 'commits' });
export const METRIC = Object.freeze({ PACE: 'pace', ACTIVE: 'active', STREAK: 'streak', PRS: 'prs', REPOS: 'repos' });
export const WINNER = Object.freeze({ BEFORE: 'before', AFTER: 'after', TIE: 'tie' });

export const LOOKUP_ERROR = Object.freeze({
  INVALID: 'invalid',
  NOT_FOUND: 'not-found',
  RATE_LIMIT: 'rate-limit',
  NETWORK: 'network',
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
    const response = await fetch(`${CONTRIB_API}/${encodeURIComponent(login)}?y=all`);
    if (!response.ok) return null;
    const body = await response.json();
    if (!Array.isArray(body.contributions)) return null;
    return [...body.contributions].sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch {
    return null;
  }
}

function searchUrl(kind, query, params) {
  return `${API}/search/${kind}?q=${encodeURIComponent(query)}&${params}`;
}

function claudeSearchUrl(login) {
  return searchUrl('commits', `author:${login} "${CLAUDE_TRAILER}" author-date:>=${CLAUDE_EARLIEST_DAY}`, 'sort=author-date&order=asc&per_page=1');
}

function commitsUrl(login, window) {
  return searchUrl('commits', `author:${login} author-date:${window.start}..${window.end}`, `sort=author-date&order=desc&per_page=${COMMIT_SAMPLE}`);
}

function mergedPrsUrl(login, window) {
  return searchUrl('issues', `author:${login} type:pr is:merged created:${window.start}..${window.end}`, 'per_page=1');
}

export function dayKeyToUtc(key) {
  const [year, month, day] = key.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function shiftDay(key, delta) {
  return new Date(dayKeyToUtc(key) + delta * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return Math.round((dayKeyToUtc(to) - dayKeyToUtc(from)) / DAY_MS);
}

export function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const laterDay = (a, b) => (a > b ? a : b);
const earlierDay = (a, b) => (a < b ? a : b);
const windowLength = (window) => daysBetween(window.start, window.end) + 1;

export function planWindows(firstClaudeDay, today, joinedDay) {
  if (!firstClaudeDay) {
    return { before: { start: laterDay(shiftDay(today, 1 - BEFORE_WINDOW_DAYS), joinedDay), end: today }, after: null, shortBefore: false };
  }
  const start = laterDay(shiftDay(firstClaudeDay, -BEFORE_WINDOW_DAYS), joinedDay);
  const end = shiftDay(firstClaudeDay, -1);
  const longEnough = start <= end && daysBetween(start, end) + 1 >= MIN_BEFORE_DAYS;
  return { before: longEnough ? { start, end } : null, after: { start: firstClaudeDay, end: today }, shortBefore: !longEnough };
}

export function contributionStats(days, window) {
  let total = 0;
  let active = 0;
  let run = 0;
  let longestStreak = 0;
  let busiestDay = null;
  for (const day of days) {
    if (day.date < window.start || day.date > window.end) continue;
    total += day.count;
    if (day.count > 0) {
      active++;
      run++;
      longestStreak = Math.max(longestStreak, run);
      if (!busiestDay || day.count > busiestDay.count) busiestDay = { date: day.date, count: day.count };
    } else {
      run = 0;
    }
  }
  const length = windowLength(window);
  return { total, perWeek: (total / length) * DAYS_PER_WEEK, activeShare: active / length, longestStreak, busiestDay };
}

export function timelineBucketDays(totalDays) {
  return Math.max(DAYS_PER_WEEK, Math.ceil(totalDays / MAX_TIMELINE_BARS));
}

export function bucketSeries(days, window, bucketDays) {
  const length = windowLength(window);
  const sums = new Array(Math.ceil(length / bucketDays)).fill(0);
  for (const day of days) {
    if (day.date < window.start || day.date > window.end) continue;
    sums[Math.floor(daysBetween(window.start, day.date) / bucketDays)] += day.count;
  }
  return sums.map((sum, index) => sum / Math.min(bucketDays, length - index * bucketDays));
}

export function hourStats(isoDates) {
  const hours = new Array(24).fill(0);
  let sampleSize = 0;
  for (const iso of isoDates) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) continue;
    hours[date.getHours()]++;
    sampleSize++;
  }
  const night = NIGHT_HOURS.reduce((sum, hour) => sum + hours[hour], 0);
  return {
    hours,
    sampleSize,
    peakHour: sampleSize > 0 ? hours.indexOf(Math.max(...hours)) : null,
    nightShare: sampleSize > 0 ? night / sampleSize : 0,
  };
}

export function reposCreated(repos, window) {
  const createdDays = repos.map((repo) => (repo.created_at || '').slice(0, 10)).filter(Boolean);
  const oldest = createdDays.reduce((min, day) => (day < min ? day : min), '9999-12-31');
  const complete = repos.length < REPO_PAGE || oldest <= window.start;
  if (!complete) return null;
  const created = repos.filter((repo) => {
    const day = (repo.created_at || '').slice(0, 10);
    return !repo.fork && day >= window.start && day <= window.end;
  }).length;
  return { created, perMonth: (created / windowLength(window)) * DAYS_PER_MONTH };
}

function partStats(window, days, commits, mergedPrs, repos) {
  const length = windowLength(window);
  return {
    start: window.start,
    end: window.end,
    length,
    contributions: days ? contributionStats(days, window) : null,
    commits: {
      total: commits.total_count,
      perWeek: (commits.total_count / length) * DAYS_PER_WEEK,
      ...hourStats(commits.items.map((item) => item.commit.author.date)),
    },
    prs: { merged: mergedPrs.total_count, perMonth: (mergedPrs.total_count / length) * DAYS_PER_MONTH },
    repos: reposCreated(repos, window),
  };
}

export function pace(part, unit) {
  return unit === PACE_UNIT.CONTRIBUTIONS ? part.contributions.perWeek : part.commits.perWeek;
}

export function paceMultiplier(before, after, unit) {
  if (!before || !after || after.length < MIN_AFTER_DAYS) return null;
  const old = pace(before, unit);
  return old > 0 ? pace(after, unit) / old : null;
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatInteger(value) {
  return formatNumber(Math.round(value));
}

export function formatPercent(value) {
  return `${Math.round(value * 100)}%`;
}

export function formatRate(value) {
  return value >= 10 ? formatInteger(value) : String(Math.round(value * 10) / 10);
}

export function formatMultiplier(value) {
  return `${value >= 10 ? formatInteger(value) : (Math.round(value * 10) / 10).toFixed(1)}×`;
}

export function formatDay(key) {
  const [year, month, day] = key.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function formatMonth(key) {
  const [year, month] = key.split('-').map(Number);
  return `${MONTHS[month - 1]} ${year}`;
}

export function formatHour(hour) {
  const suffix = hour < 12 ? 'am' : 'pm';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

const numericValue = (text) => Number.parseFloat(text.replace(/,/g, ''));

function winnerOf(before, after) {
  if (before === after) return WINNER.TIE;
  return numericValue(after) > numericValue(before) ? WINNER.AFTER : WINNER.BEFORE;
}

export function buildMatchup(before, after, unit) {
  const both = (pick) => pick(before) !== null && pick(after) !== null;
  const rows = [
    { key: METRIC.PACE, label: `${unit[0].toUpperCase()}${unit.slice(1)} a week`, pick: (part) => pace(part, unit), format: formatRate },
    both((part) => part.contributions) && { key: METRIC.ACTIVE, label: 'Days you showed up', pick: (part) => part.contributions.activeShare, format: formatPercent },
    both((part) => part.contributions) && { key: METRIC.STREAK, label: 'Longest streak, days', pick: (part) => part.contributions.longestStreak, format: formatNumber },
    { key: METRIC.PRS, label: 'PRs merged a month', pick: (part) => part.prs.perMonth, format: formatRate },
    both((part) => part.repos) && { key: METRIC.REPOS, label: 'New repos a month', pick: (part) => part.repos.perMonth, format: formatRate },
  ].filter(Boolean);
  return rows.map((row) => {
    const beforeText = row.format(row.pick(before));
    const afterText = row.format(row.pick(after));
    return { key: row.key, label: row.label, before: beforeText, after: afterText, winner: winnerOf(beforeText, afterText) };
  });
}

export function matchupCaption(rows) {
  if (!rows.length) return null;
  const after = rows.filter((row) => row.winner === WINNER.AFTER).length;
  const before = rows.filter((row) => row.winner === WINNER.BEFORE).length;
  if (after > before) return `After Claude wins ${after} of ${rows.length}.`;
  if (before > after) return `The original wins ${before} of ${rows.length}. Classic sequel.`;
  return 'A draw. Both cuts are good.';
}

export function partOneCaption(before) {
  if (before.commits.sampleSize >= HOUR_SAMPLE_MIN && before.commits.nightShare >= NIGHT_HEAVY) {
    return 'Mostly after dark. The coffee worked overtime.';
  }
  const streak = before.contributions ? before.contributions.longestStreak : 0;
  if (streak >= LONG_STREAK) return `${streak} days in a row, all by hand.`;
  return 'Every line typed by hand.';
}

export function paceCaption(multiplier) {
  if (multiplier === null) return null;
  if (multiplier >= 3) return 'Same hero. Way more plot.';
  if (multiplier >= 1.5) return 'The sequel is bigger. Sequels usually are.';
  if (multiplier >= 1) return 'Same pace, now with a co-star.';
  return 'Fewer scenes, better takes. Critics call that taste.';
}

export function sleepCaption(before, after) {
  if (!before || !after) return null;
  const old = before.commits;
  const now = after.commits;
  if (old.sampleSize < HOUR_SAMPLE_MIN || now.sampleSize < HOUR_SAMPLE_MIN) return null;
  if (now.nightShare - old.nightShare >= SLEEP_SHIFT) return 'Claude has been keeping you up.';
  if (old.nightShare - now.nightShare >= SLEEP_SHIFT) return 'Claude fixed your sleep schedule.';
  if (now.peakHour === old.peakHour) return `Same call time, ${formatHour(now.peakHour)}. Some things never change.`;
  return 'New call time. Same coffee.';
}

export function shareLine(stats) {
  const { before, after, unit, claude } = stats;
  if (before && after && stats.multiplier !== null) {
    return `Before Claude: ${formatRate(pace(before, unit))} ${unit} a week. After Claude: ${formatRate(pace(after, unit))}. My GitHub as a film in two parts:`;
  }
  if (after && claude) {
    return `${formatNumber(claude.total)} commits co-written with Claude since ${formatDay(claude.day)}. My GitHub as a film in two parts:`;
  }
  return `My GitHub is still in Part I: Before Claude. ${formatRate(pace(before, unit))} ${unit} a week, every line by hand. Watch yours:`;
}

function firstClaudeCommit(result) {
  const item = result.items && result.items[0];
  if (!item) return null;
  const firstLine = item.commit.message.split('\n')[0].trim();
  return {
    day: item.commit.author.date.slice(0, 10),
    message: firstLine.length > FIRST_MESSAGE_MAX ? `${firstLine.slice(0, FIRST_MESSAGE_MAX - 1)}…` : firstLine,
    repo: item.repository.name,
    total: result.total_count,
  };
}

export function buildTimeline(days, before, after) {
  const parts = [before, after].filter(Boolean);
  if (!days || !parts.length) return null;
  const bucketDays = timelineBucketDays(parts.reduce((sum, part) => sum + part.length, 0));
  return {
    before: before ? bucketSeries(days, before, bucketDays) : [],
    after: after ? bucketSeries(days, after, bucketDays) : [],
  };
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

export async function loadFilm(rawLogin) {
  const login = rawLogin.trim().replace(/^@/, '');
  if (!isValidUsername(login)) {
    throw new LookupError(LOOKUP_ERROR.INVALID, 'GitHub usernames use letters, numbers and single hyphens.');
  }
  const cached = readCache(login);
  if (cached) return cached;
  const user = await getJson(`${API}/users/${encodeURIComponent(login)}`);
  const canonical = user.login;
  const [claudeResult, days, repos] = await Promise.all([
    getJson(claudeSearchUrl(canonical)),
    getContributions(canonical),
    getJson(`${API}/users/${encodeURIComponent(canonical)}/repos?per_page=${REPO_PAGE}&sort=created&direction=desc`),
  ]);
  const today = todayKey();
  const joinedDay = (user.created_at || CLAUDE_EARLIEST_DAY).slice(0, 10);
  const claude = firstClaudeCommit(claudeResult);
  if (claude) claude.day = earlierDay(claude.day, today);
  const plan = planWindows(claude ? claude.day : null, today, joinedDay);
  const windows = [plan.before, plan.after];
  const fetched = await Promise.all(windows.map((window) => (window
    ? Promise.all([getJson(commitsUrl(canonical, window)), getJson(mergedPrsUrl(canonical, window))])
    : null)));
  const [before, after] = windows.map((window, index) => (window ? partStats(window, days, ...fetched[index], repos) : null));
  const unit = days ? PACE_UNIT.CONTRIBUTIONS : PACE_UNIT.COMMITS;
  const multiplier = paceMultiplier(before, after, unit);
  const matchup = before && after ? buildMatchup(before, after, unit) : [];
  const stats = {
    login: canonical,
    avatarUrl: user.avatar_url,
    unit,
    claude,
    shortBeforeDays: plan.shortBefore ? Math.max(0, daysBetween(joinedDay, claude.day)) : null,
    before,
    after,
    multiplier,
    claudeShare: claude && after && after.commits.total > 0 ? Math.min(1, claude.total / after.commits.total) : null,
    matchup,
    timeline: buildTimeline(days, before, after),
    captions: {
      partOne: before ? partOneCaption(before) : null,
      pace: paceCaption(multiplier),
      matchup: matchupCaption(matchup),
      sleep: sleepCaption(before, after),
    },
  };
  writeCache(canonical, stats);
  return stats;
}
