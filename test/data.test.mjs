import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPE,
  buildCredits,
  computeContributionStats,
  formatHour,
  isValidUsername,
  pickArchetype,
  rhythm,
  summarizeAi,
  summarizeRepos,
  timeHistograms,
} from '../data.js';

const day = (date, count) => ({ date, count, level: count > 0 ? 1 : 0 });

function baseStats(overrides = {}) {
  return {
    login: 'octo',
    ai: summarizeAi(100, {}),
    rhythm: { peakHour: 14, nightShare: 0.1, earlyShare: 0.1, weekendShare: 0.1 },
    commits: { total: 100, sampleSize: 100 },
    contributions: { total: 300, activeDays: 120, longestStreak: 6, busiestDay: { date: '2026-03-14', count: 22 }, favoriteWeekday: 2, days: [] },
    prs: { opened: 20, merged: 15 },
    repos: { created: 2, stars: 40, languages: [{ name: 'Go', count: 3 }], languageTotal: 1, top: { name: 'tool', stars: 30 } },
    ...overrides,
  };
}

test('contribution stats: total, streak, busiest day, weekday, future days ignored', () => {
  const days = [
    day('2025-12-31', 50),
    day('2026-01-01', 1),
    day('2026-01-02', 3),
    day('2026-01-03', 0),
    day('2026-01-04', 2),
    day('2026-01-05', 2),
    day('2026-01-06', 2),
    day('2026-12-31', 99),
  ];
  const stats = computeContributionStats(days, '2026-12-27');
  assert.equal(stats.total, 10);
  assert.equal(stats.activeDays, 5);
  assert.equal(stats.longestStreak, 3);
  assert.deepEqual(stats.busiestDay, { date: '2026-01-02', count: 3 });
  assert.equal(stats.days.length, 6);
});

test('a quiet year has no busiest day or favourite weekday', () => {
  const stats = computeContributionStats([day('2026-01-01', 0)], '2026-12-27');
  assert.equal(stats.busiestDay, null);
  assert.equal(stats.favoriteWeekday, null);
});

test('rhythm shares come from the commit time sample', () => {
  const hours = new Array(24).fill(0);
  hours[23] = 6;
  hours[14] = 4;
  const weekdays = [3, 1, 1, 1, 1, 1, 2];
  const beat = rhythm({ hours, weekdays, size: 10 });
  assert.equal(beat.peakHour, 23);
  assert.equal(beat.nightShare, 0.6);
  assert.equal(beat.weekendShare, 0.5);
  assert.equal(timeHistograms(['not a date']).hours.reduce((a, b) => a + b, 0), 0);
});

test('AI co-author share is capped at the commit total and led by the biggest', () => {
  const ai = summarizeAi(100, { claude: 30, copilot: 5, cursor: 0 });
  assert.equal(ai.total, 35);
  assert.equal(ai.share, 0.35);
  assert.equal(ai.lead.name, 'Claude');
  assert.equal(summarizeAi(10, { claude: 9, copilot: 9 }).total, 10);
  assert.equal(summarizeAi(0, {}).lead, null);
});

test('repos: forks ignored, this year only for languages, top repo by stars', () => {
  const repos = summarizeRepos([
    { name: 'a', fork: false, language: 'Go', pushed_at: '2026-05-01', created_at: '2026-02-01', stargazers_count: 12 },
    { name: 'b', fork: false, language: 'Go', pushed_at: '2026-06-01', created_at: '2024-02-01', stargazers_count: 40 },
    { name: 'c', fork: false, language: 'Rust', pushed_at: '2025-06-01', created_at: '2025-02-01', stargazers_count: 99 },
    { name: 'd', fork: true, language: 'Python', pushed_at: '2026-06-01', created_at: '2026-02-01', stargazers_count: 500 },
  ]);
  assert.deepEqual(repos.languages, [{ name: 'Go', count: 2 }]);
  assert.equal(repos.created, 1);
  assert.equal(repos.stars, 151);
  assert.deepEqual(repos.top, { name: 'b', stars: 40 });
});

test('archetypes pick the strongest trait first', () => {
  assert.equal(pickArchetype(baseStats({ ai: summarizeAi(100, { claude: 40 }) })).key, ARCHETYPE.DIRECTOR);
  assert.match(pickArchetype(baseStats({ ai: summarizeAi(100, { claude: 40 }) })).title, /Claude/);
  assert.equal(pickArchetype(baseStats({ rhythm: { peakHour: 23, nightShare: 0.5, earlyShare: 0, weekendShare: 0 } })).key, ARCHETYPE.NIGHT_OWL);
  assert.equal(pickArchetype(baseStats({ commits: { total: 5, sampleSize: 5 }, rhythm: { peakHour: 23, nightShare: 1, earlyShare: 0, weekendShare: 0 } })).key, ARCHETYPE.STEADY);
  assert.equal(pickArchetype(baseStats()).key, ARCHETYPE.STEADY);
});

test('credits list AI co-writers only when they appear', () => {
  const plain = buildCredits(baseStats());
  assert.equal(plain[0].name, '@octo');
  assert.ok(!plain.some((line) => line.role === 'Co-written by'));
  const withAi = buildCredits(baseStats({ ai: summarizeAi(100, { claude: 30, cursor: 2 }) }));
  assert.deepEqual(withAi.filter((line) => line.role === 'Co-written by').map((line) => line.name), ['Claude, 30 commits', 'Cursor, 2 commits']);
});

test('usernames and hours', () => {
  assert.ok(isValidUsername('K123Ritesh'));
  assert.ok(!isValidUsername('bad--name'));
  assert.ok(!isValidUsername('-x'));
  assert.equal(formatHour(0), '12 am');
  assert.equal(formatHour(23), '11 pm');
});
