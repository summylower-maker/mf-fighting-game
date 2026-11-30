// main.js — game loop, screens/states, round flow, ?shot= handling.
// Wires input, fighters, CPU, arena, effects, rendering and audio together.

import { W, H, FLOOR, ROUND_TIME, ROUNDS_TO_WIN, FIGHTERS, HIT_WORDS, BLOCK_WORDS } from './config.js';
import { Fighter, Projectile } from './fighter.js';
import { Input } from './input.js';
import { CPU } from './cpu.js';
import { AudioEngine } from './audio.js';
import { Effects } from './effects.js';
import { drawArena } from './arena.js';
import * as R from './render.js';

const $ = (id) => document.getElementById(id);

class Game {
  constructor() {
    this.canvas = $('game');
    this.ctx = this.canvas.getContext('2d');
    this.input = new Input();
    this.audio = new AudioEngine();
    this.fx = new Effects();
    this.fighterA = new Fighter(FIGHTERS.vex, 380, 1);
    this.fighterB = new Fighter(FIGHTERS.umbra, 900, -1);
    this.cpu = null;             // CPU for 1P mode (controls fighterB or A)
    this.mode = '2p';            // '1p' | '2p'
    this.playerPick = 'vex';     // in 1P, who the human plays
    this.state = 'title';        // title | howto | pick | contract | cutscene | intro | fight | roundEnd | win | ending | rematch
    this.sel = 0;                // menu selection index
    this.round = 1;
    this.timeLeft = ROUND_TIME;
    this.stateT = 0;
    this.t = 0;                  // global frame counter
    this.projectiles = [];
    this.cutIndex = 0;
    this.cutT = 0;
    this.winner = null;
    this.loser = null;
    this.slowmoT = 0;
    this.hitstopT = 0;
    this.lastHitWord = 0;
    this.shot = null;            // ?shot= value, or null
    this._buttons = [];
    this._clicked = null;
    this._keyBuf = [];           // buffered Enter/Space for menus

    this.input.attach();
    this._wireDom();
    this._parseShot();
  }

  _wireDom() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') this._keyBuf.push(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.audio.ensure();
      if (this.state === 'title' || this.state === 'howto' || this.state === 'pick' || this.state === 'rematch') {
        this.audio.startMusic();
      }
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.ensure();
      const r = this.canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) * (W / r.width);
      const y = (e.clientY - r.top) * (H / r.height);
      this._clicked = { x, y };
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.audio.stopMusic();
      else if (this.state !== 'fight') this.audio.startMusic();
    });
  }

  _parseShot() {
    const q = new URLSearchParams(location.search);
    this.shot = q.get('shot');
    if (!this.shot) return;
    // Deterministic demo states for screenshots — fixed scenes, no randomness.
    this.audio.muted = true;
    const set = (aHp, bHp, round, time) => {
      this.fighterA.hp = aHp; this.fighterB.hp = bHp;
      this.round = round; this.timeLeft = time;
    };
    if (this.shot === 'title') {
      this.state = 'title'; this.sel = 0;
      this.fighterA.reset(380, 1); this.fighterB.reset(900, -1);
      this.fighterA.state = 'idle'; this.fighterB.state = 'idle';
    } else if (this.shot === 'cutscene') {
      this.state = 'shot-cutscene';
    } else if (this.shot === 'fight') {
      this.state = 'fight';
      set(35, 75, 2, 38);
      this.fighterA.reset(470, 1); this.fighterB.reset(800, -1);
      this.fighterA.hp = 35; this.fighterB.hp = 75;
      // Vex mid-shot with muzzle flash; Umbra casting a bolt
      this.fighterA.startAttack('light');
      this.fighterA.attack.t = this.fighterA.attack.total - 8; // active frame
      this.fighterA.attack.phase = 'active';
      this.fighterA.attack.fired = false;
      this.fighterB.startAttack('light');
      this.fighterB.attack.t = this.fighterB.attack.total - 12;
      this.fighterB.attack.phase = 'active';
      this.fighterB.attack.fired = false;
      this.projectiles.push(new Projectile(this.fighterB, 740, FLOOR - 128, -11, 7, 1, 11, 'bolt', false));
      this.projectiles.push(new Projectile(this.fighterA, 540, FLOOR - 132, 17, 6, 1, 7, 'shot', false));
      this.fx.spawnSparks(640, FLOOR - 120, '#d21f2b', 30);
      this.fx.spawnSparks(640, FLOOR - 120, '#e8a91c', 16);
      this.fx.spawnWord(640, FLOOR - 280, 'HIT!', '#f2efe6', 96);
      this.fx.spawnMuzzle(540, FLOOR - 132, 1);
      this.fx.addShake(0); // keep the frame still for the screenshot
    } else if (this.shot === 'win-vex' || this.shot === 'win-umbra') {
      const vexWins = this.shot === 'win-vex';
      this.state = 'win';
      this.round = 2; this.timeLeft = 21;
      this.winner = vexWins ? this.fighterA : this.fighterB;
      this.loser = vexWins ? this.fighterB : this.fighterA;
      this.winner.wins = 2; this.loser.wins = 1;
      this.winner.reset(vexWins ? 420 : 860, vexWins ? 1 : -1);
      this.loser.reset(vexWins ? 860 : 420, vexWins ? -1 : 1);
      this.winner.state = 'win'; this.winner.stateT = 30;
      this.winner.hp = vexWins ? 62 : 48;
      this.loser.state = 'ko'; this.loser.stateT = 30;
      this.loser.hp = 0;
      this.stateT = 40;
      this.fx.startMoneyRain(80);
      // pre-fall the money so the rain is visible in the still
      for (let i = 0; i < 40; i++) this.fx.update(1);
    }
  }

  // --- flow ---------------------------------------------------------------
  startMatch(mode, pick) {
    this.mode = mode;
    this.playerPick = pick;
    this.fighterA.wins = 0;
    this.fighterB.wins = 0;
    this.round = 1;
    this.cpu = null;
    if (mode === '1p') {
      const cpuFighter = pick === 'vex' ? this.fighterB : this.fighterA;
      const human = pick === 'vex' ? this.fighterA : this.fighterB;
      this.cpu = new CPU(cpuFighter, human);
    }
    this.cutIndex = 0;
    this.cutT = 0;
    // Story beat first: the boss/contract page, then the intro panels.
    this.state = 'contract';
    this.stateT = 0;
  }

  startRound() {
    this.fighterA.reset(380, 1);
    this.fighterB.reset(900, -1);
    this.projectiles.length = 0;
    this.fx.clear();
    this.timeLeft = ROUND_TIME;
    this.state = 'intro';
    this.stateT = 0;
    if (this.cpu) this.cpu.reset();
    this.audio.round();
  }

  endRound(winner, loser, reason) {
    winner.wins++;
    this.winner = winner;
    this.loser = loser;
    this.projectiles.length = 0;
    this.audio.crowd();
    if (winner.wins >= ROUNDS_TO_WIN) {
      // match over — slow-mo win sequence
      this.slowmoT = 45;
      this.state = 'win';
      this.stateT = 0;
      this.winner.state = 'win';
      this.winner.stateT = 0;
      this.loser.state = 'ko';
      this.loser.stateT = 0;
      this.audio.win();
    } else {
      this.round++;
      this.state = 'roundEnd';
      this.stateT = 0;
      this.loser.state = 'ko';
      this.loser.stateT = 0;
    }
  }

  // --- per-frame update ------------------------------------------------------
  update() {
    this.t++;
    this.stateT++;
    const st = this.state;

    if (st === 'title' || st === 'pick' || st === 'rematch') {
      this._updateMenu();
      this.fighterA.walkPhase += 0.02;
      this.fighterB.walkPhase += 0.02;
      this.input.endFrame();
      this._keyBuf.length = 0;
      this._clicked = null;
      return;
    }
    if (st === 'howto') {
      if (this.input.anyPressed() || this._clicked || this._keyBuf.length) {
        this.state = 'title'; this.stateT = 0;
      }
      this.input.endFrame(); this._keyBuf.length = 0; this._clicked = null;
      return;
    }
    if (st === 'contract') {
      // Boss/contract page: skippable on any key/click, and it auto-advances
      // after 5s so it can never block the game.
      if (this.input.anyPressed() || this._clicked || this.stateT > 300) {
        this.cutIndex = 0;
        this.cutT = 0;
        this.state = 'cutscene';
        this.stateT = 0;
      }
      this.input.endFrame(); this._keyBuf.length = 0; this._clicked = null;
      return;
    }
    if (st === 'cutscene') {
      this.cutT++;
      if (this.input.anyPressed() || this._clicked || this.cutT > 170) {
        this.cutIndex++;
        this.cutT = 0;
        if (this.cutIndex >= R.INTRO_PANEL_COUNT) this.startRound();
      }
      this.input.endFrame(); this._keyBuf.length = 0; this._clicked = null;
      return;
    }
    if (st === 'shot-cutscene') {
      this.input.endFrame();
      return;
    }
    if (st === 'intro') {
      if (this.stateT > 95) { this.state = 'fight'; this.stateT = 0; }
      this.input.endFrame();
      return;
    }
    if (st === 'fight') {
      this._updateFight();
      return;
    }
    if (st === 'roundEnd') {
      this._stepKO();
      this.fx.update();
      if (this.stateT > 150) this.startRound();
      this.input.endFrame();
      return;
    }
    if (st === 'win') {
      this._stepKO();
      this.fx.update();
      if (this.slowmoT > 0) this.slowmoT--;
      if (this.stateT > 40 && !this.fx.moneyActive) this.fx.startMoneyRain(70);
      if (this.input.anyPressed() || this._clicked) {
        if (this.stateT > 150) { this.state = 'ending'; this.stateT = 0; }
      }
      this.input.endFrame(); this._keyBuf.length = 0; this._clicked = null;
      return;
    }
    if (st === 'ending') {
      this.fx.update();
      if ((this.input.anyPressed() || this._clicked) && this.stateT > 90) {
        this.state = 'rematch'; this.stateT = 0; this.sel = 0;
      }
      this.input.endFrame(); this._keyBuf.length = 0; this._clicked = null;
      return;
    }
  }

  _updateMenu() {
    const btns = this._buttons || [];
    // keyboard navigation
    if (this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) {
      this.sel = (this.sel + 1) % Math.max(1, btns.length);
    }
    if (this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW')) {
      this.sel = (this.sel - 1 + Math.max(1, btns.length)) % Math.max(1, btns.length);
    }
    let chosen = null;
    if (this._keyBuf.includes('Enter') || this._keyBuf.includes('Space')) {
      chosen = btns[this.sel] ? btns[this.sel].id : null;
    }
    if (this._clicked) {
      for (const b of btns) {
        if (this._clicked.x >= b.x && this._clicked.x <= b.x + b.w &&
            this._clicked.y >= b.y && this._clicked.y <= b.y + b.h) {
          chosen = b.id;
          this.sel = b.index;
        }
      }
    }
    if (!chosen) return;
    this.audio.ensure();
    if (this.state === 'title') {
      if (chosen === '1p') { this.state = 'pick'; this.stateT = 0; this.sel = 0; }
      else if (chosen === '2p') this.startMatch('2p', 'vex');
      else if (chosen === 'how') { this.state = 'howto'; this.stateT = 0; }
    } else if (this.state === 'pick') {
      if (chosen === 'vex' || chosen === 'umbra') this.startMatch('1p', chosen);
    } else if (this.state === 'rematch') {
      if (chosen === 'rematch') this.startMatch(this.mode, this.playerPick);
      else if (chosen === 'title') {
        this.state = 'title'; this.stateT = 0; this.sel = 0;
        // Clear any leftover match state (loser stuck in 'ko' with a frozen
        // white hit-flash) so no stale fighter state can leak onto the title.
        this.fighterA.reset(380, 1);
        this.fighterB.reset(900, -1);
      }
    }
  }

  _updateFight() {
    // hitstop: at most 1-2 frames, only on heavy hits
    if (this.hitstopT > 0) {
      this.hitstopT--;
      this.input.endFrame();
      return;
    }
    // timer (60fps)
    this.timeLeft -= 1 / 60;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      const winner = this.fighterA.hp >= this.fighterB.hp ? this.fighterA : this.fighterB;
      const loser = winner === this.fighterA ? this.fighterB : this.fighterA;
      this.endRound(winner, loser, 'time');
      this.input.endFrame();
      return;
    }

    const inpA = this.input.pollP1();
    let inpB;
    if (this.mode === '1p') {
      if (this.playerPick === 'vex') {
        inpB = this.cpu.poll();
      } else {
        inpB = this.input.pollP2();
        // human plays Umbra (fighterB); CPU plays Vex (fighterA)
        const cpuInp = this.cpu.poll();
        this._stepFighters(cpuInp, inpB);
        this.input.endFrame();
        return;
      }
    } else {
      inpB = this.input.pollP2();
    }
    this._stepFighters(inpA, inpB);
    this.input.endFrame();
  }

  _stepFighters(inpA, inpB) {
    const a = this.fighterA, b = this.fighterB;
    const worldA = this._worldFor(a, b);
    const worldB = this._worldFor(b, a);
    // v8 balance: alternate which fighter updates first each round
    // (odd rounds A first, even rounds B first). Updating fighterA first
    // every frame gave the left side a systematic edge — its attacks
    // spawned first and could cancel the opponent's attack via hitstun
    // before the opponent's update ran.
    if (this.round % 2 === 1) {
      a.update(inpA, worldA);
      b.update(inpB, worldB);
    } else {
      b.update(inpB, worldB);
      a.update(inpA, worldA);
    }
    // projectiles
    for (const pr of this.projectiles) pr.update();
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      const target = pr.owner === a ? b : a;
      const dx = Math.abs(pr.x - target.x);
      const dy = Math.abs(pr.y - (target.y - 128));
      if (dx < target.width / 2 + pr.size && dy < 140 && target.state !== 'ko') {
        const res = target.takeHit(
          { dmg: pr.dmg, chip: pr.chip, knock: pr.big ? 12 : 6, hitstop: pr.big ? 2 : 0, fromX: pr.owner.x, word: null },
          this._worldFor(target, pr.owner),
        );
        // the shooter's combo and super meter update on every connect
        pr.owner.onLandedHit(res, !!pr.super);
        if (res === 'hit' || res === 'ko') {
          this.fx.spawnSparks(pr.x, pr.y, pr.owner.color, pr.big ? 26 : 14);
          if (pr.super) { this.fx.addShake(6); this.fx.spawnSparks(pr.x, pr.y, '#ffd98a', 10); }
          if (pr.big) { this.fx.addShake(14); this.fx.flash = 0.5; }
          if (this.t - this.lastHitWord > 14) {
            this.fx.spawnWord(pr.x, pr.y - 92, HIT_WORDS[Math.floor(Math.random() * HIT_WORDS.length)], pr.owner.color);
            this.lastHitWord = this.t;
          }
          if (pr.big) this.hitstopT = 2;
        } else if (res === 'blocked') {
          this.fx.spawnWord(pr.x, pr.y - 92, BLOCK_WORDS[0], '#9fd8ff', 46);
        }
        if (res === 'ko') this._onKO(target);
        pr.dead = true;
      }
    }
    this.projectiles = this.projectiles.filter(p => !p.dead);
    // melee hit reactions are handled inside takeHit; watch for KO from melee
    if (a.hp <= 0 && a.state === 'ko' && this.state === 'fight') this._onKO(a);
    if (b.hp <= 0 && b.state === 'ko' && this.state === 'fight') this._onKO(b);
    // body push-apart
    const gap = (b.x - a.x);
    const minGap = a.width / 2 + b.width / 2 + 2;
    if (Math.abs(gap) < minGap && a.state !== 'ko' && b.state !== 'ko') {
      const push = (minGap - Math.abs(gap)) / 2 * Math.sign(gap || 1);
      a.x -= push; b.x += push;
    }
    this.fx.update();
  }

  _stepKO() {
    // The KO fall is driven by the loser's stateT, but fighters are not
    // stepped outside the fight — advance the loser here so the crumple
    // plays out through roundEnd/win, and fire the impact burst once
    // when the body lands. The winner is left alone (its win pose was
    // already frozen at stateT 0 in earlier versions).
    const loser = this.loser;
    if (!loser || loser.state !== 'ko') return;
    loser.update({}, this._worldFor(loser, this.winner));
    if (!loser._koBurst && loser.stateT >= 34) {
      loser._koBurst = true;
      this.fx.spawnPoof(loser.x, FLOOR - 8, '#c9bfa5');
      this.fx.spawnSparks(loser.x, FLOOR - 24, '#e8e4d8', 10);
      this.fx.addShake(6);
    }
  }

  _onKO(loser) {
    if (this.state !== 'fight') return;
    const winner = loser === this.fighterA ? this.fighterB : this.fighterA;
    this.fx.spawnWord(loser.x, loser.y - 260, 'K.O.!', '#ffffff', 92);
    this.fx.addShake(18);
    this.fx.flash = 0.6;
    this.hitstopT = 2; // heaviest moment only — two frames, then flow resumes
    this.endRound(winner, loser, 'ko');
  }

  _worldFor(me, opp) {
    return {
      opponent: opp,
      fx: this.fx,
      audio: this.audio,
      spawnProjectile: (pr) => this.projectiles.push(pr),
    };
  }

  // --- render ---------------------------------------------------------------
  render() {
    const ctx = this.ctx;
    const t = this.t;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    // comic frame border
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    const st = this.state;
    if (st === 'title') {
      R.drawTitle(ctx, this, t, this.sel);
    } else if (st === 'howto') {
      R.drawTitle(ctx, this, t, this.sel);
      R.drawHowTo(ctx, this, t);
    } else if (st === 'pick') {
      R.drawPick(ctx, this, t, this.sel);
    } else if (st === 'contract') {
      R.drawContract(ctx, this.stateT);
    } else if (st === 'cutscene') {
      R.drawCutscenePanel(ctx, this.cutIndex, this.cutT);
    } else if (st === 'shot-cutscene') {
      R.drawCutsceneGrid(ctx, 120);
    } else if (st === 'intro' || st === 'fight' || st === 'roundEnd') {
      this._renderFight(ctx, t);
      if (st === 'intro') {
        R.drawRoundIntro(ctx, this.stateT < 50 ? `ROUND ${this.round}` : 'FIGHT!', this.stateT < 50 ? `FIRST TO ${ROUNDS_TO_WIN} WINS` : '', this.stateT % 50);
      } else if (st === 'roundEnd') {
        R.drawCenterBanner(ctx, this.winner.name + ' TAKES THE ROUND', `ROUND ${this.round - 1} — ${this.winner.wins} : ${this.loser.wins}`, this.winner.color, this.stateT);
      }
    } else if (st === 'win') {
      this._renderFight(ctx, t, true);
      R.drawWinnerBanner(ctx, this.winner, this.stateT);
    } else if (st === 'ending') {
      if (this.winner.id === 'vex') R.drawEndingVex(ctx, t);
      else R.drawEndingUmbra(ctx, t);
    } else if (st === 'rematch') {
      if (this.winner.id === 'vex') R.drawEndingVex(ctx, t);
      else R.drawEndingUmbra(ctx, t);
      R.drawRematch(ctx, this, t, this.sel);
    }
    ctx.restore();
  }

  _renderFight(ctx, t, winMode = false) {
    const violetGlow = this.fighterB.state === 'attack' && this.fighterB.attack && this.fighterB.attack.key !== 'heavy'
      ? 1 : (this.fighterB.state === 'win' ? 0.8 : 0);
    ctx.save();
    if (!winMode) this.fx.applyShake(ctx);
    drawArena(ctx, t, { violetGlow });
    // projectiles behind fighters' front layer
    for (const pr of this.projectiles) R.drawProjectile(ctx, pr, t);
    // fighters, loser behind winner on KO
    const order = this.loser === this.fighterA ? [this.fighterA, this.fighterB] : [this.fighterB, this.fighterA];
    for (const f of order) R.drawFighter(ctx, f, t);
    this.fx.draw(ctx);
    ctx.restore();
    R.drawHUD(ctx, this);
  }

  // --- main loop --------------------------------------------------------------
  frame() {
    this._frameCount = (this._frameCount || 0) + 1;
    if (!this.shot) {
      // slow-mo on the final blow: update every 3rd frame so everything crawls
      if (this.slowmoT > 0) {
        if (this._frameCount % 3 === 0) this.update();
      } else {
        this.update();
      }
    } else if (this.shot === 'fight') {
      // keep the demo scene alive but frozen: refresh effects only
      this.t++;
    }
    this.render();
    requestAnimationFrame(() => this.frame());
  }

  start() {
    requestAnimationFrame(() => this.frame());
  }
}

const game = new Game();
window.__vault = {
  game,
  get state() { return game.state; },
  startFight(mode = '2p', pick = 'vex') { game.startMatch(mode, pick); },
  setShot(shot) {
    const url = new URL(location.href);
    url.searchParams.set('shot', shot);
    location.href = url.toString();
  },
};
game.start();
