import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PACE_UNIT,
  WINNER,
  bucketSeries,
  buildMatchup,
  contributionStats,
  daysBetween,
  formatMultiplier,
  formatRate,
  hourStats,
  isValidUsername,
  matchupCaption,
  paceCaption,
  paceMultiplier,
  planWindows,
  reposCreated,
  shareLine,
  shiftDay,
  sleepCaption,
} from '../data.js';

const day = (date, count) => ({ date, count, level: count > 0 ? 1 : 0 });

function part(overrides = {}) {
  return {
    start: '2024-03-01',
    end: '2025-02-28',
    length: 365,
    contributions: { total: 520, perWeek: 10, activeShare: 0.5, longestStreak: 9, busiestDay: null },
    commits: { total: 300, perWeek: 6, sampleSize: 100, peakHour: 23, nightShare: 0.4, hours: [] },
    prs: { merged: 24, perMonth: 2 },
    repos: { created: 6, perMonth: 0.5 },
    ...overrides,
  };
}

test('day math crosses months and leap days', () => {
  assert.equal(shiftDay('2024-03-01', -1), '2024-02-29');
  assert.equal(shiftDay('2025-12-31', 1), '2026-01-01');
  assert.equal(daysBetween('2025-03-09', '2026-12-27'), 658);
});

test('windows: the year before the first Claude commit, then everything since', () => {
  const plan = planWindows('2025-03-09', '2026-12-27', '2010-01-01');
  assert.deepEqual(plan.before, { start: '2024-03-09', end: '2025-03-08' });
  assert.deepEqual(plan.after, { start: '2025-03-09', end: '2026-12-27' });
  assert.equal(plan.shortBefore, false);
});

test('windows: a late joiner gets a shorter Part I, a brand new one gets none', () => {
  assert.equal(planWindows('2025-03-09', '2026-12-27', '2024-12-01').before.start, '2024-12-01');
  const fresh = planWindows('2025-03-09', '2026-12-27', '2025-03-01');
  assert.equal(fresh.before, null);
  assert.equal(fresh.shortBefore, true);
});

test('windows: no Claude means Part I is the last 365 days and Part II is not filmed', () => {
  const plan = planWindows(null, '2026-12-27', '2010-01-01');
  assert.deepEqual(plan.before, { start: '2025-12-28', end: '2026-12-27' });
  assert.equal(plan.after, null);
});

test('contribution stats stay inside the window', () => {
  const days = [day('2025-02-28', 50), day('2025-03-01', 2), day('2025-03-02', 0), day('2025-03-03', 4), day('2025-03-04', 1), day('2025-03-08', 9)];
  const stats = contributionStats(days, { start: '2025-03-01', end: '2025-03-07' });
  assert.equal(stats.total, 7);
  assert.equal(stats.perWeek, 7);
  assert.equal(stats.longestStreak, 2);
  assert.deepEqual(stats.busiestDay, { date: '2025-03-03', count: 4 });
});

test('timeline buckets are per-day averages, so a short last bucket is not a dip', () => {
  const days = Array.from({ length: 10 }, (_, index) => day(shiftDay('2025-01-01', index), 2));
  assert.deepEqual(bucketSeries(days, { start: '2025-01-01', end: '2025-01-10' }, 7), [2, 2]);
});

test('peak hour and night share come from the commit sample', () => {
  const at = (hour) => new Date(2025, 0, 1, hour).toISOString();
  const stats = hourStats([at(23), at(23), at(1), at(14), 'nope']);
  assert.equal(stats.sampleSize, 4);
  assert.equal(stats.peakHour, 23);
  assert.equal(stats.nightShare, 0.75);
});

test('new repos are counted only when the repo page reaches back far enough', () => {
  const repos = [
    { fork: false, created_at: '2025-06-01T00:00:00Z' },
    { fork: true, created_at: '2025-05-01T00:00:00Z' },
    { fork: false, created_at: '2023-01-01T00:00:00Z' },
  ];
  assert.equal(reposCreated(repos, { start: '2025-01-01', end: '2025-12-31' }).created, 1);
  const fullPage = Array.from({ length: 100 }, () => ({ fork: false, created_at: '2025-06-01T00:00:00Z' }));
  assert.equal(reposCreated(fullPage, { start: '2025-01-01', end: '2025-12-31' }), null);
});

test('multiplier needs both parts and a real Part II', () => {
  const before = part();
  const after = part({ length: 300, contributions: { ...part().contributions, perWeek: 30 } });
  assert.equal(paceMultiplier(before, after, PACE_UNIT.CONTRIBUTIONS), 3);
  assert.equal(paceMultiplier(before, { ...after, length: 5 }, PACE_UNIT.CONTRIBUTIONS), null);
  assert.equal(paceMultiplier(null, after, PACE_UNIT.CONTRIBUTIONS), null);
  assert.equal(paceMultiplier(part({ contributions: { ...part().contributions, perWeek: 0 } }), after, PACE_UNIT.CONTRIBUTIONS), null);
});

test('matchup picks winners on the shown numbers and skips rows without data', () => {
  const before = part();
  const after = part({ contributions: { ...part().contributions, perWeek: 22, activeShare: 0.5 }, prs: { merged: 1, perMonth: 1 }, repos: null });
  const rows = buildMatchup(before, after, PACE_UNIT.CONTRIBUTIONS);
  assert.deepEqual(rows.map((row) => row.winner), [WINNER.AFTER, WINNER.TIE, WINNER.TIE, WINNER.BEFORE]);
  assert.equal(rows.find((row) => row.key === 'repos'), undefined);
  assert.equal(matchupCaption(rows), 'A draw. Both cuts are good.');
});

test('captions stay upbeat whichever way the numbers go', () => {
  assert.equal(paceCaption(3.4), 'Same hero. Way more plot.');
  assert.match(paceCaption(0.7), /taste/);
  assert.equal(paceCaption(null), null);
  const night = part();
  const day = part({ commits: { ...part().commits, nightShare: 0.1, peakHour: 15 } });
  assert.equal(sleepCaption(night, day), 'Claude fixed your sleep schedule.');
  assert.equal(sleepCaption(day, night), 'Claude has been keeping you up.');
  assert.equal(sleepCaption(night, part({ commits: { ...part().commits, sampleSize: 3 } })), null);
});

test('share line matches the film the person got', () => {
  const before = part();
  const after = part({ contributions: { ...part().contributions, perWeek: 25 } });
  const claude = { day: '2025-03-09', total: 812, message: 'x', repo: 'y' };
  assert.equal(shareLine({ before, after, claude, unit: PACE_UNIT.CONTRIBUTIONS, multiplier: 2.5 }),
    'Before Claude: 10 contributions a week. After Claude: 25. My GitHub as a film in two parts:');
  assert.match(shareLine({ before: null, after, claude, unit: PACE_UNIT.CONTRIBUTIONS, multiplier: null }), /^812 commits co-written with Claude since 9 Mar 2025/);
  assert.match(shareLine({ before, after: null, claude: null, unit: PACE_UNIT.CONTRIBUTIONS, multiplier: null }), /still in Part I/);
});

test('formats and usernames', () => {
  assert.equal(formatRate(8.66), '8.7');
  assert.equal(formatRate(222.4), '222');
  assert.equal(formatMultiplier(2.037), '2.0×');
  assert.equal(formatMultiplier(12.4), '12×');
  assert.ok(isValidUsername('K123Ritesh'));
  assert.ok(!isValidUsername('bad--name'));
});
