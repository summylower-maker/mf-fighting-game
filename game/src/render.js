// render.js — all drawing: fighters, HUD, portraits, comic panels,
// cutscenes, endings, banners. Game logic lives elsewhere.

import { W, H, FLOOR, COLORS, MAX_HP, ROUND_TIME } from './config.js';
import { halftone } from './arena.js';

const INK = '#141414';

// --- helpers ---------------------------------------------------------------
function outlineText(ctx, text, x, y, size, fill, strokeW = 7, font = '"Arial Black", sans-serif') {
  ctx.font = `900 ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = strokeW;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + 4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function panel(ctx, x, y, w, h, fill = '#f2efe6') {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeRect(x, y, w, h);
}

function captionBox(ctx, x, y, w, lines, size = 21) {
  const h = 14 + lines.length * (size + 8) + 10;
  ctx.fillStyle = 'rgba(20,20,20,0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.paper;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = COLORS.paper;
  ctx.font = `600 ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((ln, i) => ctx.fillText(ln, x + w / 2, y + 22 + i * (size + 8)));
  return h;
}

// --- fighter poses ----------------------------------------------------------
function poseOf(f) {
  // Returns pose params derived from fighter state.
  const p = { lean: 0, armExt: 0, armUp: 0, crouch: 0, bob: 0, roll: 0, fade: 1 };
  const t = f.stateT;
  if (f.state === 'idle' || f.state === 'walk') {
    p.bob = Math.sin((f.walkPhase || t * 0.06)) * (f.state === 'walk' ? 3 : 1.5);
  }
  if (f.state === 'block') { p.crouch = 8; p.armExt = 0.4; }
  if (f.state === 'hit') { p.lean = -0.22; p.armUp = 0.6; }
  if (f.state === 'jump') { p.crouch = -6; }
  if (f.state === 'attack' && f.attack) {
    const a = f.attack;
    const elapsed = a.total - a.t;
    const prog = elapsed / a.total;
    const ext = a.phase === 'startup' ? prog * 0.35
      : a.phase === 'active' ? 1
      : 1 - (elapsed - a.move.startup - a.move.active) / a.move.recovery * 0.9;
    p.armExt = Math.max(0, Math.min(1, ext));
    if (a.key === 'heavy') { p.lean = 0.16 * (a.phase === 'startup' ? 1 : 0.4); p.armUp = 0.5 * (1 - p.armExt); }
    if (a.key === 'special') { p.armUp = 0.35; }
  }
  if (f.state === 'dodge' && f.def.dodge.kind === 'roll') {
    p.roll = (t / f.def.dodge.time) * Math.PI * 2 * f.dodgeDir;
  }
  if (f.state === 'dodge' && f.def.dodge.kind === 'blink') {
    p.fade = t < 4 ? 1 - t / 4 : (t > f.def.dodge.time - 4 ? (f.def.dodge.time - t) / 4 : 0.25);
  }
  if (f.state === 'win') { p.bob = Math.sin(t * 0.05) * 2; }
  return p;
}

function drawPistol(ctx, x, y, angle, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#1a1a1a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.rect(-4, -4, 30, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.rect(0, 2, 8, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8a91c';
  ctx.fillRect(24, -2, 4, 4);
  ctx.restore();
}

function drawVex(ctx, f, t) {
  const p = poseOf(f);
  const bob = p.bob;
  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.state === 'ko') {
    // crumpled on the floor
    ctx.rotate(f.facing * Math.PI / 2 * 0.94);
    ctx.translate(0, -14);
  } else {
    ctx.scale(f.facing, 1);
    ctx.rotate(p.lean);
    if (p.roll) { ctx.translate(0, -46); ctx.rotate(p.roll); ctx.translate(0, 46); }
  }
  ctx.globalAlpha = p.fade;
  const flash = f.flash > 0;
  const coat = flash ? '#ffffff' : '#232323';
  const coatDark = flash ? '#e8e8e8' : '#161616';

  // shadow is drawn by caller (arena floor) — skip here
  if (f.state !== 'ko') {
    // back leg
    const step = f.state === 'walk' ? Math.sin(f.walkPhase) * 12 : 0;
    limb(ctx, -2, -96, -18 - step, -2, 13, flash ? '#ffffff' : '#2e2e2e');
    limb(ctx, 2, -96, 16 + step, -2, 13, flash ? '#ffffff' : '#383838');
    // shoes
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(-20 - step, -4, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(18 + step, -4, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    // long coat
    ctx.fillStyle = coat;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-16, -158);
    ctx.quadraticCurveTo(-30 + Math.sin(t * 0.05) * 4, -110, -34 - bob, -44);
    ctx.quadraticCurveTo(-18, -34, -6, -38);
    ctx.lineTo(10, -38);
    ctx.quadraticCurveTo(28, -34, 30 - bob, -48);
    ctx.quadraticCurveTo(24, -110, 16, -156);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // coat collar
    ctx.fillStyle = coatDark;
    ctx.beginPath();
    ctx.moveTo(-16, -158); ctx.lineTo(0, -138); ctx.lineTo(16, -158); ctx.lineTo(0, -168);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // white shirt + vest
    ctx.fillStyle = flash ? '#ffffff' : '#e8e4d8';
    ctx.beginPath();
    ctx.moveTo(-7, -150); ctx.lineTo(7, -150); ctx.lineTo(3, -112); ctx.lineTo(-3, -112);
    ctx.closePath(); ctx.fill();
    // red scarf: band + flowing tail
    ctx.fillStyle = flash ? '#ffffff' : COLORS.red;
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-13, -158); ctx.quadraticCurveTo(0, -150, 13, -158);
    ctx.lineTo(10, -146); ctx.quadraticCurveTo(0, -140, -10, -146);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    const wave = Math.sin(t * 0.09) * 6;
    ctx.beginPath();
    ctx.moveTo(-8, -152);
    ctx.quadraticCurveTo(-34, -146 + wave, -52 - Math.sin(t * 0.07) * 5, -128 + wave);
    ctx.quadraticCurveTo(-30, -138, -12, -142);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // head + hat
    ctx.fillStyle = flash ? '#ffffff' : '#e8d5b8';
    ctx.beginPath(); ctx.arc(2, -172, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    // hat: wide brim + dome
    ctx.fillStyle = flash ? '#e8e8e8' : '#1d1d1d';
    ctx.beginPath(); ctx.ellipse(2, -182, 30, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-13, -182); ctx.quadraticCurveTo(-11, -202, 2, -202);
    ctx.quadraticCurveTo(15, -202, 13, -182);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(-13, -188, 26, 4);
  } else {
    // KO: hat off, coat spread
    ctx.fillStyle = coat;
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-20, -30); ctx.quadraticCurveTo(0, -46, 30, -28);
    ctx.lineTo(26, 6); ctx.lineTo(-26, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8d5b8';
    ctx.beginPath(); ctx.arc(38, -14, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1d1d1d';
    ctx.beginPath(); ctx.ellipse(58, -2, 26, 6, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.red;
    ctx.beginPath(); ctx.moveTo(30, -22); ctx.quadraticCurveTo(44, -30, 52, -18); ctx.lineTo(44, -12); ctx.closePath(); ctx.fill();
  }

  // --- arms / guns (not in KO) ---
  if (f.state !== 'ko') {
    const shX = 6, shY = -146 + bob;
    const ext = p.armExt;
    if (f.state === 'win') {
      // signature pose: spin guns, tip hat
      const spin = Math.sin(f.stateT * 0.35) * 0.5;
      limb(ctx, shX, shY, 30, -120 + bob, 9, flash ? '#fff' : '#232323');
      drawPistol(ctx, 34, -118 + bob, -0.4 + spin, 0.9);
      limb(ctx, -4, shY, -2, -186, 9, flash ? '#fff' : '#232323'); // hand to hat brim
    } else if (f.state === 'block') {
      limb(ctx, shX, shY, 34, -118, 9, flash ? '#fff' : '#232323');
      limb(ctx, -6, shY, 30, -104, 9, flash ? '#fff' : '#232323');
      // block glow
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.2 * Math.sin(t * 0.2);
      ctx.strokeStyle = '#9fd8ff';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(48, -118, 34, -1.2, 1.2); ctx.stroke();
      ctx.restore();
    } else if (f.attack && f.attack.key === 'heavy') {
      // pistol-whip swing arc
      const ang = -1.4 + ext * 2.4;
      const hx = shX + Math.cos(ang) * 52;
      const hy = shY + Math.sin(ang) * 52;
      limb(ctx, shX, shY, hx, hy, 9, flash ? '#fff' : '#232323');
      drawPistol(ctx, hx, hy, ang + 1.2, 0.9);
      if (f.attack.phase === 'active') {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(shX, shY, 56, -1.2, 0.8); ctx.stroke();
      }
    } else if (f.attack && f.attack.key === 'special') {
      // both guns forward, fanning
      const a1 = -0.15 + Math.sin(f.stateT * 0.9) * 0.08;
      const a2 = 0.15 - Math.sin(f.stateT * 0.9) * 0.08;
      limb(ctx, shX, shY, shX + 56, shY - 14 + a1 * 30, 9, flash ? '#fff' : '#232323');
      limb(ctx, -4, shY, shX + 50, shY + 6 + a2 * 30, 9, flash ? '#fff' : '#232323');
      drawPistol(ctx, shX + 58, shY - 14 + a1 * 30, a1, 1);
      drawPistol(ctx, shX + 52, shY + 6 + a2 * 30, a2, 1);
      if (f.attack.phase === 'active' && f.stateT % 6 < 3) {
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(shX + 92, shY - 14, 12, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // idle / walk / light shot: right arm extends with extension
      const hx = shX + 18 + ext * 46;
      const hy = shY + 6 - ext * 18;
      limb(ctx, shX, shY, hx, hy, 9, flash ? '#fff' : '#232323');
      drawPistol(ctx, hx + 4, hy, -0.1 * (1 - ext), 1);
      if (f.attack && f.attack.phase === 'active' && f.attack.key === 'light') {
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(hx + 38, hy - 2, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(hx + 38, hy - 2); ctx.lineTo(hx + 58, hy - 2); ctx.stroke();
      }
      // left arm relaxed
      limb(ctx, -4, shY, -12, -108 + bob, 9, flash ? '#fff' : '#232323');
    }
  }
  ctx.restore();
}

function drawRuneGlyph(ctx, x, y, s, rot, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(-s * 0.7, s * 0.6);
  ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke();
  ctx.restore();
}

function drawUmbra(ctx, f, t) {
  const p = poseOf(f);
  const hover = Math.sin(t * 0.04) * 5;
  const bob = p.bob;
  ctx.save();
  ctx.translate(f.x, f.y + hover);
  if (f.state === 'ko') {
    ctx.rotate(f.facing * Math.PI / 2 * 0.94);
    ctx.translate(0, -10);
  } else {
    ctx.scale(f.facing, 1);
    ctx.rotate(p.lean);
  }
  ctx.globalAlpha = p.fade;
  const flash = f.flash > 0;
  const robe = flash ? '#ffffff' : '#2a2140';
  const robeDark = flash ? '#e8e8e8' : '#1a1428';

  if (f.state !== 'ko') {
    // robe: bell shape with tattered hem
    ctx.fillStyle = robe;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-20, -160);
    ctx.quadraticCurveTo(-34, -110, -40, -58);
    ctx.lineTo(-30, -34); ctx.lineTo(-18, -52); ctx.lineTo(-8, -32);
    ctx.lineTo(2, -50); ctx.lineTo(12, -30); ctx.lineTo(22, -50);
    ctx.lineTo(32, -34); ctx.lineTo(38, -58);
    ctx.quadraticCurveTo(32, -110, 20, -160);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // robe folds
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-12, -150); ctx.quadraticCurveTo(-16, -100, -14, -50); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -150); ctx.quadraticCurveTo(14, -100, 12, -50); ctx.stroke();
    // violet rune trim on the hem
    ctx.fillStyle = flash ? '#fff' : COLORS.violet;
    for (let i = -2; i <= 2; i++) {
      drawRuneGlyph(ctx, i * 13, -44, 5, 0, flash ? '#fff' : COLORS.violetGlow);
    }
    // hood + void face
    ctx.fillStyle = robeDark;
    ctx.beginPath();
    ctx.moveTo(-18, -158);
    ctx.quadraticCurveTo(-20, -196, 0, -202);
    ctx.quadraticCurveTo(20, -196, 18, -158);
    ctx.quadraticCurveTo(0, -148, -18, -158);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#050505';
    ctx.beginPath(); ctx.ellipse(1, -176, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
    // glowing violet eyes
    const eyeGlow = 0.7 + 0.3 * Math.sin(t * 0.07);
    ctx.fillStyle = `rgba(183,140,255,${eyeGlow})`;
    ctx.beginPath(); ctx.ellipse(-4, -178, 3, 4.5, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -178, 3, 4.5, 0.2, 0, Math.PI * 2); ctx.fill();
    // orbiting runes
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = t * 0.02 + (i / n) * Math.PI * 2;
      const rx = Math.cos(a) * 62;
      const ry = -118 + Math.sin(a) * 42;
      ctx.globalAlpha = p.fade * (0.55 + 0.45 * Math.sin(a + t * 0.03));
      drawRuneGlyph(ctx, rx, ry, 7, a, flash ? '#fff' : COLORS.violetGlow);
    }
    ctx.globalAlpha = p.fade;
  } else {
    // KO: collapsed robe pile
    ctx.fillStyle = robe;
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-34, 0); ctx.quadraticCurveTo(-30, -30, 0, -34);
    ctx.quadraticCurveTo(30, -30, 34, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = robeDark;
    ctx.beginPath(); ctx.ellipse(-6, -30, 14, 12, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // --- arms / magic (not in KO) ---
  if (f.state !== 'ko') {
    const shX = 8, shY = -138 + bob;
    const ext = p.armExt;
    if (f.state === 'win') {
      // signature pose: hand raised, runes swirl
      limb(ctx, shX, shY, 26, -196, 10, flash ? '#fff' : robe);
      const swirl = t * 0.12;
      ctx.save();
      ctx.strokeStyle = COLORS.violetGlow;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(30, -206, 22 + Math.sin(swirl) * 4, swirl, swirl + Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(30, -206, 34, -swirl, -swirl + Math.PI * 1.2); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = COLORS.violetGlow;
      ctx.beginPath(); ctx.arc(30, -206, 7, 0, Math.PI * 2); ctx.fill();
      limb(ctx, -8, shY, -22, -104, 10, flash ? '#fff' : robe);
    } else if (f.state === 'block') {
      limb(ctx, shX, shY, 36, -118, 10, flash ? '#fff' : robe);
      limb(ctx, -8, shY, 30, -100, 10, flash ? '#fff' : robe);
      // rune shield circle
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.2 * Math.sin(t * 0.2);
      ctx.strokeStyle = COLORS.violetGlow;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(52, -118, 36, -1.2, 1.2); ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const a = -1 + i * 0.5;
        drawRuneGlyph(ctx, 52 + Math.cos(a) * 36, -118 + Math.sin(a) * 36, 5, a, COLORS.violetGlow);
      }
      ctx.restore();
    } else if (f.attack && f.attack.key === 'heavy') {
      // magic claw swipe
      const ang = -1.2 + ext * 2.2;
      const hx = shX + Math.cos(ang) * 54;
      const hy = shY + Math.sin(ang) * 54;
      limb(ctx, shX, shY, hx, hy, 10, flash ? '#fff' : robe);
      if (f.attack.phase === 'active') {
        ctx.strokeStyle = COLORS.violetGlow;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath(); ctx.arc(shX + 20, shY, 52, -0.7 + i * 0.35, 0.5 + i * 0.35); ctx.stroke();
        }
      }
    } else if (f.attack && f.attack.key === 'special') {
      // both hands raised, meteor forming above
      limb(ctx, shX, shY, 30, -196, 10, flash ? '#fff' : robe);
      limb(ctx, -8, shY, -6, -198, 10, flash ? '#fff' : robe);
      if (f.attack.phase !== 'recovery') {
        const r = 12 + Math.sin(t * 0.3) * 4;
        const mg = ctx.createRadialGradient(12, -216, 2, 12, -216, r + 18);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.4, COLORS.violet);
        mg.addColorStop(1, 'rgba(139,61,255,0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(12, -216, r + 18, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // idle / walk / light bolt: hand extended, bolt orb forming
      const hx = shX + 16 + ext * 44;
      const hy = shY + 4 - ext * 14;
      limb(ctx, shX, shY, hx, hy, 10, flash ? '#fff' : robe);
      if (f.attack && f.attack.phase === 'active' && f.attack.key === 'light') {
        const bg = ctx.createRadialGradient(hx + 22, hy, 2, hx + 22, hy, 24);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.5, COLORS.violet);
        bg.addColorStop(1, 'rgba(139,61,255,0)');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(hx + 22, hy, 24, 0, Math.PI * 2); ctx.fill();
      } else if (f.state === 'idle' || f.state === 'walk') {
        ctx.fillStyle = `rgba(183,140,255,${0.5 + 0.3 * Math.sin(t * 0.08)})`;
        ctx.beginPath(); ctx.arc(hx + 6, hy, 5, 0, Math.PI * 2); ctx.fill();
      }
      limb(ctx, -8, shY, -20, -102 + bob, 10, flash ? '#fff' : robe);
    }
  }
  ctx.restore();
}

export function drawFighter(ctx, f, t) {
  // ground shadow
  const groundY = FLOOR;
  const hover = f.def.hover ? Math.sin(t * 0.04) * 5 : 0;
  const squash = f.state === 'ko' ? 0.4 : 1;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(f.x, groundY + 8, 52 * squash + 20, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (f.id === 'vex') drawVex(ctx, f, t);
  else drawUmbra(ctx, f, t + hover * 0);
}

export function drawProjectile(ctx, pr, t) {
  ctx.save();
  // trail
  if (pr.kind === 'bolt' || pr.kind === 'meteor') {
    ctx.strokeStyle = pr.kind === 'meteor' ? 'rgba(255,120,60,0.7)' : 'rgba(139,61,255,0.6)';
    ctx.lineWidth = pr.big ? 8 : 4;
    ctx.beginPath();
    pr.trail.forEach((tp, i) => { if (i === 0) ctx.moveTo(tp.x, tp.y); else ctx.lineTo(tp.x, tp.y); });
    ctx.lineTo(pr.x, pr.y);
    ctx.stroke();
  }
  if (pr.kind === 'shot') {
    // tracer line
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(pr.x - Math.sign(pr.vx) * 26, pr.y); ctx.lineTo(pr.x, pr.y); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 3.5, 0, Math.PI * 2); ctx.fill();
  } else if (pr.kind === 'bolt') {
    const g = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, pr.size + 10);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, COLORS.violet);
    g.addColorStop(1, 'rgba(139,61,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.size + 10, 0, Math.PI * 2); ctx.fill();
    drawRuneGlyph(ctx, pr.x, pr.y, 6, t * 0.1, '#ffffff');
  } else if (pr.kind === 'meteor') {
    const g = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, pr.size + 26);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#ff9a3c');
    g.addColorStop(0.7, COLORS.violet);
    g.addColorStop(1, 'rgba(139,61,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.size + 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a0a3c';
    ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.size * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// --- HUD --------------------------------------------------------------------
function drawPortrait(ctx, x, y, id) {
  ctx.save();
  panel(ctx, x, y, 78, 78, '#1c1c1c');
  ctx.beginPath(); ctx.rect(x, y, 78, 78); ctx.clip();
  if (id === 'vex') {
    ctx.fillStyle = '#e8d5b8';
    ctx.beginPath(); ctx.arc(x + 39, y + 46, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d1d1d';
    ctx.beginPath(); ctx.ellipse(x + 39, y + 26, 38, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 22, y + 26); ctx.quadraticCurveTo(x + 24, y + 2, x + 39, y + 2); ctx.quadraticCurveTo(x + 54, y + 2, x + 56, y + 26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = COLORS.red; ctx.fillRect(x + 22, y + 20, 34, 5);
    ctx.fillStyle = COLORS.red;
    ctx.beginPath(); ctx.moveTo(x + 24, y + 62); ctx.quadraticCurveTo(x + 39, y + 56, x + 54, y + 62); ctx.lineTo(x + 50, y + 72); ctx.quadraticCurveTo(x + 39, y + 68, x + 28, y + 72); ctx.closePath(); ctx.fill();
    // skull marks
    ctx.fillStyle = '#f2efe6';
    ctx.beginPath(); ctx.arc(x + 8, y + 70, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 70, y + 70, 5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#1a1428';
    ctx.beginPath(); ctx.moveTo(x + 12, y + 78); ctx.quadraticCurveTo(x + 10, y + 20, x + 39, y + 12); ctx.quadraticCurveTo(x + 68, y + 20, x + 66, y + 78); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#050505';
    ctx.beginPath(); ctx.ellipse(x + 39, y + 42, 16, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b78cff';
    ctx.beginPath(); ctx.ellipse(x + 33, y + 40, 3, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 45, y + 40, 3, 5, 0, 0, Math.PI * 2); ctx.fill();
    drawRuneGlyph(ctx, x + 14, y + 62, 5, 0.4, COLORS.violetGlow);
    drawRuneGlyph(ctx, x + 64, y + 62, 5, -0.4, COLORS.violetGlow);
  }
  ctx.restore();
  halftone(ctx, x, y, 78, 78, 10, 2.4, 0.1);
}

function healthBar(ctx, x, y, w, pct, color, flip) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.fillStyle = '#0c0c0c';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w - 14, 30); ctx.lineTo(0, 30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
  const inner = Math.max(0, pct / 100);
  const bw = (w - 8) * inner;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, color);
  grad.addColorStop(1, '#ffffff');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(4, 4); ctx.lineTo(4 + bw, 4);
  ctx.lineTo(4 + bw - 10, 26); ctx.lineTo(4, 26);
  ctx.closePath(); ctx.fill();
  // damage ghost (white segment at the end)
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(4 + bw, 4, Math.min(26, (w - 8) * (1 - inner)), 22);
  ctx.restore();
}

export function drawHUD(ctx, g) {
  const a = g.fighterA, b = g.fighterB;
  // left: Vex
  drawPortrait(ctx, 26, 22, a.id);
  healthBar(ctx, 114, 26, 400, (a.hp / MAX_HP) * 100, COLORS.red, false);
  ctx.fillStyle = '#fff';
  ctx.font = '900 26px "Arial Black", sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(a.name, 120, 74);
  ctx.fillStyle = COLORS.red;
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.fillText(`${Math.ceil((a.hp / MAX_HP) * 100)}%`, 190, 74);
  // round pips
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < a.wins ? COLORS.gold : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(250 + i * 24, 74, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = '#cfcfcf';
  ctx.font = '700 15px "Arial Black", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(a.def.title, 120, 104);
  // pistol icons
  ctx.fillStyle = '#1a1a1a';
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillRect(280, 92, 30, 8); ctx.strokeRect(280, 92, 30, 8);
  ctx.fillRect(314, 92, 30, 8); ctx.strokeRect(314, 92, 30, 8);

  // right: Umbra (mirrored)
  drawPortrait(ctx, W - 104, 22, b.id);
  healthBar(ctx, W - 514, 26, 400, (b.hp / MAX_HP) * 100, COLORS.violet, true);
  ctx.fillStyle = '#fff';
  ctx.font = '900 26px "Arial Black", sans-serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText(b.name, W - 120, 74);
  ctx.fillStyle = COLORS.violetGlow;
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.fillText(`${Math.ceil((b.hp / MAX_HP) * 100)}%`, W - 250, 74);
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < b.wins ? COLORS.gold : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(W - 320 - i * 24, 74, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = '#cfcfcf';
  ctx.font = '700 15px "Arial Black", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(b.def.title, W - 120, 104);
  // rune icons
  drawRuneGlyph(ctx, W - 300, 100, 9, 0.3, COLORS.violetGlow);
  drawRuneGlyph(ctx, W - 268, 100, 9, -0.3, COLORS.violetGlow);

  // centre: round + timer
  ctx.save();
  ctx.translate(W / 2, 18);
  ctx.fillStyle = '#141414';
  ctx.beginPath();
  ctx.moveTo(-72, 0); ctx.lineTo(72, 0); ctx.lineTo(60, 96); ctx.lineTo(-60, 96);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f2efe6'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#f2efe6';
  ctx.font = '900 17px "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`ROUND ${g.round}`, 0, 14);
  ctx.font = '900 46px "Arial Black", sans-serif';
  ctx.fillStyle = g.timeLeft <= 10 ? COLORS.red : '#ffffff';
  ctx.fillText(String(Math.max(0, Math.ceil(g.timeLeft))), 0, 50);
  ctx.font = '700 11px "Arial Black", sans-serif';
  ctx.fillStyle = '#cfcfcf';
  ctx.fillText('SECONDS', 0, 82);
  ctx.restore();

  // special cooldown pips
  const cdA = a.cooldowns.special, cdB = b.cooldowns.special;
  ctx.font = '700 12px "Arial Black", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = cdA <= 0 ? COLORS.gold : 'rgba(255,255,255,0.4)';
  ctx.fillText(cdA <= 0 ? 'SPECIAL READY [H]' : 'SPECIAL CHARGING...', 120, 128);
  ctx.textAlign = 'right';
  ctx.fillStyle = cdB <= 0 ? COLORS.gold : 'rgba(255,255,255,0.4)';
  ctx.fillText(cdB <= 0 ? 'SPECIAL READY [;]' : 'SPECIAL CHARGING...', W - 120, 128);
}

// --- screens ------------------------------------------------------------------
export function drawTitle(ctx, g, t, sel) {
  // comic cover: big title, fighters posing, mode buttons
  ctx.fillStyle = '#101010';
  ctx.fillRect(0, 0, W, H);
  // halftone sky
  halftone(ctx, 0, 0, W, 320, 13, 3.4, 0.12);
  // gold spotlight
  const sp = ctx.createRadialGradient(640, 120, 20, 640, 120, 560);
  sp.addColorStop(0, 'rgba(232,169,28,0.25)');
  sp.addColorStop(1, 'rgba(232,169,28,0)');
  ctx.fillStyle = sp;
  ctx.fillRect(0, 0, W, H);

  // fighters posing at the sides
  drawFighter(ctx, { ...g.fighterA, x: 185, y: FLOOR }, t);
  drawFighter(ctx, { ...g.fighterB, x: 1095, y: FLOOR - g.fighterB.def.hover }, t);

  outlineText(ctx, 'THE VAULT', 640, 150, 96, COLORS.paper, 12);
  outlineText(ctx, 'AN UNDERGROUND FIGHT FOR DIRTY MONEY', 640, 222, 22, COLORS.gold, 5);

  // mode buttons
  const buttons = [
    { id: '1p', label: '1P  VS  CPU', sub: 'PICK YOUR FIGHTER', y: 330 },
    { id: '2p', label: '2P  LOCAL', sub: 'SAME KEYBOARD', y: 420 },
    { id: 'how', label: 'HOW TO PLAY', sub: 'CONTROLS & MOVES', y: 510 },
  ];
  g._buttons = [];
  buttons.forEach((bt, i) => {
    const hover = sel === i;
    const bw = 460, bh = 64;
    const x = 640 - bw / 2, y = bt.y;
    ctx.save();
    ctx.fillStyle = hover ? COLORS.gold : '#f2efe6';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = hover ? '#141414' : '#141414';
    ctx.font = '900 30px "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(bt.label, 640, y + 24);
    ctx.font = '700 13px "Arial Black", sans-serif';
    ctx.fillStyle = hover ? '#3a2c00' : '#666';
    ctx.fillText(bt.sub, 640, y + 50);
    ctx.restore();
    g._buttons.push({ id: bt.id, x, y, w: bw, h: bh, index: i });
  });
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '600 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Best of 3 rounds  •  60 seconds  •  Winner takes the suitcase', 640, 600);
  ctx.fillText('An original game. No real fighters, no copied art.', 640, 626);
}

export function drawHowTo(ctx, g, t) {
  ctx.fillStyle = 'rgba(10,10,10,0.92)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 140, 60, 1000, 600, '#f2efe6');
  outlineText(ctx, 'HOW TO PLAY', 640, 108, 40, COLORS.paper, 8);
  ctx.fillStyle = '#141414';
  ctx.font = '700 20px "Arial Black", sans-serif';
  ctx.textAlign = 'left';
  const rows = [
    ['VEX — PLAYER 1', COLORS.red, [
      'A / D — move      W — jump      S — block (hold)',
      'F — double-tap shot      G — pistol whip',
      'H — FAN THE HAMMER (special)',
      'Double-tap A / D or SHIFT — roll dodge',
    ]],
    ['UMBRA — PLAYER 2', COLORS.violet, [
      'ARROW KEYS — move / jump / block (hold DOWN)',
      'K — arcane bolt      L — magic claw',
      '; — METEOR FIREBALL (special)',
      'Double-tap ARROWS or / — blink dodge',
    ]],
  ];
  let y = 160;
  rows.forEach(([title, color, lines]) => {
    ctx.fillStyle = color;
    ctx.fillText(title, 180, y);
    y += 34;
    ctx.fillStyle = '#333';
    ctx.font = '600 19px Georgia, serif';
    lines.forEach(ln => { ctx.fillText(ln, 200, y); y += 30; });
    y += 18;
    ctx.font = '700 20px "Arial Black", sans-serif';
  });
  ctx.fillStyle = '#141414';
  ctx.font = '600 19px Georgia, serif';
  ctx.fillText('Blocking absorbs hits for a little chip damage. First to win 2 rounds takes the suitcase.', 180, y + 6);
  ctx.fillText('In 1P mode the computer fights the other side. Press any key or click to go back.', 180, y + 36);
  g._buttons = [{ id: 'back', x: 140, y: 60, w: 1000, h: 600, index: 0 }];
}

export function drawPick(ctx, g, t, sel) {
  ctx.fillStyle = '#101010';
  ctx.fillRect(0, 0, W, H);
  halftone(ctx, 0, 0, W, 300, 13, 3.4, 0.12);
  outlineText(ctx, 'CHOOSE YOUR FIGHTER', 640, 110, 52, COLORS.paper, 9);
  const cards = [
    { id: 'vex', x: 210, color: COLORS.red, name: 'VEX', sub: 'DUAL PISTOLS', desc: ['Quick shots. A rolling dodge.', 'Owes a debt. Tonight it gets paid.'] },
    { id: 'umbra', x: 700, color: COLORS.violet, name: 'UMBRA', sub: 'ARCANE BOLTS', desc: ['Long-range bolts. A blink dodge.', 'Needs the money for his experiments.'] },
  ];
  g._buttons = [];
  cards.forEach((c, i) => {
    const hover = sel === i;
    panel(ctx, c.x, 180, 370, 400, hover ? '#ffffff' : '#f2efe6');
    if (hover) {
      ctx.strokeStyle = c.color; ctx.lineWidth = 6;
      ctx.strokeRect(c.x + 4, 184, 362, 392);
    }
    ctx.fillStyle = c.color;
    ctx.font = '900 44px "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(c.name, c.x + 185, 240);
    ctx.fillStyle = '#333';
    ctx.font = '700 18px "Arial Black", sans-serif';
    ctx.fillText(c.sub, c.x + 185, 280);
    ctx.fillStyle = '#333';
    ctx.font = '600 19px Georgia, serif';
    c.desc.forEach((ln, j) => ctx.fillText(ln, c.x + 185, 330 + j * 30));
    ctx.fillStyle = c.color;
    ctx.font = '900 22px "Arial Black", sans-serif';
    ctx.fillText('CLICK OR PRESS ENTER', c.x + 185, 520);
    g._buttons.push({ id: c.id, x: c.x, y: 180, w: 370, h: 400, index: i });
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('The computer plays the other fighter.', 640, 630);
}

// --- cutscene -------------------------------------------------------------------
export const CUTSCENES = [
  {
    title: 'THE VAULT',
    lines: ['An underground black-market pit.', 'It only knows money — not people.'],
    accent: COLORS.gold,
  },
  {
    title: 'THE PRIZE',
    lines: ['Tonight’s prize: a suitcase of unmarked bills.', 'Winner takes all.'],
    accent: COLORS.gold,
  },
  {
    title: 'VEX WALKS IN',
    lines: ['The debt he owes must be paid tonight.', 'He did not come here to lose.'],
    accent: COLORS.red,
  },
  {
    title: 'UMBRA EMERGES',
    lines: ['He wants not the money, but what it can buy:', 'mysterious ingredients for his experiments.'],
    accent: COLORS.violet,
  },
];

function drawCutsceneArt(ctx, idx, x, y, w, h, t) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#161616';
  ctx.fillRect(x, y, w, h);
  if (idx === 0) {
    // the pit: brick wall, fence, crowd
    ctx.fillStyle = '#26262a'; ctx.fillRect(x, y, w, h * 0.6);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2;
    for (let yy = y + 20; yy < y + h * 0.6; yy += 24) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    ctx.fillStyle = '#0c0c0c';
    for (let i = 0; i < 9; i++) {
      const cx = x + 30 + i * ((w - 60) / 8);
      ctx.beginPath(); ctx.arc(cx, y + h * 0.72, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - 18, y + h * 0.72, 36, h * 0.28);
    }
    ctx.fillStyle = COLORS.gold;
    ctx.font = '900 64px "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('$', x + w / 2, y + h * 0.32);
  } else if (idx === 1) {
    // the suitcase of bills, open, gold light spilling out
    ctx.fillStyle = '#1c1c1c'; ctx.fillRect(x, y, w, h);
    const g = ctx.createRadialGradient(x + w / 2, y + h * 0.42, 10, x + w / 2, y + h * 0.42, 170);
    g.addColorStop(0, 'rgba(232,169,28,0.4)');
    g.addColorStop(1, 'rgba(232,169,28,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.translate(x + w / 2, y + h * 0.58);
    // banknotes fanned out of the open case
    ctx.fillStyle = '#cfc39a';
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.save();
      ctx.translate(i * 26, -46 - Math.abs(i) * -6);
      ctx.rotate(i * 0.22);
      ctx.beginPath(); ctx.rect(-16, -9, 32, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8a91c';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 0);
      ctx.fillStyle = '#cfc39a';
      ctx.restore();
    }
    // case body
    ctx.fillStyle = '#3a2c14';
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.rect(-95, -38, 190, 84); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(-95, -6, 190, 12);
    ctx.fillStyle = '#e8a91c';
    ctx.fillRect(-18, -12, 12, 24);
    ctx.fillRect(6, -12, 12, 24);
    // handle
    ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-34, -38); ctx.lineTo(-34, -58); ctx.lineTo(34, -58); ctx.lineTo(34, -38); ctx.stroke();
    ctx.restore();
  } else if (idx === 2) {
    // Vex silhouette walking in
    ctx.fillStyle = '#1c1c1c'; ctx.fillRect(x, y, w, h);
    const g = ctx.createRadialGradient(x + w / 2, y + h * 0.4, 10, x + w / 2, y + h * 0.4, 200);
    g.addColorStop(0, 'rgba(232,169,28,0.22)');
    g.addColorStop(1, 'rgba(232,169,28,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#050505';
    ctx.save();
    ctx.translate(x + w / 2, y + h * 0.84);
    // long coat: shoulders, waist, flared hem
    ctx.beginPath();
    ctx.moveTo(-26, -168);
    ctx.quadraticCurveTo(-34, -120, -40, -52);
    ctx.lineTo(-14, -46);
    ctx.lineTo(-8, -90);
    ctx.lineTo(8, -90);
    ctx.lineTo(14, -46);
    ctx.lineTo(40, -52);
    ctx.quadraticCurveTo(34, -120, 26, -168);
    ctx.closePath(); ctx.fill();
    // legs
    ctx.fillRect(-24, -52, 14, 52);
    ctx.fillRect(10, -52, 14, 52);
    // head + wide-brim hat
    ctx.beginPath(); ctx.arc(0, -182, 16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -196, 40, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-16, -196); ctx.quadraticCurveTo(-14, -220, 0, -220);
    ctx.quadraticCurveTo(14, -220, 16, -196);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // red scarf band
    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 16, y + h * 0.84 - 164);
    ctx.lineTo(x + w / 2 + 16, y + h * 0.84 - 164);
    ctx.lineTo(x + w / 2 + 10, y + h * 0.84 - 152);
    ctx.lineTo(x + w / 2 - 10, y + h * 0.84 - 152);
    ctx.closePath(); ctx.fill();
  } else {
    // Umbra in the shadows
    ctx.fillStyle = '#0d0a18'; ctx.fillRect(x, y, w, h);
    for (let i = 0; i < 6; i++) {
      const a = t * 0.015 + i * 1.05;
      drawRuneGlyph(ctx, x + w / 2 + Math.cos(a) * 130, y + h * 0.45 + Math.sin(a) * 70, 10, a, COLORS.violetGlow);
    }
    ctx.fillStyle = '#1a1428';
    ctx.save();
    ctx.translate(x + w / 2, y + h * 0.85);
    ctx.beginPath(); ctx.moveTo(-46, 0); ctx.quadraticCurveTo(-52, -140, 0, -170); ctx.quadraticCurveTo(52, -140, 46, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#050505';
    ctx.beginPath(); ctx.ellipse(0, -150, 20, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#b78cff';
    ctx.beginPath(); ctx.ellipse(x + w / 2 - 8, y + h * 0.85 - 152, 3.5, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + w / 2 + 8, y + h * 0.85 - 152, 3.5, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  halftone(ctx, x, y, w, h, 12, 3, 0.12);
  ctx.restore();
}

export function drawCutscenePanel(ctx, idx, t, big = true) {
  const c = CUTSCENES[idx];
  if (big) {
    ctx.fillStyle = '#0c0c0c';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, 240, 70, 800, 470, '#f2efe6');
    drawCutsceneArt(ctx, idx, 248, 78, 784, 330, t);
    ctx.fillStyle = '#141414';
    ctx.fillRect(248, 408, 784, 6);
    outlineText(ctx, c.title, 640, 452, 34, c.accent, 6);
    ctx.fillStyle = '#222';
    ctx.font = '600 22px Georgia, serif';
    ctx.textAlign = 'center';
    c.lines.forEach((ln, i) => ctx.fillText(ln, 640, 496 + i * 30));
    // progress dots
    CUTSCENES.forEach((_, i) => {
      ctx.fillStyle = i === idx ? c.accent : 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.arc(600 + i * 26, 580, 7, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 15px Georgia, serif';
    ctx.fillText('Press any key or click to continue', 640, 620);
  }
}

function wrapText(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function drawCutsceneGrid(ctx, t) {
  // All four panels at once — the deterministic ?shot=cutscene view.
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(0, 0, W, H);
  outlineText(ctx, 'THE VAULT', 640, 56, 44, COLORS.paper, 8);
  const cw = 580, ch = 250;
  const xs = [40, 660], ys = [100, 380];
  CUTSCENES.forEach((c, i) => {
    const x = xs[i % 2], y = ys[Math.floor(i / 2)];
    panel(ctx, x, y, cw, ch, '#f2efe6');
    drawCutsceneArt(ctx, i, x + 8, y + 8, 210, ch - 16, t);
    ctx.fillStyle = c.accent;
    ctx.font = '900 26px "Arial Black", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(c.title, x + 240, y + 44);
    ctx.fillStyle = '#222';
    ctx.font = '600 19px Georgia, serif';
    let ly = y + 92;
    c.lines.forEach((ln) => {
      wrapText(ctx, ln, 322).forEach((wl) => {
        ctx.fillText(wl, x + 240, ly);
        ly += 28;
      });
    });
    ctx.fillStyle = '#888';
    ctx.font = '900 16px "Arial Black", sans-serif';
    ctx.fillText(`PANEL ${i + 1} / 4`, x + 240, y + ch - 30);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('The fight begins after the fourth panel.', 640, 668);
}

// --- banners & endings ---------------------------------------------------------
export function drawCenterBanner(ctx, text, sub, color, t) {
  ctx.save();
  const pop = Math.min(1, t / 12);
  ctx.translate(640, 300);
  ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
  ctx.rotate(-0.03);
  ctx.fillStyle = 'rgba(20,20,20,0.92)';
  ctx.fillRect(-360, -64, 720, 128);
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.strokeRect(-360, -64, 720, 128);
  outlineText(ctx, text, 0, -8, 64, color, 10);
  if (sub) {
    ctx.fillStyle = '#f2efe6';
    ctx.font = '700 20px "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sub, 0, 40);
  }
  ctx.restore();
}

export function drawWinnerBanner(ctx, winner, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,10,10,0.55)';
  ctx.fillRect(0, 0, W, H);
  const pop = Math.min(1, t / 14);
  ctx.translate(640, 300);
  ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
  ctx.rotate(-0.02);
  // starburst
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 250 : 205;
    const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.62;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
  outlineText(ctx, 'WINNER', 0, -66, 52, '#141414', 7);
  outlineText(ctx, winner.name, 0, 6, 84, winner.color, 12);
  ctx.fillStyle = '#141414';
  ctx.font = '700 20px "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(winner.def.title, 0, 66);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press any key to see the ending', 640, 660);
}

export function drawEndingVex(ctx, t) {
  // Cold night street: Vex walks out with the suitcase, gold light on his face.
  ctx.fillStyle = '#0b0e1a';
  ctx.fillRect(0, 0, W, H);
  // moon + buildings
  ctx.fillStyle = '#e8e4d8';
  ctx.beginPath(); ctx.arc(1152, 92, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(232,228,216,0.15)';
  ctx.beginPath(); ctx.arc(1152, 92, 68, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14161f';
  [60, 210, 380, 900, 1060, 1200].forEach((bx, i) => {
    const bh = 180 + (i % 3) * 70;
    ctx.fillRect(bx, 560 - bh, 120, bh);
    ctx.fillStyle = 'rgba(255,179,71,0.5)';
    for (let wy = 560 - bh + 24; wy < 520; wy += 44) {
      if ((i + wy) % 3 === 0) ctx.fillRect(bx + 20 + (wy % 60), wy, 16, 20);
    }
    ctx.fillStyle = '#14161f';
  });
  // street
  ctx.fillStyle = '#1e1e24';
  ctx.fillRect(0, 560, W, 160);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 560, W, 4);
  // parting crowd silhouettes
  ctx.fillStyle = '#050505';
  for (let i = 0; i < 7; i++) {
    const cx = 80 + i * 62;
    ctx.beginPath(); ctx.arc(cx, 520, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 16, 520, 32, 60);
  }
  for (let i = 0; i < 6; i++) {
    const cx = 950 + i * 58;
    ctx.beginPath(); ctx.arc(cx, 520, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 16, 520, 32, 60);
  }
  // Vex walking away, coat billowing, suitcase in hand
  ctx.save();
  ctx.translate(640, 560);
  ctx.fillStyle = '#232323';
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  const sway = Math.sin(t * 0.05) * 5;
  ctx.beginPath();
  ctx.moveTo(-16, -160);
  ctx.quadraticCurveTo(-32 + sway, -110, -38 + sway, -44);
  ctx.lineTo(30 + sway, -44);
  ctx.quadraticCurveTo(24, -110, 16, -160);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8d5b8';
  ctx.beginPath(); ctx.arc(0, -172, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath(); ctx.ellipse(0, -182, 30, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-13, -182); ctx.quadraticCurveTo(-11, -202, 0, -202); ctx.quadraticCurveTo(15, -202, 13, -182); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = COLORS.red;
  ctx.fillRect(-13, -188, 26, 4);
  // suitcase, opening with gold light
  ctx.save();
  ctx.translate(52, -52);
  ctx.rotate(0.15);
  ctx.fillStyle = '#3a2c14';
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.rect(-30, -18, 60, 36); ctx.fill(); ctx.stroke();
  ctx.restore();
  const g = ctx.createRadialGradient(700, 500, 10, 700, 500, 190);
  g.addColorStop(0, 'rgba(232,169,28,0.55)');
  g.addColorStop(1, 'rgba(232,169,28,0)');
  ctx.fillStyle = g;
  ctx.fillRect(480, 300, 440, 300);
  ctx.restore();

  captionBox(ctx, 190, 40, 900, [
    'Vex picks up the suitcase and walks out of The Vault,',
    'through the parting crowd, into the cold night.',
    'He opens it. Gold light falls on his face.',
    'The debt is paid. He is free —',
    'but this freedom was bought with someone else’s blood.',
  ], 20);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press any key for rematch or title', 640, 690);
}

export function drawEndingUmbra(ctx, t) {
  // Wide perspective: a huge GREEN cauldron dominates the foreground,
  // Umbra behind it, laughing, throwing ingredients in.
  ctx.fillStyle = '#0d0a18';
  ctx.fillRect(0, 0, W, H);
  // violet gloom + rune circle on the wall
  const vg = ctx.createRadialGradient(640, 200, 20, 640, 200, 500);
  vg.addColorStop(0, 'rgba(139,61,255,0.25)');
  vg.addColorStop(1, 'rgba(139,61,255,0)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  // Umbra behind the cauldron
  ctx.save();
  ctx.translate(640, 330);
  ctx.fillStyle = '#1a1428';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-70, 60);
  ctx.quadraticCurveTo(-80, -90, 0, -120);
  ctx.quadraticCurveTo(80, -90, 70, 60);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#050505';
  ctx.beginPath(); ctx.ellipse(0, -108, 26, 30, 0, 0, Math.PI * 2); ctx.fill();
  // laughing open mouth
  ctx.fillStyle = '#b78cff';
  ctx.beginPath(); ctx.ellipse(-11, -112, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(11, -112, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3c1258';
  ctx.beginPath(); ctx.ellipse(0, -88, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
  // arms raised, throwing ingredients
  ctx.strokeStyle = '#1a1428'; ctx.lineWidth = 16; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-40, -40); ctx.lineTo(-110, -120); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(40, -40); ctx.lineTo(110, -120); ctx.stroke();
  ctx.restore();
  // falling ingredients
  for (let i = 0; i < 5; i++) {
    const ix = 640 + Math.sin(t * 0.03 + i * 1.3) * 90;
    const iy = 260 + ((t * 1.4 + i * 90) % 180);
    ctx.fillStyle = i % 2 ? COLORS.violetGlow : COLORS.gold;
    ctx.beginPath(); ctx.arc(ix, iy, 6, 0, Math.PI * 2); ctx.fill();
  }
  // the big GREEN cauldron, dominating the lower foreground
  ctx.save();
  ctx.translate(640, 640);
  ctx.fillStyle = '#101010';
  ctx.strokeStyle = INK; ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-360, -120);
  ctx.quadraticCurveTo(-380, 40, -220, 90);
  ctx.lineTo(220, 90);
  ctx.quadraticCurveTo(380, 40, 360, -120);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // bubbling green surface
  ctx.fillStyle = COLORS.green;
  ctx.beginPath();
  ctx.ellipse(0, -118, 350, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
  // bubbles
  for (let i = 0; i < 14; i++) {
    const bx = -300 + ((i * 53 + Math.sin(t * 0.05 + i) * 12) % 600);
    const by = -118 - (Math.abs(Math.sin(t * 0.04 + i * 1.7)) * 26);
    const br = 6 + (i % 4) * 4;
    ctx.fillStyle = i % 3 === 0 ? '#8ff09a' : '#2a9c3a';
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  }
  // something stirs inside
  const stirX = Math.sin(t * 0.06) * 120;
  ctx.fillStyle = '#0c3d14';
  ctx.beginPath(); ctx.ellipse(stirX, -128, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b78cff';
  ctx.beginPath(); ctx.ellipse(stirX - 10, -132, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(stirX + 10, -132, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
  // smoke rising
  for (let i = 0; i < 6; i++) {
    const sx = Math.sin(t * 0.02 + i * 1.1) * 40 + (i - 3) * 46;
    const sy = -180 - ((t * 0.5 + i * 40) % 160);
    ctx.fillStyle = `rgba(180,220,180,${0.25 - ((t * 0.5 + i * 40) % 160) / 640})`;
    ctx.beginPath(); ctx.arc(sx, sy, 18 + i * 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  captionBox(ctx, 190, 30, 900, [
    'Behind the great green cauldron, Umbra laughs.',
    'He throws the ingredients in, one by one.',
    'Green bubbles rise. Something stirs inside.',
    'He does not care who the potion could save.',
    'He only wants to know whether it works.',
  ], 20);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press any key for rematch or title', 640, 690);
}

export function drawRematch(ctx, g, t, sel) {
  ctx.fillStyle = 'rgba(8,8,8,0.88)';
  ctx.fillRect(0, 0, W, H);
  outlineText(ctx, 'THE VAULT', 640, 200, 64, COLORS.paper, 10);
  outlineText(ctx, `${g.winner.name} TAKES THE SUITCASE`, 640, 280, 30, COLORS.gold, 6);
  const buttons = [
    { id: 'rematch', label: 'REMATCH', y: 380 },
    { id: 'title', label: 'BACK TO TITLE', y: 470 },
  ];
  g._buttons = [];
  buttons.forEach((bt, i) => {
    const hover = sel === i;
    const bw = 420, bh = 62;
    const x = 640 - bw / 2, y = bt.y;
    ctx.fillStyle = hover ? COLORS.gold : '#f2efe6';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = '#141414';
    ctx.font = '900 28px "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(bt.label, 640, y + 31);
    g._buttons.push({ id: bt.id, x, y, w: bw, h: bh, index: i });
  });
}

export function drawRoundIntro(ctx, text, sub, t) {
  drawCenterBanner(ctx, text, sub, COLORS.paper, t);
}

export { outlineText, panel, captionBox };
