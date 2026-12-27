import { HOUR_SAMPLE_MIN, SITE_URL, formatHour, formatMultiplier, formatNumber, formatRate, pace } from './data.js';

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 72;
const SPLIT_LEFT_Y = 700;
const SPLIT_RIGHT_Y = 610;
const FOOTER_H = 112;
const GRAIN_DOTS = 16000;
const AVATAR_R = 80;
const STICKER_R = 150;
const MIN_FONT = 24;
const COLOR = Object.freeze({
  silver: '#E7E5DF',
  ink: '#141210',
  graphite: '#5E5A54',
  sunflower: '#FFC21A',
  pink: '#FF4F9A',
  tomato: '#FF5A36',
  bone: '#FFF8EC',
});
const SILENT = '"Limelight"';
const DISPLAY = '"Big Shoulders Display"';
const TEXT = '"Instrument Sans"';

function loadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function fitFont(context, text, weight, family, maxSize, maxWidth) {
  let size = maxSize;
  context.font = `${weight} ${size}px ${family}`;
  while (size > MIN_FONT && context.measureText(text).width > maxWidth) {
    size -= 4;
    context.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function beforeLines(stats) {
  const { before, unit } = stats;
  if (!before) return [`Over in ${formatNumber(stats.shortBeforeDays)} days`];
  const second = before.commits.sampleSize >= HOUR_SAMPLE_MIN
    ? `Peak hour ${formatHour(before.commits.peakHour)}`
    : `${formatRate(before.prs.perMonth)} PRs merged a month`;
  return [`${formatRate(pace(before, unit))} ${unit} a week`, second];
}

function afterLines(stats) {
  const { after, unit, claude } = stats;
  return [`${formatRate(pace(after, unit))} ${unit} a week`, `${formatNumber(claude.total)} commits with Claude`];
}

function drawSilentPanel(context) {
  context.save();
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(WIDTH, 0);
  context.lineTo(WIDTH, SPLIT_RIGHT_Y);
  context.lineTo(0, SPLIT_LEFT_Y);
  context.closePath();
  context.fillStyle = COLOR.silver;
  context.fill();
  context.clip();
  for (let dot = 0; dot < GRAIN_DOTS; dot++) {
    context.fillStyle = `rgba(20, 18, 16, ${(Math.random() * 0.09).toFixed(3)})`;
    context.fillRect(Math.random() * WIDTH, Math.random() * SPLIT_LEFT_Y, 1.6, 1.6);
  }
  context.restore();
  context.strokeStyle = COLOR.ink;
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(0, SPLIT_LEFT_Y);
  context.lineTo(WIDTH, SPLIT_RIGHT_Y);
  context.stroke();
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, SPLIT_LEFT_Y - 14);
  context.lineTo(WIDTH, SPLIT_RIGHT_Y - 14);
  context.stroke();
}

async function drawAvatar(context, url) {
  const avatar = await loadImage(url);
  if (!avatar) return;
  const x = WIDTH - MARGIN - AVATAR_R;
  const y = 120;
  context.save();
  context.beginPath();
  context.arc(x, y, AVATAR_R, 0, Math.PI * 2);
  context.clip();
  context.filter = 'grayscale(1) contrast(1.1)';
  context.drawImage(avatar, x - AVATAR_R, y - AVATAR_R, AVATAR_R * 2, AVATAR_R * 2);
  context.restore();
  context.filter = 'none';
  context.strokeStyle = COLOR.ink;
  context.lineWidth = 6;
  context.beginPath();
  context.arc(x, y, AVATAR_R, 0, Math.PI * 2);
  context.stroke();
}

function drawSticker(context, multiplier) {
  const x = WIDTH - 230;
  const y = (SPLIT_LEFT_Y + SPLIT_RIGHT_Y) / 2 + 10;
  context.fillStyle = COLOR.pink;
  context.beginPath();
  context.arc(x, y, STICKER_R, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = COLOR.ink;
  context.lineWidth = 6;
  context.stroke();
  context.fillStyle = COLOR.ink;
  context.textAlign = 'center';
  fitFont(context, formatMultiplier(multiplier), 900, DISPLAY, 132, STICKER_R * 1.5);
  context.fillText(formatMultiplier(multiplier), x, y + 30);
  context.font = `600 30px ${TEXT}`;
  context.fillText('the pace', x, y + 78);
  context.textAlign = 'left';
}

function drawComingSoon(context) {
  context.save();
  context.translate(WIDTH / 2, 1135);
  context.rotate(-0.07);
  context.font = `900 112px ${DISPLAY}`;
  const label = 'COMING SOON';
  const width = context.measureText(label).width;
  context.strokeStyle = COLOR.tomato;
  context.lineWidth = 10;
  context.strokeRect(-width / 2 - 30, -100, width + 60, 136);
  context.fillStyle = COLOR.tomato;
  context.textAlign = 'center';
  context.fillText(label, 0, 10);
  context.restore();
}

export async function drawPoster(stats) {
  await Promise.all([
    document.fonts.load(`400 100px ${SILENT}`),
    document.fonts.load(`900 120px ${DISPLAY}`),
    document.fonts.load(`800 40px ${DISPLAY}`),
    document.fonts.load(`600 40px ${TEXT}`),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  context.textBaseline = 'alphabetic';

  context.fillStyle = COLOR.sunflower;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = COLOR.pink;
  context.beginPath();
  context.arc(WIDTH - 40, HEIGHT - FOOTER_H - 90, 250, 0, Math.PI * 2);
  context.fill();

  drawSilentPanel(context);
  await drawAvatar(context, stats.avatarUrl);

  context.fillStyle = COLOR.ink;
  context.font = `600 40px ${TEXT}`;
  context.fillText(`@${stats.login} in`, MARGIN, 120);
  context.fillStyle = COLOR.graphite;
  context.font = `400 40px ${SILENT}`;
  context.fillText('Part I', MARGIN, 262);
  context.fillStyle = COLOR.ink;
  fitFont(context, 'Before Claude', 400, SILENT, 132, WIDTH - MARGIN * 2);
  context.fillText('Before Claude', MARGIN, 392);
  context.font = `600 40px ${TEXT}`;
  beforeLines(stats).forEach((line, index) => context.fillText(line, MARGIN, 470 + index * 56));

  const filmed = Boolean(stats.after && stats.claude);
  context.font = `800 46px ${DISPLAY}`;
  context.fillText('Part II', MARGIN, filmed ? 800 : 770);
  fitFont(context, 'AFTER CLAUDE', 900, DISPLAY, 212, WIDTH - MARGIN * 2);
  context.fillText('AFTER CLAUDE', MARGIN, filmed ? 985 : 950);
  if (filmed) {
    context.font = `600 42px ${TEXT}`;
    afterLines(stats).forEach((line, index) => context.fillText(line, MARGIN, 1062 + index * 58));
  } else {
    drawComingSoon(context);
  }
  if (stats.multiplier !== null) drawSticker(context, stats.multiplier);

  context.fillStyle = COLOR.ink;
  context.fillRect(0, HEIGHT - FOOTER_H, WIDTH, FOOTER_H);
  context.fillStyle = COLOR.bone;
  context.font = `600 32px ${TEXT}`;
  context.fillText(`Roll yours: ${SITE_URL.replace('https://', '')}`, MARGIN, HEIGHT - 44);
  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
