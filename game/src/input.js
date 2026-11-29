// input.js — keyboard state, P1/P2 mappings, double-tap dodge detection.
// Edge-triggered attacks: a press is consumed once per frame.

const PREVENT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
]);

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();   // edge presses, cleared each frame
    this.lastTap = {};          // code -> timestamp (double-tap dodge)
    this.p1Dodge = 0;           // -1 / 0 / 1, consumed by poll
    this.p2Dodge = 0;
    this._onKeyDown = (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
      const now = performance.now();
      if (e.code === 'KeyA' || e.code === 'KeyD') {
        if (now - (this.lastTap[e.code] || 0) < 300) this.p1Dodge = e.code === 'KeyA' ? -1 : 1;
        this.lastTap[e.code] = now;
      }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        if (now - (this.lastTap[e.code] || 0) < 300) this.p2Dodge = e.code === 'ArrowLeft' ? -1 : 1;
        this.lastTap[e.code] = now;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.p1Dodge = this.down.has('KeyA') ? -1 : 1;
      if (e.code === 'Slash') this.p2Dodge = this.down.has('ArrowLeft') ? -1 : 1;
    };
    this._onKeyUp = (e) => { this.down.delete(e.code); };
    this._onBlur = () => { this.down.clear(); this.pressed.clear(); };
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  wasPressed(code) { return this.pressed.has(code); }
  isDown(code) { return this.down.has(code); }

  // Poll P1 (Vex): A/D move, W jump, S block, F light, G heavy, H special.
  pollP1() {
    const out = {
      left: this.isDown('KeyA'),
      right: this.isDown('KeyD'),
      up: this.wasPressed('KeyW'),
      block: this.isDown('KeyS'),
      light: this.wasPressed('KeyF'),
      heavy: this.wasPressed('KeyG'),
      special: this.wasPressed('KeyH'),
      dodge: this.p1Dodge,
      dodgeDir: this.p1Dodge,
    };
    this.p1Dodge = 0;
    return out;
  }

  // Poll P2 (Umbra): arrows move/jump/block, K light, L heavy, ; special.
  pollP2() {
    const out = {
      left: this.isDown('ArrowLeft'),
      right: this.isDown('ArrowRight'),
      up: this.wasPressed('ArrowUp'),
      block: this.isDown('ArrowDown'),
      light: this.wasPressed('KeyK'),
      heavy: this.wasPressed('KeyL'),
      special: this.wasPressed('Semicolon'),
      dodge: this.p2Dodge,
      dodgeDir: this.p2Dodge,
    };
    this.p2Dodge = 0;
    return out;
  }

  // Any key / click to advance cutscenes, banners, endings.
  anyPressed() { return this.pressed.size > 0; }

  endFrame() { this.pressed.clear(); }
}
