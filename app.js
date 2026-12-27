import { LOOKUP_ERROR, SITE_URL, YEAR, formatPercent, loadYear } from './data.js';
import { buildScenes, h, playStory } from './story.js';
import { canvasToBlob, drawPoster } from './poster.js';

const TOAST_MS = 2800;
const $ = (id) => document.getElementById(id);
const stage = $('stage');
const entry = $('entry');
let toastTimer = 0;
let story = null;

function toast(message) {
  const element = $('toast');
  element.textContent = message;
  element.classList.add('is-on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => element.classList.remove('is-on'), TOAST_MS);
}

function shareLink(login) {
  return `${SITE_URL}?u=${encodeURIComponent(login)}`;
}

function shareText(stats) {
  const aiLine = stats.ai.total > 0 && stats.ai.lead
    ? ` ${formatPercent(stats.ai.share)} of my commits were co-written by AI, mostly ${stats.ai.lead.name}.`
    : ' 0% AI co-written.';
  return `My ${YEAR} in code, as a film: "${stats.archetype.title}".${aiLine} Roll your credits:`;
}

function viewingOwn(stats) {
  return new URLSearchParams(window.location.search).get('u') === null || entry.dataset.typed === stats.login.toLowerCase();
}

async function posterScene(stats) {
  const canvas = await drawPoster(stats);
  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const fileName = `credits-${YEAR}-${stats.login}.png`;
  const link = shareLink(stats.login);
  const text = shareText(stats);

  async function sharePoster() {
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `${text} ${link}` });
        return;
      } catch (error) {
        if (error && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${link}`);
      toast('Link copied. Download the poster to post it with the link.');
    } catch {
      toast('Copy failed. Use the buttons below.');
    }
  }

  const element = h('section', { class: 'scene field-ink scene-poster' },
    h('div', { class: 'scene-body' },
      h('img', { class: 'poster', src: url, alt: `Film poster: @${stats.login} in ${stats.archetype.title}` }),
      h('div', { class: 'actions' },
        h('button', { class: 'primary', type: 'button', text: 'Share poster', onclick: sharePoster }),
        h('a', { class: 'secondary', href: url, download: fileName, text: 'Download' })),
      h('div', { class: 'links' },
        h('a', { href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`, target: '_blank', rel: 'noopener', text: 'Post on X' }),
        h('a', { href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`, target: '_blank', rel: 'noopener', text: 'LinkedIn' }),
        h('button', { type: 'button', text: viewingOwn(stats) ? 'Try another name' : 'Roll yours', onclick: () => exitToEntry(true) }))));
  return { element };
}

function exitToEntry(clearName) {
  if (story) story.stop();
  story = null;
  stage.replaceChildren(entry);
  entry.hidden = false;
  window.history.replaceState(null, '', window.location.pathname);
  if (clearName) $('username').value = '';
  $('username').focus();
}

function errorMessage(error) {
  if (error.kind === LOOKUP_ERROR.RATE_LIMIT) {
    const seconds = Math.max(5, Math.ceil((error.retryAt - Date.now()) / 1000));
    const wait = seconds > 90 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`;
    return `GitHub allows a few lookups a minute per network. Try again in ${wait}.`;
  }
  return error.message || 'Something went wrong. Try again.';
}

async function roll(login) {
  const button = $('roll');
  const status = $('status');
  button.disabled = true;
  status.textContent = 'Pulling your year from GitHub…';
  status.classList.remove('is-error');
  try {
    const stats = await loadYear(login);
    const poster = await posterScene(stats);
    window.history.replaceState(null, '', `?u=${encodeURIComponent(stats.login)}`);
    entry.hidden = true;
    status.textContent = '';
    const scenes = buildScenes(stats, poster, () => story && story.next());
    story = playStory(stage, scenes, () => exitToEntry(false));
  } catch (error) {
    status.textContent = errorMessage(error);
    status.classList.add('is-error');
  } finally {
    button.disabled = false;
  }
}

function boot() {
  $('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const value = $('username').value.trim().replace(/^@/, '');
    if (!value) {
      $('status').textContent = 'Type a GitHub username first.';
      $('status').classList.add('is-error');
      return;
    }
    entry.dataset.typed = value.toLowerCase();
    roll(value);
  });
  const shared = new URLSearchParams(window.location.search).get('u');
  if (shared) {
    $('username').value = shared;
    roll(shared);
  }
}

boot();
