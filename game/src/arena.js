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
const CROWD = [];
for (let i = 0; i < 26; i++) {
  CROWD.push({
    x: 60 + i * 48 + rng() * 22, h: 52 + rng() * 46,
    arm: rng() > 0.5, hat: rng() > 0.72,
  });
}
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

function drawCrowdFigure(ctx, c, t) {
  const bob = Math.sin(t * 0.06 + c.x * 0.05) * 2;
  const y = FLOOR - 118 - c.h;
  ctx.save();
  ctx.translate(c.x, y + bob);
  ctx.fillStyle = '#0c0c0c';
  // head + shoulders
  ctx.beginPath(); ctx.arc(0, 8, 11, 0, Math.PI * 2); ctx.fill();
  if (c.hat) { ctx.fillRect(-14, -4, 28, 5); ctx.fillRect(-8, -14, 16, 11); }
  ctx.beginPath();
  ctx.moveTo(-16, c.h + 6); ctx.quadraticCurveTo(-18, 22, -10, 20);
  ctx.lineTo(10, 20); ctx.quadraticCurveTo(18, 22, 16, c.h + 6);
  ctx.closePath(); ctx.fill();
  if (c.arm) {
    ctx.save();
    ctx.translate(10, 30);
    ctx.rotate(-0.9 + Math.sin(t * 0.08 + c.x) * 0.15);
    ctx.fillRect(0, -3, 26, 6);
    ctx.restore();
  }
  ctx.restore();
}

export function drawArena(ctx, t, opts = {}) {
  const violetGlow = opts.violetGlow || 0; // 0..1, rises when Umbra casts

  // --- sky / back wall ---
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR);
  wall.addColorStop(0, '#1b1b1e');
  wall.addColorStop(0.6, '#26262a');
  wall.addColorStop(1, '#333336');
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
  const fenceTop = FLOOR - 168;
  ctx.fillStyle = '#101010';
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
  // crowd silhouettes behind the mesh
  CROWD.forEach(c => drawCrowdFigure(ctx, c, t));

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
  const pool = ctx.createRadialGradient(640, FLOOR + 30, 20, 640, FLOOR + 30, 520);
  pool.addColorStop(0, 'rgba(255,179,71,0.20)');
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
    const glow = ctx.createRadialGradient(bx, b.y + b.len, 2, bx, b.y + b.len, 62);
    glow.addColorStop(0, `rgba(255,190,90,${0.5 * flick})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(bx, b.y + b.len, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(bx, b.y + b.len, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.fillRect(bx - 4, b.y + b.len - 16, 8, 8);
  });

  // --- neon sign: "$ NO REFUNDS" ---
  ctx.save();
  ctx.translate(430, 158);
  const pulse = 0.75 + 0.25 * Math.sin(t * 0.05);
  ctx.shadowColor = '#ff5a3c';
  ctx.shadowBlur = 26 * pulse;
  ctx.strokeStyle = '#ff7a5c';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-128, -34, 256, 68);
  ctx.fillStyle = '#ffd9c9';
  ctx.font = '900 44px "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('$', -98, 2);
  ctx.font = '900 26px "Arial Black", sans-serif';
  ctx.fillText('NO REFUNDS', 42, 2);
  ctx.restore();

  // --- halftone corners + vignette ---
  halftone(ctx, 0, 0, 190, 150, 12, 3, 0.14);
  halftone(ctx, W - 190, H - 150, 190, 150, 12, 3, 0.14);
  const vig = ctx.createRadialGradient(640, 360, 260, 640, 360, 780);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

export { halftone };
