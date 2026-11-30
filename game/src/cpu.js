// cpu.js — CPU opponent AI for 1P mode.
// Competent but beatable: it reads distance, attacks at the right ranges,
// blocks sometimes, dodges occasionally, and uses its special when ready.
// Decisions are re-rolled on a short "thinking" timer so it reads like
// an opponent, not a script.

export class CPU {
  constructor(me, opp, difficulty = 1) {
    this.me = me;
    this.opp = opp;
    this.difficulty = difficulty; // 1 = normal
    this.thinkT = 0;              // frames until the next decision
    this.plan = 'approach';       // approach | retreat | attack | block | idle | jumpIn
    this.planT = 0;
    this.holdBlock = 0;
  }

  reset() {
    this.thinkT = 0;
    this.plan = 'approach';
    this.planT = 0;
    this.holdBlock = 0;
  }

  _rand() { return Math.random(); }

  // Returns an input object shaped like Input.pollP1()/pollP2().
  poll() {
    const me = this.me;
    const opp = this.opp;
    const out = {
      left: false, right: false, up: false, block: false,
      light: false, heavy: false, special: false, dodge: 0, dodgeDir: 0,
    };
    if (me.state === 'ko' || me.state === 'win' || me.state === 'hit') return out;

    this.thinkT--;
    this.planT--;
    const dist = Math.abs(opp.x - me.x);
    const dirTo = opp.x > me.x ? 1 : -1;   // direction toward opponent
    const dirAway = -dirTo;

    // --- rethink ---
    if (this.thinkT <= 0) {
      this.thinkT = 12 + Math.floor(this._rand() * 14); // 12-26 frames
      const r = this._rand();
      const oppAttacking = opp.state === 'attack';
      const oppClose = dist < 260;

      // react to an incoming attack: block or dodge
      // an incoming SUPER gets extra respect — block or dodge it more often
      const oppSuper = opp.state === 'attack' && opp.attack && opp.attack.key === 'super' && opp.attack.phase === 'startup';
      if (oppSuper && oppClose) {
        if (r < 0.5) { this.plan = 'block'; this.planT = 18 + Math.floor(this._rand() * 12); }
        else if (r < 0.72) { this.plan = 'dodge'; this.planT = 4; }
        else this.plan = 'retreat';
      } else if (oppAttacking && oppClose) {
        if (r < 0.34) { this.plan = 'block'; this.planT = 14 + Math.floor(this._rand() * 14); }
        else if (r < 0.48) { this.plan = 'dodge'; this.planT = 4; }
        else this.plan = 'retreat';
      } else if (dist > 430) {
        this.plan = r < 0.72 ? 'approach' : 'projectile';
      } else if (dist > 150) {
        if (r < 0.42) this.plan = 'approach';
        else if (r < 0.66) this.plan = 'projectile';
        else if (r < 0.8) this.plan = 'retreat';
        else this.plan = 'jumpIn';
      } else {
        // close range: mix light and heavy, sometimes back off
        if (r < 0.5) this.plan = 'attack';
        else if (r < 0.66) this.plan = 'retreat';
        else if (r < 0.8) this.plan = 'block';
        else this.plan = 'attack';
      }
      // special when ready and the moment is right
      if (me.cooldowns.special <= 0 && dist > 120 && dist < 620 && this._rand() < 0.3) {
        this.plan = 'special';
      }
      // super when the meter is full: worth using, but sparingly and only
      // in range — the meter takes a whole exchange to fill, so no spam
      if (me.meter >= 100 && dist > 100 && dist < 640 && this._rand() < 0.5) {
        this.plan = 'special';
      }
    }

    // --- execute the plan ---
    switch (this.plan) {
      case 'approach':
        if (dirTo > 0) out.right = true; else out.left = true;
        break;
      case 'retreat':
        if (dirAway > 0) out.right = true; else out.left = true;
        break;
      case 'jumpIn':
        if (dirTo > 0) out.right = true; else out.left = true;
        if (me.onGround && this._rand() < 0.3) out.up = true;
        break;
      case 'block':
        out.block = true;
        break;
      case 'projectile':
        // walk into a good lane, then fire
        if (dist > 480) { if (dirTo > 0) out.right = true; else out.left = true; }
        else if (this._rand() < 0.5) out.light = true;
        break;
      case 'attack': {
        const r = this._rand();
        if (dist < 110) out[r < 0.62 ? 'light' : 'heavy'] = true;
        else if (dist < 260) out.light = true;
        else { if (dirTo > 0) out.right = true; else out.left = true; }
        break;
      }
      case 'special':
        out.special = true;
        this.plan = 'approach';
        break;
      case 'dodge':
        out.dodge = dirAway;
        out.dodgeDir = dirAway;
        this.plan = 'retreat';
        break;
      default:
        break;
    }

    // small chance to hop over a low projectile / close distance
    if (me.onGround && this._rand() < 0.006) out.up = true;
    return out;
  }
}
