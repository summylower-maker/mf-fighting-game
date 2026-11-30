// fighter.js — fighter state machine, physics, attacks, projectiles,
// health and blocking. Rendering lives in render.js; AI lives in cpu.js.

import { FLOOR, GRAVITY, WALK_SPEED, MAX_HP, SUPER_MAX, COMBO_WINDOW } from './config.js';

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
    this.cooldowns = { special: 0, light: 0 };
    this.counterT = 0;        // frames left of the post-dodge counter window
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
    this.meter = 0;           // super meter 0..SUPER_MAX
    this.combo = 0;           // consecutive hits landed (as the attacker)
    this.comboT = 0;          // frames since the last combo hit landed
    this._koBurst = false;    // impact burst fired for this KO
  }

  reset(x, facing) {
    this.x = x; this.y = FLOOR - this.def.hover;
    this.vx = 0; this.vy = 0;
    this.facing = facing;
    this.hp = MAX_HP;
    this.state = 'idle'; this.stateT = 0;
    this.attack = null;
    this.cooldowns = { special: 0, light: 0 };
    this.counterT = 0;
    this.hitstun = 0; this.invuln = 0;
    this.onGround = true; this.blocking = false;
    this.flash = 0; this.blinkT = 0;
    this.meter = 0; this.combo = 0; this.comboT = 0;
    this._koBurst = false;
  }

  get busy() {
    return this.state === 'attack' || this.state === 'hit' ||
           this.state === 'dodge' || this.state === 'ko' || this.state === 'win';
  }

  get superReady() { return this.meter >= SUPER_MAX; }

  addMeter(n) {
    this.meter = Math.max(0, Math.min(SUPER_MAX, this.meter + n));
  }

  // Called by the attacker when one of its hits connects.
  // res: 'hit' | 'ko' | 'blocked' | 'miss' (from takeHit).
  // isSuper: the hit came from a super — it builds the combo but does
  // not refill the meter, or one super would pay for the next.
  onLandedHit(res, isSuper = false) {
    if (res === 'hit' || res === 'ko') {
      // consecutive hits inside the window extend the combo; combo hits
      // build the super meter faster than single hits
      this.combo = this.comboT <= COMBO_WINDOW ? this.combo + 1 : 1;
      this.comboT = 0;
      if (!isSuper) this.addMeter(9 + Math.min(this.combo, 6));
    } else if (res === 'blocked') {
      this.addMeter(isSuper ? 1 : 3);
    }
  }

  get width() { return this.def.width; }
  get height() { return this.def.height; }

  // --- attack lifecycle -------------------------------------------------
  startAttack(key) {
    // Super: pressing the special key while the meter is full unleashes
    // the super instead of the normal special. One scheme, both fighters.
    if (key === 'special' && this.meter >= SUPER_MAX && this.def.moves.super) {
      key = 'super';
      this.meter = 0;
    }
    const move = this.def.moves[key];
    if (!move) return false;
    // v8: any move with a cooldown (light projectile, special) is gated by
    // its own cooldown timer, so lights can't be spammed frame after frame.
    if (move.cooldown > 0 && (this.cooldowns[key] || 0) > 0) return false;
    if (this.state === 'attack' || this.state === 'hit' || this.state === 'dodge' || this.state === 'ko') return false;
    this.attack = {
      key, move,
      t: move.startup + move.active + move.recovery,
      total: move.startup + move.active + move.recovery,
      phase: 'startup',
      fired: false,
      shotsLeft: move.shots || 0,
      nextShot: 0,
      introDone: false,
    };
    this.state = 'attack';
    this.stateT = 0;
    this.vx = 0;
    if (move.cooldown > 0) this.cooldowns[key] = move.cooldown;
    return true;
  }

  // Where a projectile leaves the fighter's hand / gun.
  muzzle() {
    const reach = this.attack && this.attack.key === 'heavy' ? 38 : 66;
    const h = this.def.id === 'vex' ? -168 : -164;
    return { x: this.x + this.facing * reach, y: this.y + h };
  }

  // --- per-frame update --------------------------------------------------
  // inp: {left,right,up,block,light,heavy,special,dodge,dodgeDir}
  // world: { fx, audio, spawnProjectile, opponent }
  update(inp, world) {
    this.stateT++;
    if (this.flash > 0) this.flash--;
    if (this.invuln > 0) this.invuln--;
    for (const k of Object.keys(this.cooldowns)) {
      if (this.cooldowns[k] > 0) this.cooldowns[k]--;
    }
    if (this.counterT > 0) this.counterT--;
    if (this.blinkT > 0) this.blinkT--;
    // combo window: if no hit lands for a while, the combo lapses
    if (this.combo > 0) {
      this.comboT++;
      if (this.comboT > COMBO_WINDOW) { this.combo = 0; this.comboT = 0; }
    }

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

    // super intro: one big announcement the moment the super starts —
    // the name, a flash and a shake, so both players see it coming.
    // v8: a second, centre-screen banner too — the telegraph must be
    // unmissable before the super fires.
    if (a.key === 'super' && !a.introDone) {
      a.introDone = true;
      world.fx.spawnWord(this.x, this.y - 300, a.move.name + '!', this.color, 58);
      world.fx.spawnWord(640, 190, a.move.name + '!', '#ffffff', 64);
      world.fx.spawnSuperBurst(this.x + this.facing * 40, this.y - 140, this.color);
      world.fx.flash = 0.7;
      world.fx.addShake(16);
      world.audio.super();
    }

    if (a.phase === 'active' && !a.fired) {
      a.fired = true;
      this._fire(world, a);
    }
    // burst moves: extra shots during the active window (special and super)
    if (a.move.kind === 'burst' && a.shotsLeft > 0) {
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

  // Damage for this attack, with the post-dodge counter bonus applied.
  // Consumes the counter window on the first attack thrown inside it.
  _counterDmg(base) {
    if (this.counterT > 0) {
      this.counterT = 0;
      return Math.round(base * 1.5);
    }
    return base;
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
        const res = opp.takeHit({ dmg: this._counterDmg(m.dmg), chip: m.chip, knock: m.knock, hitstop: m.hitstop, fromX: this.x, word: null }, world);
        this.onLandedHit(res);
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
    const kind = m.projKind || (this.def.id === 'vex' ? 'shot' : (m.big ? 'meteor' : 'bolt'));
    const pr = new Projectile(
      this, mz.x, mz.y, this.facing * m.projSpeed, this._counterDmg(m.dmg), m.chip, m.projSize, kind, m.big,
    );
    if (a && a.key === 'super') pr.super = true;
    world.spawnProjectile(pr);
    if (kind === 'shot') {
      world.audio.shot();
      world.fx.spawnMuzzle(mz.x, mz.y, this.facing);
    } else if (kind === 'meteor') {
      world.audio.meteor();
      world.fx.spawnSparks(mz.x, mz.y, this.color, 20);
    } else if (kind === 'void') {
      world.audio.meteor();
      world.fx.spawnSparks(mz.x, mz.y, this.color, 26);
      world.fx.addShake(6);
    } else {
      world.audio.bolt();
    }
  }

  // --- taking a hit -------------------------------------------------------
  takeHit(atk, world) {
    if (this.state === 'ko' || this.invuln > 0) {
      // v8: a hit dodged clean through invulnerability opens a brief
      // counter window — the next attack thrown within ~60 frames hits
      // 50% harder. Dodging should pay, not just avoid damage.
      if (this.invuln > 0 && this.state !== 'ko') {
        this.counterT = 60;
        world.fx.spawnWord(this.x, this.y - 260, 'COUNTER!', this.color, 44);
      }
      return 'miss';
    }
    const fromLeft = atk.fromX < this.x;
    const facingAttacker = (fromLeft && this.facing === -1) || (!fromLeft && this.facing === 1);
    if (this.blocking && facingAttacker && this.onGround) {
      this.hp = Math.max(1, this.hp - atk.chip);
      this.vx = (fromLeft ? 1 : -1) * 2.5;
      // blocking builds a little meter — and the attacker's combo is untouched
      this.addMeter(3);
      world.fx.spawnBlockSpark(this.x + (fromLeft ? -28 : 28), this.y - 110, this.color);
      world.audio.block();
      return 'blocked';
    }
    this.hp = Math.max(0, this.hp - atk.dmg);
    this.flash = 5;
    this.blocking = false;
    this.attack = null;
    // getting hit breaks your own combo and builds a little meter back
    this.combo = 0; this.comboT = 0;
    this.addMeter(4);
    this.vx = (fromLeft ? 1 : -1) * (atk.knock || 5);
    if (this.hp <= 0) {
      this.state = 'ko';
      this.stateT = 0;
      // stay grounded — the crumple plays in place over ~36 frames
      // instead of launching the body into the air
      this.vy = 0;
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
