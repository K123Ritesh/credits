const COLORS = Object.freeze(['#ffc21a', '#ff4f9a', '#2f4bff', '#2ed198', '#ff5a36', '#fff8ec']);
const PIECES = 170;
const DURATION_MS = 2800;
const FADE_MS = 700;
const GRAVITY = 0.0016;
const DRAG = 0.996;
const MAX_FRAME_MS = 32;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function confetti(host) {
  if (reducedMotion.matches) return;
  const { width, height } = host.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  host.append(canvas);
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);

  const pieces = Array.from({ length: PIECES }, (_, index) => ({
    x: width * (0.3 + Math.random() * 0.4),
    y: height * 0.62,
    vx: (Math.random() - 0.5) * 1.1,
    vy: -(0.75 + Math.random() * 0.75),
    size: 7 + Math.random() * 8,
    turn: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.024,
    color: COLORS[index % COLORS.length],
    round: Math.random() < 0.35,
  }));

  const startedAt = performance.now();
  let last = startedAt;
  function frame(now) {
    const step = Math.min(MAX_FRAME_MS, now - last);
    last = now;
    const elapsed = now - startedAt;
    context.clearRect(0, 0, width, height);
    context.globalAlpha = Math.max(0, Math.min(1, (DURATION_MS - elapsed) / FADE_MS));
    for (const piece of pieces) {
      piece.vy += GRAVITY * step;
      piece.vx *= DRAG;
      piece.x += piece.vx * step;
      piece.y += piece.vy * step;
      piece.turn += piece.spin * step;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.turn);
      context.fillStyle = piece.color;
      if (piece.round) {
        context.beginPath();
        context.arc(0, 0, piece.size * 0.4, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      }
      context.restore();
    }
    if (elapsed < DURATION_MS) window.requestAnimationFrame(frame);
    else canvas.remove();
  }
  window.requestAnimationFrame(frame);
}
