import { WEEKDAYS, YEAR, formatDayKey, formatHour, formatNumber, formatPercent } from './data.js';

const COUNT_UP_MS = 1300;
const CREDIT_ROLL_PX_PER_SECOND = 46;
const FIELD = Object.freeze({ INK: 'ink', MUSTARD: 'mustard', COBALT: 'cobalt', TEAL: 'teal', BONE: 'bone', TOMATO: 'tomato' });
const SHAPE = Object.freeze({ SUN: 'sun', BAR: 'bar', HALF: 'half', RING: 'ring', NONE: 'none' });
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

function countUp(element, target, format = formatNumber) {
  if (reducedMotion.matches || target <= 0) {
    element.textContent = format(target);
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - start) / COUNT_UP_MS);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = format(Math.round(target * eased));
    if (progress < 1) window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}

function scene(field, shape, ...children) {
  return h('section', { class: `scene field-${field}`, 'data-shape': shape },
    shape === SHAPE.NONE ? null : h('div', { class: `shape shape-${shape}`, 'aria-hidden': 'true' }),
    h('div', { class: 'scene-body' }, ...children));
}

function openingScene(stats) {
  const body = scene(FIELD.INK, SHAPE.RING,
    h('img', { class: 'avatar', src: stats.avatarUrl, alt: '', width: '96', height: '96' }),
    h('p', { class: 'kicker', text: `@${stats.login} presents` }),
    h('p', { class: 'title-card', text: 'A year in code' }),
    h('p', { class: 'big year', text: String(YEAR) }),
    h('p', { class: 'hint', text: 'Tap to continue' }));
  return { element: body, opening: true };
}

function heatmap(days) {
  const grid = h('div', { class: 'heatmap', role: 'img', 'aria-label': `Contribution calendar for ${YEAR}` });
  if (!days.length) return grid;
  const [year, month, date] = days[0].date.split('-').map(Number);
  const offset = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  for (let i = 0; i < offset; i++) grid.append(h('span', { class: 'cell is-empty' }));
  days.forEach((day, index) => {
    grid.append(h('span', { class: 'cell', 'data-level': String(Math.min(4, day.level || 0)), style: `--i:${Math.floor((index + offset) / 7)}` }));
  });
  return grid;
}

function contributionsScene(stats) {
  const { contributions } = stats;
  if (!contributions) return null;
  const number = h('p', { class: 'big', text: '0' });
  const element = scene(FIELD.MUSTARD, SHAPE.NONE,
    h('p', { class: 'kicker', text: 'Scenes shot this year' }),
    number,
    h('p', { class: 'lede', text: `contributions across ${formatNumber(contributions.activeDays)} days` }),
    heatmap(contributions.days));
  return { element, enter: () => countUp(number, contributions.total) };
}

function streakScene(stats) {
  const { contributions } = stats;
  if (!contributions || contributions.longestStreak < 1) return null;
  const number = h('p', { class: 'big', text: '0' });
  const lines = [];
  if (contributions.busiestDay) {
    lines.push(h('li', { text: `Biggest day: ${formatDayKey(contributions.busiestDay.date)}, ${formatNumber(contributions.busiestDay.count)} contributions` }));
  }
  if (contributions.favoriteWeekday !== null) lines.push(h('li', { text: `Favourite day to shoot: ${WEEKDAYS[contributions.favoriteWeekday]}` }));
  const element = scene(FIELD.COBALT, SHAPE.BAR,
    h('p', { class: 'kicker', text: 'The longest take' }),
    number,
    h('p', { class: 'lede', text: contributions.longestStreak === 1 ? 'day, your longest streak' : 'days in a row, your longest streak' }),
    h('ul', { class: 'facts' }, lines));
  return { element, enter: () => countUp(number, contributions.longestStreak) };
}

function clock(hours, peakHour) {
  const max = Math.max(1, ...hours);
  const root = svg('svg', { viewBox: '-120 -120 240 240', class: 'clock', role: 'img', 'aria-label': 'Commits by hour of day' });
  root.append(svg('circle', { r: '34', class: 'clock-face' }));
  hours.forEach((count, hour) => {
    const length = 6 + (count / max) * 70;
    const bar = svg('rect', {
      x: '-4', y: String(-40 - length), width: '8', height: String(length), rx: '4',
      transform: `rotate(${hour * 15})`, class: hour === peakHour ? 'clock-bar is-peak' : 'clock-bar', style: `--h:${hour}`,
    });
    root.append(bar);
  });
  for (const [hour, label] of [[0, '12a'], [6, '6a'], [12, '12p'], [18, '6p']]) {
    const angle = (hour * 15 - 90) * (Math.PI / 180);
    const text = svg('text', { x: String(Math.cos(angle) * 18), y: String(Math.sin(angle) * 18 + 4), class: 'clock-label' });
    text.textContent = label;
    root.append(text);
  }
  return root;
}

function hoursScene(stats) {
  if (stats.rhythm.peakHour === null || stats.commits.sampleSize < 5) return null;
  const night = stats.rhythm.nightShare;
  const element = scene(FIELD.TEAL, SHAPE.NONE,
    h('p', { class: 'kicker', text: 'Call time' }),
    clock(stats.commits.hours, stats.rhythm.peakHour),
    h('p', { class: 'big medium', text: formatHour(stats.rhythm.peakHour) }),
    h('p', { class: 'lede', text: `is when most of your commits land. ${formatPercent(night)} came after 10 pm.` }),
    h('p', { class: 'footnote', text: `From ${stats.commits.sampleSize} of your ${YEAR} commits, in your time zone.` }));
  return { element };
}

function aiScene(stats) {
  if (stats.commits.total < 1) return null;
  const { ai } = stats;
  const number = h('p', { class: 'big', text: '0%' });
  const max = Math.max(1, ...ai.byCoauthor.map((coauthor) => coauthor.count));
  const bars = h('ul', { class: 'bars' }, ai.byCoauthor.map((coauthor) =>
    h('li', {},
      h('span', { class: 'bar-name', text: coauthor.name }),
      h('span', { class: 'bar-track' }, h('span', { class: 'bar-fill', style: `--w:${(coauthor.count / max) * 100}%` })),
      h('span', { class: 'bar-count', text: formatNumber(coauthor.count) }))));
  const lede = ai.total > 0
    ? `of your ${formatNumber(stats.commits.total)} commits credit an AI co-writer.`
    : 'AI co-writers credited this year. Every line, yours.';
  const element = scene(FIELD.BONE, SHAPE.SUN,
    h('p', { class: 'kicker', text: 'Co-starring' }),
    number,
    h('p', { class: 'lede', text: lede }),
    bars,
    h('p', { class: 'footnote', text: 'Counted from Co-authored-by lines in public commits.' }));
  return { element, enter: () => countUp(number, Math.round(ai.share * 100), (value) => `${value}%`) };
}

function shippingScene(stats) {
  const cells = [
    [stats.prs.merged, 'pull requests merged'],
    [stats.prs.opened, 'pull requests opened'],
    [stats.repos.created, 'new repos'],
    [stats.repos.stars, 'stars on your repos'],
  ];
  const element = scene(FIELD.TOMATO, SHAPE.HALF,
    h('p', { class: 'kicker', text: 'What made the final cut' }),
    h('dl', { class: 'stat-grid' }, cells.map(([value, label]) => h('div', {}, h('dt', { text: label }), h('dd', { text: formatNumber(value) })))),
    stats.repos.languages.length
      ? h('p', { class: 'lede' }, 'Mostly in ', h('strong', { text: stats.repos.languages.map((language) => language.name).join(', ') }))
      : null);
  return { element };
}

function creditsScene(stats, onDone) {
  const roll = h('div', { class: 'roll' },
    stats.credits.map((line) => h('div', { class: 'credit' }, h('p', { class: 'credit-role', text: line.role }), h('p', { class: 'credit-name', text: line.name }))),
    h('div', { class: 'credit-end' },
      h('p', { class: 'credit-role', text: `@${stats.login} in` }),
      h('p', { class: 'credit-title', text: stats.archetype.title }),
      h('p', { class: 'credit-role', text: `${stats.archetype.genre[0].toUpperCase()}${stats.archetype.genre.slice(1)}, ${YEAR}` })));
  const element = h('section', { class: 'scene field-ink scene-credits' }, roll);
  let timer = 0;
  return {
    element,
    enter: () => {
      roll.style.animation = 'none';
      void roll.offsetHeight;
      const distance = roll.scrollHeight + element.clientHeight;
      const seconds = distance / CREDIT_ROLL_PX_PER_SECOND;
      roll.style.setProperty('--roll-from', `${element.clientHeight}px`);
      roll.style.setProperty('--roll-to', `${-roll.scrollHeight + element.clientHeight * 0.32}px`);
      roll.style.animation = reducedMotion.matches ? 'none' : `roll ${seconds * 0.72}s linear forwards`;
      window.clearTimeout(timer);
      if (!reducedMotion.matches) timer = window.setTimeout(onDone, seconds * 720 + 900);
    },
    leave: () => window.clearTimeout(timer),
  };
}

export function buildScenes(stats, posterScene, goNext) {
  return [
    openingScene(stats),
    contributionsScene(stats),
    streakScene(stats),
    hoursScene(stats),
    aiScene(stats),
    shippingScene(stats),
    creditsScene(stats, goNext),
    posterScene,
  ].filter(Boolean);
}

export function playStory(stage, scenes, onExit) {
  let index = -1;
  const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, scenes.map(() => h('span')));
  const live = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const layer = h('div', { class: 'scenes' }, scenes.map((item) => item.element));
  stage.replaceChildren(layer, progress, live);
  stage.classList.add('is-playing');

  function show(next) {
    if (next < 0 || next >= scenes.length || next === index) return;
    const previous = scenes[index];
    if (previous) {
      previous.element.classList.remove('is-active');
      if (previous.leave) previous.leave();
    }
    index = next;
    const current = scenes[index];
    current.element.classList.add('is-active');
    [...progress.children].forEach((bar, barIndex) => bar.classList.toggle('is-done', barIndex <= index));
    live.textContent = `Scene ${index + 1} of ${scenes.length}`;
    if (current.opening) stage.classList.add('is-letterboxed');
    if (current.enter) current.enter();
  }

  function onTap(event) {
    if (event.target.closest('a, button, input')) return;
    const rect = stage.getBoundingClientRect();
    show(event.clientX - rect.left < rect.width * 0.3 ? index - 1 : index + 1);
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

  function stop() {
    stage.removeEventListener('click', onTap);
    document.removeEventListener('keydown', onKey);
    const current = scenes[index];
    if (current && current.leave) current.leave();
    stage.classList.remove('is-playing', 'is-letterboxed');
  }

  stage.addEventListener('click', onTap);
  document.addEventListener('keydown', onKey);
  show(0);
  return { next: () => show(index + 1), stop };
}
