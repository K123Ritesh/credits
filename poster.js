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
const TITLE_MIN_SIZE = 72;
const TITLE_LINE_HEIGHT = 0.98;
const TITLE_TOP = 300;
const BAND_TOP = HEIGHT - 300;
const BELOW_TITLE = 300;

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

function fitTitle(context, text, maxWidth, maxHeight) {
  for (let size = TITLE_MAX_SIZE; size >= TITLE_MIN_SIZE; size -= 4) {
    context.font = `900 ${size}px ${DISPLAY}`;
    const lines = wrap(context, text, maxWidth);
    const fitsWidth = lines.every((line) => context.measureText(line).width <= maxWidth);
    if (fitsWidth && lines.length * size * TITLE_LINE_HEIGHT <= maxHeight) return { size, lines };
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
  context.arc(WIDTH - 150, 170, 300, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = COLOR.cobalt;
  context.fillRect(0, BAND_TOP, WIDTH, HEIGHT - BAND_TOP);

  const avatarX = WIDTH - MARGIN - 105;
  const avatarY = 160;
  const avatar = await loadImage(stats.avatarUrl);
  if (avatar) {
    context.save();
    context.beginPath();
    context.arc(avatarX, avatarY, 105, 0, Math.PI * 2);
    context.clip();
    context.drawImage(avatar, avatarX - 105, avatarY - 105, 210, 210);
    context.restore();
    context.strokeStyle = COLOR.ink;
    context.lineWidth = 10;
    context.beginPath();
    context.arc(avatarX, avatarY, 105, 0, Math.PI * 2);
    context.stroke();
  }

  context.fillStyle = COLOR.ink;
  context.textBaseline = 'alphabetic';
  context.font = `600 42px ${TEXT}`;
  context.fillText(`@${stats.login} in`, MARGIN, 150);

  const titleWidth = WIDTH - MARGIN * 2;
  const maxTitleHeight = BAND_TOP - 40 - TITLE_TOP - BELOW_TITLE;
  const { size, lines } = fitTitle(context, stats.archetype.title.toUpperCase(), titleWidth, maxTitleHeight);
  context.font = `900 ${size}px ${DISPLAY}`;
  const lineHeight = size * TITLE_LINE_HEIGHT;
  lines.forEach((line, index) => context.fillText(line, MARGIN, TITLE_TOP + lineHeight * (index + 1) - size * 0.14));
  const titleBottom = TITLE_TOP + lineHeight * lines.length;

  const genreY = titleBottom + 60;
  const valueY = genreY + 140;
  const labelY = valueY + 44;
  context.fillRect(MARGIN, genreY - 38, 12, labelY - genreY + 50);
  context.font = `italic 400 34px ${TEXT}`;
  context.fillText(`${stats.archetype.genre[0].toUpperCase()}${stats.archetype.genre.slice(1)}, ${YEAR}`, MARGIN + 40, genreY);

  const cells = statCells(stats);
  const cellWidth = (WIDTH - MARGIN * 2 - 40) / cells.length;
  cells.forEach(([value, label], index) => {
    const x = MARGIN + 40 + cellWidth * index;
    context.font = `900 104px ${DISPLAY}`;
    context.fillText(value, x, valueY);
    context.font = `600 30px ${TEXT}`;
    context.fillText(label, x, labelY);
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
