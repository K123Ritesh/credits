import { SITE_URL, YEAR, formatNumber, formatPercent } from './data.js';

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 72;
const COLOR = Object.freeze({
  mustard: '#F2B705',
  cobalt: '#2340E8',
  tomato: '#EF4A2B',
  bone: '#F1EADB',
  ink: '#17130E',
  teal: '#0E8A86',
});
const DISPLAY = '"Big Shoulders Display"';
const TEXT = '"Instrument Sans"';
const TITLE_MAX_SIZE = 168;
const TITLE_MIN_SIZE = 84;
const TITLE_MAX_LINES = 4;

function loadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function wrap(context, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitTitle(context, text, maxWidth) {
  for (let size = TITLE_MAX_SIZE; size >= TITLE_MIN_SIZE; size -= 4) {
    context.font = `900 ${size}px ${DISPLAY}`;
    const lines = wrap(context, text, maxWidth);
    if (lines.length <= TITLE_MAX_LINES && lines.every((line) => context.measureText(line).width <= maxWidth)) return { size, lines };
  }
  context.font = `900 ${TITLE_MIN_SIZE}px ${DISPLAY}`;
  return { size: TITLE_MIN_SIZE, lines: wrap(context, text, maxWidth) };
}

function statCells(stats) {
  const cells = [];
  if (stats.contributions) cells.push([formatNumber(stats.contributions.total), 'contributions']);
  if (stats.commits.total > 0) cells.push([formatPercent(stats.ai.share), 'AI co-written']);
  if (stats.contributions && stats.contributions.longestStreak > 1) cells.push([String(stats.contributions.longestStreak), 'day streak']);
  if (cells.length < 3) cells.push([formatNumber(stats.prs.merged), 'PRs merged']);
  if (cells.length < 3) cells.push([formatNumber(stats.commits.total), 'commits']);
  return cells.slice(0, 3);
}

export async function drawPoster(stats) {
  await Promise.all([
    document.fonts.load(`900 120px ${DISPLAY}`),
    document.fonts.load(`700 40px ${DISPLAY}`),
    document.fonts.load(`600 40px ${TEXT}`),
    document.fonts.load(`italic 400 30px ${TEXT}`),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');

  context.fillStyle = COLOR.mustard;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = COLOR.tomato;
  context.beginPath();
  context.arc(WIDTH - 120, 250, 330, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = COLOR.cobalt;
  context.fillRect(0, HEIGHT - 300, WIDTH, 300);
  context.fillStyle = COLOR.ink;
  context.fillRect(MARGIN, 520, 14, 330);

  const avatar = await loadImage(stats.avatarUrl);
  if (avatar) {
    context.save();
    context.beginPath();
    context.arc(WIDTH - 210, 220, 120, 0, Math.PI * 2);
    context.clip();
    context.drawImage(avatar, WIDTH - 330, 100, 240, 240);
    context.restore();
    context.strokeStyle = COLOR.ink;
    context.lineWidth = 10;
    context.beginPath();
    context.arc(WIDTH - 210, 220, 120, 0, Math.PI * 2);
    context.stroke();
  }

  context.fillStyle = COLOR.ink;
  context.textBaseline = 'alphabetic';
  context.font = `600 42px ${TEXT}`;
  context.fillText(`@${stats.login} in`, MARGIN, 150);

  const titleWidth = WIDTH - MARGIN * 2 - 40;
  const { size, lines } = fitTitle(context, stats.archetype.title.toUpperCase(), titleWidth);
  context.font = `900 ${size}px ${DISPLAY}`;
  const lineHeight = size * 1.02;
  const titleTop = Math.max(260, 500 - lines.length * lineHeight * 0.5);
  lines.forEach((line, index) => context.fillText(line, MARGIN, titleTop + lineHeight * (index + 1) - size * 0.18));

  context.font = `italic 400 34px ${TEXT}`;
  context.fillText(`${stats.archetype.genre[0].toUpperCase()}${stats.archetype.genre.slice(1)}, ${YEAR}`, MARGIN + 44, 600);

  const cells = statCells(stats);
  const cellWidth = (WIDTH - MARGIN * 2 - 44) / cells.length;
  cells.forEach(([value, label], index) => {
    const x = MARGIN + 44 + cellWidth * index;
    context.font = `900 112px ${DISPLAY}`;
    context.fillText(value, x, 790);
    context.font = `600 30px ${TEXT}`;
    context.fillText(label, x, 836);
  });

  context.fillStyle = COLOR.bone;
  context.font = `700 30px ${DISPLAY}`;
  const billing = stats.credits.slice(0, 7).map((line) => `${line.role.toUpperCase()} ${line.name.toUpperCase()}`).join('   ');
  const billingLines = wrap(context, billing, WIDTH - MARGIN * 2).slice(0, 4);
  billingLines.forEach((line, index) => context.fillText(line, MARGIN, HEIGHT - 220 + index * 40));
  context.font = `600 28px ${TEXT}`;
  context.fillText(`Roll yours: ${SITE_URL.replace('https://', '')}`, MARGIN, HEIGHT - 50);
  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
