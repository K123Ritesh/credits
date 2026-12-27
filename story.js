import {
  HOUR_SAMPLE_MIN,
  WINNER,
  formatDay,
  formatHour,
  formatInteger,
  formatMonth,
  formatMultiplier,
  formatNumber,
  formatPercent,
  formatRate,
  pace,
} from './data.js';
import { confetti } from './confetti.js';

const COUNT_UP_MS = 1300;
const DEFAULT_SCENE_MS = 6000;
const HOLD_MS = 220;
const MIN_RESUME_MS = 500;
const BACK_ZONE = 0.3;
const TWIST_BURST_MS = 1700;
const BIG_LEAP = 1.5;
const SCENE_MS = Object.freeze({
  OPENING: 4600,
  TITLE: 4200,
  STATS: 6800,
  TWIST: 7600,
  SOON: 6200,
  CO_STAR: 6000,
  MULTIPLIER: 6200,
  MATCHUP: 7800,
  SLEEP: 6200,
});
const FIELD = Object.freeze({ SUNFLOWER: 'sunflower', PINK: 'pink', ELECTRIC: 'electric', MINT: 'mint', TOMATO: 'tomato' });
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') element.className = value;
    else if (key === 'text') element.textContent = value;
    else if (key.startsWith('on')) element.addEventListener(key.slice(2).toLowerCase(), value);
    else element.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) element.append(child);
  }
  return element;
}

function svg(tag, attrs) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}

function countUp(element, target, format) {
  if (reducedMotion.matches || target <= 0) {
    element.textContent = format(target);
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - start) / COUNT_UP_MS);
    element.textContent = format(target * (1 - Math.pow(1 - progress, 3)));
    if (progress < 1) window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}

const grain = () => h('div', { class: 'grain', 'aria-hidden': 'true' });
const frame = () => h('div', { class: 'frame', 'aria-hidden': 'true' });

function silentScene(className, ...children) {
  return h('section', { class: `scene era-bc ${className}` }, frame(), h('div', { class: 'scene-body' }, ...children), grain());
}

function colorScene(field, className, ...children) {
  return h('section', { class: `scene era-ac field-${field} ${className}` }, h('div', { class: 'scene-body' }, ...children));
}

function timeline(series, label) {
  const values = [...series.before, ...series.after];
  const max = Math.max(...values, Number.EPSILON);
  const bar = (value, className) => h('span', { class: className, style: `--v:${(value / max).toFixed(3)}` });
  return h('div', { class: 'timeline', role: 'img', 'aria-label': label },
    series.before.map((value) => bar(value, 'tl-bar is-before')),
    series.after.map((value, index) => (index === 0
      ? h('span', { class: 'tl-bar is-after is-first', style: `--v:${(value / max).toFixed(3)}`, 'data-label': 'Claude joins' })
      : bar(value, 'tl-bar is-after'))));
}

function openingScene(stats) {
  const element = h('section', { class: 'scene scene-opening' },
    h('div', { class: 'opening-half opening-bc era-bc' },
      h('p', { class: 'opening-presents', text: `@${stats.login} presents` }),
      h('p', { class: 'opening-part', text: 'Part I' }),
      h('p', { class: 'opening-era', text: 'Before Claude' }),
      grain()),
    h('div', { class: 'opening-half opening-ac' },
      h('p', { class: 'opening-part', text: 'Part II' }),
      h('p', { class: 'opening-era', text: 'After Claude' }),
      h('p', { class: 'opening-tagline', text: stats.after ? 'A film in two parts' : 'A film in two parts. One is still filming.' })),
    h('img', { class: 'avatar', src: stats.avatarUrl, alt: '', width: '104', height: '104' }));
  return { element, duration: SCENE_MS.OPENING };
}

function partOneTitleScene(stats) {
  const { before, after } = stats;
  if (!before) {
    return {
      element: silentScene('scene-title',
        h('p', { class: 'silent-kicker', text: 'Part I' }),
        h('p', { class: 'intertitle', text: 'Before Claude' }),
        h('p', { class: 'silent-line', text: `It lasted ${formatNumber(stats.shortBeforeDays)} days.` }),
        h('p', { class: 'silent-aside', text: 'You met Claude almost as soon as you joined GitHub.' })),
      duration: SCENE_MS.TITLE,
    };
  }
  return {
    element: silentScene('scene-title',
      h('p', { class: 'silent-kicker', text: 'Part I' }),
      h('p', { class: 'intertitle', text: 'Before Claude' }),
      h('p', { class: 'silent-line', text: `${formatMonth(before.start)} to ${formatMonth(before.end)}` }),
      h('p', { class: 'silent-aside', text: after ? 'Our hero codes alone.' : 'Our hero codes alone. Still.' })),
    duration: SCENE_MS.TITLE,
  };
}

function partOneStatsScene(stats) {
  const { before, unit } = stats;
  if (!before) return null;
  const number = h('p', { class: 'silent-big', text: '0' });
  const facts = [
    before.contributions && `Showed up ${formatPercent(before.contributions.activeShare)} of days`,
    before.contributions && before.contributions.longestStreak > 1 && `Longest streak: ${before.contributions.longestStreak} days`,
    `${formatRate(before.prs.perMonth)} pull requests merged a month`,
    before.commits.sampleSize >= HOUR_SAMPLE_MIN && `Peak hour: ${formatHour(before.commits.peakHour)}`,
  ].filter(Boolean);
  const element = silentScene('scene-stats',
    h('p', { class: 'silent-kicker', text: 'In those days' }),
    number,
    h('p', { class: 'silent-line', text: `${unit} a week` }),
    stats.timeline ? timeline({ before: stats.timeline.before, after: [] }, 'Activity before Claude') : null,
    h('ul', { class: 'silent-facts' }, facts.map((fact) => h('li', { text: fact }))),
    h('p', { class: 'silent-aside', text: stats.captions.partOne }));
  return { element, duration: SCENE_MS.STATS, enter: () => countUp(number, pace(before, unit), formatRate) };
}

function comingSoonScene() {
  const element = silentScene('scene-soon',
    h('p', { class: 'silent-kicker', text: 'Part II' }),
    h('p', { class: 'intertitle', text: 'After Claude' }),
    h('p', { class: 'silent-aside', text: 'Not filmed yet. It starts with your first commit co-written with Claude.' }),
    h('p', { class: 'stamp', text: 'Coming soon' }));
  return { element, duration: SCENE_MS.SOON };
}

function twistScene(stats) {
  const { claude, after } = stats;
  if (!claude || !after) return comingSoonScene();
  const color = h('div', { class: 'twist-color field-sunflower' },
    h('p', { class: 'twist-kicker', text: 'Plot twist' }),
    h('p', { class: 'twist-title', text: 'Claude joined the cast.' }),
    h('p', { class: 'lede' }, 'First scene together: ', h('strong', { text: `“${claude.message}”` }), ` in ${claude.repo}.`),
    stats.timeline ? timeline(stats.timeline, 'Activity before and after Claude joined') : null);
  const element = h('section', { class: 'scene scene-twist', style: `--burst-delay:${TWIST_BURST_MS}ms` },
    h('div', { class: 'twist-grey era-bc' }, frame(), h('p', { class: 'intertitle', text: `Then, on ${formatDay(claude.day)}…` }), grain()),
    color);
  let timer = 0;
  return {
    element,
    duration: SCENE_MS.TWIST,
    enter: () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => confetti(element), reducedMotion.matches ? 0 : TWIST_BURST_MS);
    },
    leave: () => window.clearTimeout(timer),
  };
}

function coStarScene(stats) {
  const { claude, after } = stats;
  if (!claude || !after) return null;
  const number = h('p', { class: 'big', text: '0' });
  const element = colorScene(FIELD.PINK, 'scene-costar',
    h('p', { class: 'part-label', text: 'Part II' }),
    h('p', { class: 'era-title', text: 'After Claude' }),
    h('p', { class: 'dates', text: `${formatMonth(after.start)} to today, ${formatNumber(after.length)} days` }),
    number,
    h('p', { class: 'lede', text: 'commits co-written with Claude' }),
    stats.claudeShare !== null ? h('p', { class: 'caption', text: `${formatPercent(stats.claudeShare)} of everything you committed since.` }) : null);
  return { element, duration: SCENE_MS.CO_STAR, enter: () => countUp(number, claude.total, formatInteger) };
}

function versusRow(label, value, max, className) {
  return h('li', { class: className },
    h('span', { class: 'vb-label', text: label }),
    h('span', { class: 'vb-track' }, h('span', { class: 'vb-fill', style: `--w:${((value / max) * 100).toFixed(1)}%` })),
    h('span', { class: 'vb-value', text: formatRate(value) }));
}

function multiplierScene(stats) {
  const { before, after, unit, multiplier } = stats;
  if (multiplier === null) return null;
  const old = pace(before, unit);
  const now = pace(after, unit);
  const max = Math.max(old, now, Number.EPSILON);
  const number = h('p', { class: 'big mega', text: formatMultiplier(1) });
  const element = colorScene(FIELD.ELECTRIC, 'scene-multiplier',
    number,
    h('p', { class: 'lede', text: `${unit} a week, compared with before Claude` }),
    h('ul', { class: 'versus-bars' }, versusRow('Before', old, max, 'is-before'), versusRow('After', now, max, 'is-after')),
    h('p', { class: 'caption', text: stats.captions.pace }));
  return {
    element,
    duration: SCENE_MS.MULTIPLIER,
    enter: () => {
      countUp(number, multiplier, formatMultiplier);
      if (multiplier >= BIG_LEAP) confetti(element);
    },
  };
}

const winClass = (row, side) => {
  if (row.winner === WINNER.TIE) return 'is-tie';
  return row.winner === side ? 'is-win' : 'is-lose';
};

function matchupScene(stats) {
  if (!stats.matchup.length) return null;
  const element = colorScene(FIELD.MINT, 'scene-matchup',
    h('p', { class: 'era-title small', text: 'Before vs after' }),
    h('table', { class: 'matchup' },
      h('thead', {}, h('tr', {},
        h('th', { scope: 'col', class: 'measure-head', text: 'Measure' }),
        h('th', { scope: 'col', class: 'col-before', text: 'Before' }),
        h('th', { scope: 'col', class: 'col-after', text: 'After' }))),
      h('tbody', {}, stats.matchup.map((row) => h('tr', {},
        h('th', { scope: 'row', text: row.label }),
        h('td', { class: winClass(row, WINNER.BEFORE) }, h('span', { text: row.before })),
        h('td', { class: winClass(row, WINNER.AFTER) }, h('span', { text: row.after })))))),
    h('p', { class: 'caption', text: stats.captions.matchup }));
  return { element, duration: SCENE_MS.MATCHUP };
}

function clock(hours, peakHour, className) {
  const max = Math.max(1, ...hours);
  const root = svg('svg', { viewBox: '-100 -100 200 200', class: `clock ${className}`, 'aria-hidden': 'true' });
  root.append(svg('circle', { r: '26', class: 'clock-face' }));
  hours.forEach((count, hour) => {
    const length = 5 + (count / max) * 62;
    root.append(svg('rect', {
      x: '-4', y: String(-32 - length), width: '8', height: String(length), rx: '4',
      transform: `rotate(${hour * 15})`, class: hour === peakHour ? 'clock-bar is-peak' : 'clock-bar', style: `--h:${hour}`,
    }));
  });
  return root;
}

function sleepScene(stats) {
  if (!stats.captions.sleep) return null;
  const old = stats.before.commits;
  const now = stats.after.commits;
  const element = colorScene(FIELD.TOMATO, 'scene-sleep',
    h('p', { class: 'era-title small', text: 'Call time' }),
    h('div', { class: 'clocks' },
      h('figure', {}, clock(old.hours, old.peakHour, 'is-before'),
        h('figcaption', {}, h('span', { text: 'Before' }), h('strong', { text: formatHour(old.peakHour) }))),
      h('figure', {}, clock(now.hours, now.peakHour, 'is-after'),
        h('figcaption', {}, h('span', { text: 'After' }), h('strong', { text: formatHour(now.peakHour) })))),
    h('p', { class: 'caption', text: stats.captions.sleep }),
    h('p', { class: 'footnote', text: `Peak hour from your latest ${old.sampleSize} and ${now.sampleSize} public commits in each part, in your time zone.` }));
  return { element, duration: SCENE_MS.SLEEP };
}

export function buildScenes(stats, posterScene) {
  return [openingScene, partOneTitleScene, partOneStatsScene, twistScene, coStarScene, multiplierScene, matchupScene, sleepScene]
    .map((build) => build(stats))
    .filter(Boolean)
    .concat(posterScene);
}

const isControl = (target) => target instanceof Element && Boolean(target.closest('a, button, input'));

export function playStory(stage, scenes, onExit) {
  let index = -1;
  let timer = 0;
  let holdTimer = 0;
  let startedAt = 0;
  let remaining = 0;
  let pressedAt = 0;
  let paused = false;
  const autoplay = !reducedMotion.matches;
  const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, scenes.map(() => h('span', {}, h('i'))));
  const live = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const layer = h('div', { class: 'scenes' }, scenes.map((item) => item.element));
  stage.replaceChildren(layer, progress, live);
  stage.classList.add('is-playing');

  function schedule(ms) {
    window.clearTimeout(timer);
    remaining = ms;
    startedAt = performance.now();
    if (autoplay && ms > 0) timer = window.setTimeout(() => show(index + 1), ms);
  }

  function show(next) {
    if (next < 0 || next >= scenes.length || next === index) return;
    const previous = scenes[index];
    if (previous) {
      previous.element.classList.remove('is-active');
      if (previous.leave) previous.leave();
    }
    index = next;
    const current = scenes[index];
    const duration = current.duration ?? DEFAULT_SCENE_MS;
    current.element.classList.add('is-active');
    [...progress.children].forEach((bar, barIndex) => {
      bar.classList.toggle('is-done', barIndex < index || (barIndex === index && (!autoplay || duration === 0)));
      bar.classList.toggle('is-current', barIndex === index && autoplay && duration > 0);
      if (barIndex === index) {
        bar.style.setProperty('--dur', `${duration}ms`);
        const fill = bar.firstChild;
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
      }
    });
    paused = false;
    stage.classList.remove('is-paused');
    live.textContent = `Scene ${index + 1} of ${scenes.length}`;
    if (current.enter) current.enter();
    schedule(duration);
  }

  function pause() {
    if (paused || remaining <= 0) return;
    paused = true;
    window.clearTimeout(timer);
    remaining -= performance.now() - startedAt;
    stage.classList.add('is-paused');
  }

  function resume() {
    if (!paused) return;
    paused = false;
    stage.classList.remove('is-paused');
    schedule(Math.max(MIN_RESUME_MS, remaining));
  }

  function onDown(event) {
    if (isControl(event.target)) return;
    pressedAt = performance.now();
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(pause, HOLD_MS);
  }

  function onUp(event) {
    if (!pressedAt || isControl(event.target)) return;
    window.clearTimeout(holdTimer);
    const held = performance.now() - pressedAt;
    pressedAt = 0;
    if (held >= HOLD_MS) {
      resume();
      return;
    }
    const rect = stage.getBoundingClientRect();
    show(event.clientX - rect.left < rect.width * BACK_ZONE ? index - 1 : index + 1);
  }

  function onCancel() {
    window.clearTimeout(holdTimer);
    pressedAt = 0;
    resume();
  }

  function onKey(event) {
    if (event.target instanceof Element && event.target.closest('input, textarea')) return;
    if (event.key === 'ArrowRight' || event.key === ' ') {
      event.preventDefault();
      show(index + 1);
    } else if (event.key === 'ArrowLeft') {
      show(index - 1);
    } else if (event.key === 'Escape') {
      stop();
      onExit();
    }
  }

  function onVisibility() {
    if (document.hidden) pause();
    else resume();
  }

  function stop() {
    window.clearTimeout(timer);
    window.clearTimeout(holdTimer);
    stage.removeEventListener('pointerdown', onDown);
    stage.removeEventListener('pointerup', onUp);
    stage.removeEventListener('pointercancel', onCancel);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisibility);
    const current = scenes[index];
    if (current && current.leave) current.leave();
    stage.classList.remove('is-playing', 'is-paused');
  }

  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onCancel);
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);
  show(0);
  return { next: () => show(index + 1), stop };
}
