// effects.js — particles, hit sparks, screen shake, comic impact words,
// muzzle flashes and the gold banknote rain. Deterministic in shot mode.

import { W, H, FLOOR, COLORS } from './config.js';

export function mulberry32fx(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Effects {
  constructor() {
    this.particles = [];   // {x,y,vx,vy,life,maxLife,size,color,kind,rot,vr}
    this.words = [];       // {x,y,text,color,size,life,maxLife,rot}
    this.shake = 0;
    this.flash = 0;        // white flash 0..1
    this.money = [];       // falling banknotes {x,y,vy,rot,vr,s}
    this.moneyActive = false;
    this.slowmo = 1;       // timescale multiplier
  }

  clear() {
    this.particles.length = 0;
    this.words.length = 0;
    this.money.length = 0;
    this.moneyActive = false;
    this.shake = 0; this.flash = 0; this.slowmo = 1;
  }

  addShake(m) { this.shake = Math.min(24, this.shake + m); }

  spawnSparks(x, y, color, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 8;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
        life: 14 + Math.random() * 12, maxLife: 26,
        size: 2.5 + Math.random() * 4,
        color: Math.random() < 0.4 ? '#ffffff' : color,
        kind: 'spark', rot: 0, vr: 0,
      });
    }
    this.addShake(9);
  }

  spawnBlockSpark(x, y, color) {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = 3 + Math.random() * 5;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 10 + Math.random() * 8, maxLife: 18,
        size: 2 + Math.random() * 2.5, color: '#ffe9a8', kind: 'spark', rot: 0, vr: 0,
      });
    }
    this.addShake(2);
  }

  // Super activation burst: a radial spray of sparks plus an expanding ring.
  spawnSuperBurst(x, y, color) {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const sp = 5 + Math.random() * 7;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 18 + Math.random() * 10, maxLife: 28,
        size: 3 + Math.random() * 4,
        color: Math.random() < 0.5 ? '#ffffff' : color,
        kind: 'spark', rot: 0, vr: 0,
      });
    }
    this.particles.push({
      x, y, vx: 0, vy: 0, life: 18, maxLife: 18,
      size: 130, color, kind: 'ring', rot: 0, vr: 0,
    });
    this.particles.push({
      x, y, vx: 0, vy: 0, life: 5, maxLife: 5,
      size: 60, color: '#ffd98a', kind: 'star', rot: 0, vr: 0,
    });
  }

  spawnMuzzle(x, y, dir) {
    for (let i = 0; i < 10; i++) {
      const a = (Math.random() - 0.5) * 0.9;
      const sp = 6 + Math.random() * 6;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp * dir, vy: Math.sin(a) * sp,
        life: 5 + Math.random() * 4, maxLife: 9,
        size: 4 + Math.random() * 4, color: i % 2 ? '#ffb347' : '#ffffff',
        kind: 'spark', rot: 0, vr: 0,
      });
    }
    // star flash
    this.particles.push({
      x, y, vx: 0, vy: 0, life: 4, maxLife: 4,
      size: 44, color: '#ffd98a', kind: 'star', rot: 0, vr: 0,
    });
    this.addShake(4);
  }

  spawnPoof(x, y, color) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 3;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.5,
        life: 16 + Math.random() * 10, maxLife: 26,
        size: 5 + Math.random() * 7, color, kind: 'smoke', rot: 0, vr: 0,
      });
    }
  }

  spawnSwoosh(x, y, dir) {
    this.particles.push({
      x, y, vx: dir * 9, vy: 0, life: 8, maxLife: 8,
      size: 34, color: 'rgba(255,255,255,0.7)', kind: 'arc', rot: 0, vr: 0,
    });
  }

  spawnWord(x, y, text, color, size = 84) {
    this.words.push({
      x, y, text, color, size,
      life: 26, maxLife: 26,
      rot: (Math.random() - 0.5) * 0.24,
    });
  }

  startMoneyRain(n = 70) {
    this.moneyActive = true;
    const rng = mulberry32fx(99);
    for (let i = 0; i < n; i++) {
      this.money.push({
        x: rng() * W, y: -40 - rng() * 500,
        vy: 1.6 + rng() * 2.2, rot: rng() * Math.PI, vr: (rng() - 0.5) * 0.08,
        s: 0.8 + rng() * 0.7, sway: rng() * Math.PI * 2,
      });
    }
  }

  update(dt = 1) {
    this.shake *= 0.86;
    if (this.shake < 0.3) this.shake = 0;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - 0.12);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark') p.vy += 0.25 * dt;
      if (p.kind === 'smoke') { p.vy -= 0.03 * dt; p.vx *= 0.97; }
      p.rot += p.vr * dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const w of this.words) w.life -= dt;
    this.words = this.words.filter(w => w.life > 0);
    if (this.moneyActive) {
      for (const m of this.money) {
        m.y += m.vy * dt;
        m.rot += m.vr * dt;
        m.sway += 0.03 * dt;
        m.x += Math.sin(m.sway) * 0.7 * dt;
        if (m.y > FLOOR + 40) { m.y = FLOOR + 40; m.vy = 0; m.vr = 0; }
      }
    }
  }

  draw(ctx) {
    // particles
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'spark') {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'smoke') {
        ctx.save();
        ctx.globalAlpha = a * 0.55;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'star') {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.lineTo(-4, -p.size); ctx.lineTo(4, -p.size);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      } else if (p.kind === 'arc') {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, -0.9, 0.9); ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'ring') {
        // expanding shockwave ring, growing as it fades
        const prog = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 6 * (1 - prog) + 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, 12 + prog * p.size, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    // comic impact words
    for (const w of this.words) {
      const age = 1 - w.life / w.maxLife;
      const pop = age < 0.25 ? 0.6 + (age / 0.25) * 0.5 : 1.1 - age * 0.12;
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(w.rot);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, w.life / 8);
      ctx.font = `900 ${w.size}px "Arial Black", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#141414';
      ctx.strokeText(w.text, 0, 0);
      ctx.fillStyle = w.color === '#ffffff' ? COLORS.paper : w.color;
      ctx.fillText(w.text, 0, 0);
      ctx.restore();
    }
    // money rain
    for (const m of this.money) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      ctx.scale(m.s, m.s);
      ctx.fillStyle = '#cfc39a';
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(-22, -10, 44, 20); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#141414';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8a91c';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('$', -13, 0); ctx.fillText('$', 13, 0);
      ctx.restore();
    }
    // white flash
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.55})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // Apply current shake to the context transform.
  applyShake(ctx) {
    if (this.shake > 0.3) {
      const dx = (Math.random() - 0.5) * this.shake;
      const dy = (Math.random() - 0.5) * this.shake;
      ctx.translate(dx, dy);
    }
  }
}
