// fighter.js — fighter state machine, physics, attacks, projectiles,
// health and blocking. Rendering lives in render.js; AI lives in cpu.js.

import { FLOOR, GRAVITY, WALK_SPEED, MAX_HP } from './config.js';

let PROJ_ID = 0;

export class Projectile {
  constructor(owner, x, y, vx, dmg, chip, size, kind, big) {
    this.id = PROJ_ID++;
    this.owner = owner;       // fighter object that fired it
    this.x = x; this.y = y;
    this.vx = vx;
    this.dmg = dmg; this.chip = chip;
    this.size = size;
    this.kind = kind;         // 'shot' | 'bolt' | 'meteor'
    this.big = !!big;
    this.dead = false;
    this.t = 0;
    this.trail = [];
  }
  update() {
    this.t++;
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 7) this.trail.shift();
    this.x += this.vx;
    if (this.kind === 'meteor') this.y += 0.9; // heavy fireball sags as it flies
    if (this.x < -60 || this.x > 1340 || this.y > 700) this.dead = true;
  }
}

export class Fighter {
  constructor(def, x, facing) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.color = def.color;
    this.x = x;
    this.y = FLOOR - def.hover;
    this.vx = 0; this.vy = 0;
    this.facing = facing;     // 1 = faces right, -1 = faces left
    this.hp = MAX_HP;
    this.state = 'idle';      // idle | walk | jump | block | attack | hit | dodge | ko | win
    this.stateT = 0;          // frames in current state
    this.attack = null;       // { key, move, t, phase, fired, shotsLeft, nextShot }
    this.cooldowns = { special: 0 };
    this.hitstun = 0;
    this.invuln = 0;         // dodge invulnerability frames
    this.onGround = true;
    this.blocking = false;
    this.wins = 0;
    this.walkPhase = 0;
    this.flash = 0;           // white hit flash frames
    this.dodgeDir = 1;
    this.dodgeFrom = 0; this.dodgeTo = 0;
    this.blinkT = 0;          // blink fade
  }

  reset(x, facing) {
    this.x = x; this.y = FLOOR - this.def.hover;
    this.vx = 0; this.vy = 0;
    this.facing = facing;
    this.hp = MAX_HP;
    this.state = 'idle'; this.stateT = 0;
    this.attack = null;
    this.cooldowns = { special: 0 };
    this.hitstun = 0; this.invuln = 0;
    this.onGround = true; this.blocking = false;
    this.flash = 0; this.blinkT = 0;
  }

  get busy() {
    return this.state === 'attack' || this.state === 'hit' ||
           this.state === 'dodge' || this.state === 'ko' || this.state === 'win';
  }

  get width() { return this.def.width; }
  get height() { return this.def.height; }

  // --- attack lifecycle -------------------------------------------------
  startAttack(key) {
    const move = this.def.moves[key];
    if (!move) return false;
    if (key === 'special' && this.cooldowns.special > 0) return false;
    if (this.state === 'attack' || this.state === 'hit' || this.state === 'dodge' || this.state === 'ko') return false;
    this.attack = {
      key, move,
      t: move.startup + move.active + move.recovery,
      total: move.startup + move.active + move.recovery,
      phase: 'startup',
      fired: false,
      shotsLeft: move.shots || 0,
      nextShot: 0,
    };
    this.state = 'attack';
    this.stateT = 0;
    this.vx = 0;
    if (key === 'special') this.cooldowns.special = move.cooldown;
    return true;
  }

  // Where a projectile leaves the fighter's hand / gun.
  muzzle() {
    const reach = this.attack && this.attack.key === 'heavy' ? 30 : 52;
    const h = this.def.id === 'vex' ? -132 : -128;
    return { x: this.x + this.facing * reach, y: this.y + h };
  }

  // --- per-frame update --------------------------------------------------
  // inp: {left,right,up,block,light,heavy,special,dodge,dodgeDir}
  // world: { fx, audio, spawnProjectile, opponent }
  update(inp, world) {
    this.stateT++;
    if (this.flash > 0) this.flash--;
    if (this.invuln > 0) this.invuln--;
    if (this.cooldowns.special > 0) this.cooldowns.special--;
    if (this.blinkT > 0) this.blinkT--;

    if (this.state === 'ko' || this.state === 'win') {
      this._physics();
      return;
    }

    if (this.state === 'hit') {
      this.hitstun--;
      this._physics();
      if (this.hitstun <= 0) { this.state = 'idle'; this.stateT = 0; }
      return;
    }

    if (this.state === 'dodge') {
      const d = this.def.dodge;
      const p = Math.min(1, this.stateT / d.time);
      if (d.kind === 'roll') {
        this.x = this.dodgeFrom + (this.dodgeTo - this.dodgeFrom) * p;
      }
      this._physics();
      if (this.stateT >= d.time) { this.state = 'idle'; this.stateT = 0; }
      return;
    }

    if (this.state === 'attack') {
      this._updateAttack(world);
      this._physics();
      return;
    }

    // --- grounded, free to act ---
    this.blocking = !!inp.block && this.onGround;
    if (this.blocking) {
      this.state = 'block';
      this.vx = 0;
    } else {
      let move = 0;
      if (inp.left) move -= 1;
      if (inp.right) move += 1;
      // never walk through the opponent
      const opp = world.opponent;
      if (opp && move !== 0) {
        const gap = (opp.x - this.x) * move;
        if (gap > 0 && Math.abs(opp.x - this.x) < this.width / 2 + opp.width / 2 + 4) move = 0;
      }
      if (this.onGround) {
        this.vx = move * this.def.walkSpeed;
        this.state = move !== 0 ? 'walk' : 'idle';
        if (move !== 0) this.walkPhase += 0.35;
      } else {
        // air control, weaker than ground movement
        this.vx = move * this.def.walkSpeed * 0.7;
      }
      if (inp.up && this.onGround) {
        this.vy = this.def.jumpVel;
        this.onGround = false;
        this.state = 'jump';
        world.audio.jump();
      }
    }

    // face the opponent while free
    if (world.opponent && this.onGround) {
      this.facing = world.opponent.x >= this.x ? 1 : -1;
    }

    // attacks
    if (inp.light) this.startAttack('light');
    else if (inp.heavy) this.startAttack('heavy');
    else if (inp.special) this.startAttack('special');

    // dodge
    if (inp.dodge && this.onGround) this._startDodge(inp.dodgeDir || this.facing, world);

    this._physics();
  }

  _startDodge(dir, world) {
    const d = this.def.dodge;
    this.dodgeDir = dir;
    this.dodgeFrom = this.x;
    this.dodgeTo = Math.max(60, Math.min(1220, this.x + dir * d.dist));
    if (d.kind === 'blink') {
      // Umbra vanishes and reappears: fade out, teleport at midpoint
      this.blinkT = d.time;
      this.x = this.dodgeTo;
      world.fx.spawnPoof(this.dodgeFrom, this.y - 90, this.color);
      world.fx.spawnPoof(this.x, this.y - 90, this.color);
    }
    this.state = 'dodge';
    this.stateT = 0;
    this.invuln = d.invuln;
    this.blocking = false;
    world.audio.dodge();
  }

  _updateAttack(world) {
    const a = this.attack;
    a.t--;
    const elapsed = a.total - a.t;
    const phaseEnd = a.move.startup + a.move.active;
    a.phase = elapsed < a.move.startup ? 'startup'
      : elapsed < phaseEnd ? 'active' : 'recovery';

    if (a.phase === 'active' && !a.fired) {
      a.fired = true;
      this._fire(world, a);
    }
    // burst special: extra shots during the active window
    if (a.key === 'special' && a.move.kind === 'burst' && a.shotsLeft > 0) {
      a.nextShot--;
      if (a.nextShot <= 0 && a.phase === 'active') {
        a.nextShot = a.move.shotEvery;
        a.shotsLeft--;
        this._fireProjectile(world, a.move, a);
      }
    }
    if (a.t <= 0) {
      this.attack = null;
      this.state = 'idle';
      this.stateT = 0;
    }
  }

  _fire(world, a) {
    const m = a.move;
    if (m.kind === 'melee') {
      // one clean swing: check reach once
      const opp = world.opponent;
      if (!opp || opp.state === 'ko') return;
      const reach = m.range + this.width / 2 + opp.width / 2;
      const dx = Math.abs(opp.x - this.x);
      const inFront = (opp.x - this.x) * this.facing > -10;
      if (dx < reach && inFront && Math.abs(opp.y - this.y) < 150) {
        opp.takeHit({ dmg: m.dmg, chip: m.chip, knock: m.knock, hitstop: m.hitstop, fromX: this.x, word: null }, world);
        world.fx.spawnSparks(opp.x - this.facing * 20, opp.y - 110, this.color, 16);
        world.audio.hit(true);
      } else {
        world.fx.spawnSwoosh(this.x + this.facing * 60, this.y - 110, this.facing);
      }
    } else if (m.kind === 'projectile' || m.kind === 'burst') {
      this._fireProjectile(world, m, a);
    }
  }

  _fireProjectile(world, m, a) {
    const mz = this.muzzle();
    const kind = this.def.id === 'vex' ? 'shot' : (m.big ? 'meteor' : 'bolt');
    world.spawnProjectile(new Projectile(
      this, mz.x, mz.y, this.facing * m.projSpeed, m.dmg, m.chip, m.projSize, kind, m.big,
    ));
    if (kind === 'shot') {
      world.audio.shot();
      world.fx.spawnMuzzle(mz.x, mz.y, this.facing);
    } else if (kind === 'meteor') {
      world.audio.meteor();
      world.fx.spawnSparks(mz.x, mz.y, this.color, 20);
    } else {
      world.audio.bolt();
    }
  }

  // --- taking a hit -------------------------------------------------------
  takeHit(atk, world) {
    if (this.state === 'ko' || this.invuln > 0) return 'miss';
    const fromLeft = atk.fromX < this.x;
    const facingAttacker = (fromLeft && this.facing === -1) || (!fromLeft && this.facing === 1);
    if (this.blocking && facingAttacker && this.onGround) {
      this.hp = Math.max(1, this.hp - atk.chip);
      this.vx = (fromLeft ? 1 : -1) * 2.5;
      world.fx.spawnBlockSpark(this.x + (fromLeft ? -28 : 28), this.y - 110, this.color);
      world.audio.block();
      return 'blocked';
    }
    this.hp = Math.max(0, this.hp - atk.dmg);
    this.flash = 5;
    this.blocking = false;
    this.attack = null;
    this.vx = (fromLeft ? 1 : -1) * (atk.knock || 5);
    if (this.hp <= 0) {
      this.state = 'ko';
      this.stateT = 0;
      this.vy = -7;
      this.onGround = false;
      world.audio.ko();
      return 'ko';
    }
    this.state = 'hit';
    this.stateT = 0;
    this.hitstun = atk.dmg >= 12 ? 16 : 10;
    world.audio.hit(atk.dmg >= 12);
    return 'hit';
  }

  _physics() {
    // gravity
    if (!this.onGround) {
      this.vy += GRAVITY;
      this.y += this.vy;
      const groundY = FLOOR - this.def.hover;
      if (this.y >= groundY) {
        this.y = groundY;
        this.vy = 0;
        this.onGround = true;
        if (this.state === 'jump') { this.state = 'idle'; this.stateT = 0; }
      }
    }
    this.x += this.vx;
    // friction on the ground
    if (this.onGround && this.state !== 'walk' && this.state !== 'dodge') {
      this.vx *= 0.82;
      if (Math.abs(this.vx) < 0.2) this.vx = 0;
    }
    // arena bounds
    this.x = Math.max(50, Math.min(1230, this.x));
  }
}
