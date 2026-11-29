// arena.js — the stage backdrop: sunken brick pit, Edison bulbs,
// neon "$ NO REFUNDS" sign, chain-link fence with crowd silhouettes,
// banknotes on the floor, chains and pipes, halftone texture.

import { W, H, FLOOR, COLORS } from './config.js';

// Deterministic pseudo-random so the arena looks identical every run.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(1337);
const BANKNOTES = [];
for (let i = 0; i < 46; i++) {
  BANKNOTES.push({
    x: 40 + rng() * 1200, y: FLOOR + 8 + rng() * 78,
    rot: (rng() - 0.5) * 0.9, s: 0.7 + rng() * 0.6, tone: rng(),
  });
}
// --- crowd: three loose rows with near/far + high/low variation ----------
// Back row stands on risers (higher feet, smaller scale = farther away),
// middle row mid-scale, front row biggest and lowest (closest to the fence).
// Each figure gets a lively pose and its own cheer phase, so the crowd
// bounces, waves and leans instead of standing in a stiff line.
const POSES = ['cheer', 'cheer', 'wave', 'wave', 'clap', 'clap', 'bounce', 'bounce', 'lean', 'side'];
const CROWD_ROWS = [
  { n: 10, s: 0.97, feet: FLOOR - 146, x0: 70,  dx: 124, yJit: 10, alpha: 0.85 },
  { n: 9,  s: 1.22, feet: FLOOR - 116, x0: 132, dx: 134, yJit: 12, alpha: 0.93 },
  { n: 8,  s: 1.5,  feet: FLOOR - 86,  x0: 92,  dx: 156, yJit: 10, alpha: 1 },
];
const CROWD = [];
CROWD_ROWS.forEach((row) => {
  for (let i = 0; i < row.n; i++) {
    CROWD.push({
      x: row.x0 + i * row.dx + (rng() - 0.5) * 48,
      s: row.s * (0.94 + rng() * 0.12),
      feet: row.feet + (rng() - 0.5) * row.yJit,
      h: 64 + rng() * 40,
      w: 0.88 + rng() * 0.26,
      pose: POSES[Math.floor(rng() * POSES.length)],
      hat: rng() > 0.7,
      phase: rng() * Math.PI * 2,
      lean: (rng() - 0.5) * 0.16,
      alpha: row.alpha,
    });
  }
});
const BULBS = [
  { x: 150, y: 118, len: 46 }, { x: 330, y: 96, len: 66 },
  { x: 640, y: 86, len: 58 }, { x: 950, y: 100, len: 62 },
  { x: 1140, y: 116, len: 44 },
];

function halftone(ctx, x, y, w, h, gap = 11, maxR = 3.2, alpha = 0.16) {
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  ctx.beginPath();
  for (let yy = y + gap / 2; yy < y + h; yy += gap) {
    for (let xx = x + gap / 2; xx < x + w; xx += gap) {
      const r = maxR * (0.5 + 0.5 * Math.sin((xx + yy) * 0.05));
      ctx.moveTo(xx + r, yy);
      ctx.arc(xx, yy, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();
}

function drawBanknote(ctx, x, y, rot, s, tone) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.fillStyle = tone > 0.5 ? '#cfc39a' : '#b8ab7d';
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.rect(-22, -10, 44, 20); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#141414';
  ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8a91c';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('$', -14, 0);
  ctx.fillText('$', 14, 0);
  ctx.restore();
}

function drawCrowdArm(ctx, px, py, angle, len, sway) {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle + sway);
  ctx.fillRect(0, -4, len, 8);
  ctx.restore();
}

// Local frame: feet at y=0, head above. Poses are structural so they read
// in a still frame; the cheer cycle adds bob + arm sway on top.
function drawCrowdFigure(ctx, c, t) {
  const cyc = Math.sin(t * 0.05 + c.phase);
  const cyc2 = Math.sin(t * 0.11 + c.phase * 1.7);
  const bob = cyc * (c.pose === 'bounce' ? 7 : 2);
  const h = c.h;
  const hunch = c.pose === 'lean' ? 7 : 0;
  ctx.save();
  ctx.globalAlpha = c.alpha;
  ctx.translate(c.x, c.feet + bob);
  ctx.scale(c.s * c.w, c.s);
  ctx.rotate(c.lean + (c.pose === 'side' ? 0.13 : 0));
  ctx.fillStyle = '#221f1c';
  // head
  ctx.beginPath(); ctx.arc(0, -h - 2 + hunch, 11, 0, Math.PI * 2); ctx.fill();
  if (c.hat) {
    ctx.fillRect(-14, -h - 16 + hunch, 28, 5);
    ctx.fillRect(-8, -h - 26 + hunch, 16, 11);
  }
  // body: shoulders to feet
  ctx.beginPath();
  ctx.moveTo(-17, 2);
  ctx.quadraticCurveTo(-19, -h + 18, -11, -h + 14);
  ctx.lineTo(11, -h + 14);
  ctx.quadraticCurveTo(19, -h + 18, 17, 2);
  ctx.closePath(); ctx.fill();
  // arms, by pose (angles in canvas radians: -PI/2 = straight up)
  const sh = -h + 20; // shoulder height
  const sway = cyc2 * 0.12;
  if (c.pose === 'cheer') {
    drawCrowdArm(ctx, 10, sh, -1.15, 44, sway);
    drawCrowdArm(ctx, -10, sh, -2.0, 44, -sway);
  } else if (c.pose === 'wave') {
    drawCrowdArm(ctx, 10, sh, -1.35, 44, cyc2 * 0.4);
    drawCrowdArm(ctx, -10, sh, 1.1, 26, 0);
  } else if (c.pose === 'lean') {
    // hands down toward the fence rail
    drawCrowdArm(ctx, 10, sh, 0.85, 32, 0);
    drawCrowdArm(ctx, -10, sh, 2.3, 32, 0);
  } else if (c.pose === 'bounce') {
    drawCrowdArm(ctx, 10, sh, -0.55, 36, sway);
    drawCrowdArm(ctx, -10, sh, -2.6, 36, -sway);
  } else if (c.pose === 'side') {
    drawCrowdArm(ctx, -10, sh, 0.6, 20, 0); // hand on hip
    drawCrowdArm(ctx, 10, sh, -1.1, 40, sway);
  } else { // clap: both hands up together above the head
    drawCrowdArm(ctx, 9, sh, -1.45, 44, sway * 0.5);
    drawCrowdArm(ctx, -9, sh, -1.7, 44, -sway * 0.5);
  }
  ctx.restore();
}

export function drawArena(ctx, t, opts = {}) {
  const violetGlow = opts.violetGlow || 0; // 0..1, rises when Umbra casts

  // --- sky / back wall ---
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR);
  wall.addColorStop(0, '#241f1a');
  wall.addColorStop(0.6, '#322b23');
  wall.addColorStop(1, '#453c30');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, FLOOR + 4);

  // --- brick courses ---
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  const bh = 26, bw = 74;
  for (let y = 14; y < FLOOR - 130; y += bh) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    const off = (y / bh) % 2 === 0 ? 0 : bw / 2;
    for (let x = off; x < W; x += bw) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + bh); ctx.stroke();
    }
  }
  // brick shading
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 14; y < FLOOR - 130; y += bh * 2) {
    for (let x = ((y / bh) % 2 === 0 ? 0 : bw / 2); x < W; x += bw * 2) {
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  }

  // --- chain-link fence + crowd (mid band) ---
  // Crowd FIRST, behind the fence; the translucent band dims and softens it,
  // and the diamond mesh is drawn OVER it so the fence reads as foreground.
  const fenceTop = FLOOR - 168;
  CROWD.forEach(c => drawCrowdFigure(ctx, c, t));
  ctx.fillStyle = 'rgba(23,23,23,0.55)';
  ctx.fillRect(0, fenceTop, W, 168 - 4);
  // diamond mesh
  ctx.strokeStyle = 'rgba(200,200,200,0.28)';
  ctx.lineWidth = 1.5;
  const dg = 26;
  ctx.beginPath();
  for (let x = -dg; x < W + dg; x += dg) {
    ctx.moveTo(x, fenceTop); ctx.lineTo(x + 168, FLOOR - 4);
    ctx.moveTo(x + 168, fenceTop); ctx.lineTo(x, FLOOR - 4);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 3;
  ctx.strokeRect(-2, fenceTop, W + 4, 168);

  // soft amber wash over the mid-stage
  const wash = ctx.createRadialGradient(640, FLOOR - 180, 20, 640, FLOOR - 180, 560);
  wash.addColorStop(0, 'rgba(255,179,71,0.10)');
  wash.addColorStop(1, 'rgba(255,179,71,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);

  // --- pipes on the left wall ---
  ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 16; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(34, FLOOR - 170); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(58, 0); ctx.lineTo(58, FLOOR - 170); ctx.stroke();
  ctx.strokeStyle = '#444'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(34, FLOOR - 170); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(58, 0); ctx.lineTo(58, FLOOR - 170); ctx.stroke();
  // chains hanging right
  ctx.strokeStyle = '#222'; ctx.lineWidth = 4;
  for (const cx of [1200, 1224]) {
    ctx.beginPath();
    for (let y = 0; y < 150; y += 14) {
      ctx.moveTo(cx + (y % 28 === 0 ? -4 : 4), y);
      ctx.lineTo(cx + (y % 28 === 0 ? 4 : -4), y + 12);
    }
    ctx.stroke();
  }

  // --- floor ---
  const floor = ctx.createLinearGradient(0, FLOOR, 0, H);
  floor.addColorStop(0, '#3d3d40');
  floor.addColorStop(0.25, '#2c2c2f');
  floor.addColorStop(1, '#141414');
  ctx.fillStyle = floor;
  ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, FLOOR, W, 5);
  // floor seams
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, FLOOR + 46); ctx.lineTo(W, FLOOR + 40); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, FLOOR + 84); ctx.lineTo(W, FLOOR + 78); ctx.stroke();
  // scattered banknotes
  BANKNOTES.forEach(b => drawBanknote(ctx, b.x, b.y, b.rot, b.s, b.tone));

  // --- warm pool of light on the floor ---
  const pool = ctx.createRadialGradient(640, FLOOR + 30, 20, 640, FLOOR + 30, 620);
  pool.addColorStop(0, 'rgba(255,179,71,0.30)');
  pool.addColorStop(1, 'rgba(255,179,71,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, FLOOR, W, H - FLOOR);

  // --- violet magic glow (Umbra casting) ---
  if (violetGlow > 0.02) {
    const vg = ctx.createRadialGradient(960, FLOOR - 140, 10, 960, FLOOR - 140, 420);
    vg.addColorStop(0, `rgba(139,61,255,${0.28 * violetGlow})`);
    vg.addColorStop(1, 'rgba(139,61,255,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(500, 0, W - 500, H);
  }

  // --- hanging Edison bulbs ---
  BULBS.forEach((b, i) => {
    const sway = Math.sin(t * 0.012 + i * 1.7) * 3;
    const bx = b.x + sway;
    ctx.strokeStyle = '#0c0c0c';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx, b.y + b.len - 12); ctx.stroke();
    const flick = 0.9 + 0.1 * Math.sin(t * 0.11 + i * 2.3);
    const glow = ctx.createRadialGradient(bx, b.y + b.len, 2, bx, b.y + b.len, 92);
    glow.addColorStop(0, `rgba(255,190,90,${0.62 * flick})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(bx, b.y + b.len, 92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(bx, b.y + b.len, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.fillRect(bx - 4, b.y + b.len - 16, 8, 8);
  });

  // --- neon sign: "$ NO REFUNDS" ---
  // warm glow wash behind the sign
  const signGlow = ctx.createRadialGradient(430, 158, 10, 430, 158, 220);
  signGlow.addColorStop(0, 'rgba(255,90,60,0.16)');
  signGlow.addColorStop(1, 'rgba(255,90,60,0)');
  ctx.fillStyle = signGlow;
  ctx.fillRect(430 - 220, 158 - 220, 440, 440);
  ctx.save();
  ctx.translate(430, 158);
  const pulse = 0.75 + 0.25 * Math.sin(t * 0.05);
  ctx.shadowColor = '#ff5a3c';
  ctx.shadowBlur = 34 * pulse;
  ctx.strokeStyle = '#ff7a5c';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-128, -34, 256, 68);
  ctx.fillStyle = '#ffd9c9';
  // "$" and "NO REFUNDS" as one centred unit sharing a baseline
  ctx.font = '900 44px "Arial Black", sans-serif';
  const wDollar = ctx.measureText('$').width;
  ctx.font = '900 26px "Arial Black", sans-serif';
  const wText = ctx.measureText('NO REFUNDS').width;
  const signGap = 14;
  const signX0 = -(wDollar + signGap + wText) / 2;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Arial Black", sans-serif';
  ctx.fillText('$', signX0, 2);
  ctx.font = '900 26px "Arial Black", sans-serif';
  ctx.fillText('NO REFUNDS', signX0 + wDollar + signGap, 2);
  ctx.restore();

  // --- halftone corners + vignette ---
  halftone(ctx, 0, 0, 190, 150, 12, 3, 0.14);
  halftone(ctx, W - 190, H - 150, 190, 150, 12, 3, 0.14);
  const vig = ctx.createRadialGradient(640, 360, 260, 640, 360, 780);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

export { halftone };
