// config.js — tuning constants, fighter definitions, move data.
// Everything gameplay-related lives here so balance can be tuned in one place.

export const W = 1280;
export const H = 720;
export const FLOOR = 616;          // y of the pit floor (fighters' feet)
export const GRAVITY = 1.15;
export const WALK_SPEED = 4.4;
export const JUMP_VEL = -17.5;
export const ROUND_TIME = 60;      // seconds per round
export const MAX_HP = 100;
export const ROUNDS_TO_WIN = 2;    // best of 3
export const SUPER_MAX = 100;      // super meter fills 0..100
export const COMBO_WINDOW = 90;    // frames a combo stays alive between hits

export const COLORS = {
  ink: '#141414',
  paper: '#f2efe6',
  grey: '#8d8d8d',
  darkGrey: '#3a3a3a',
  midGrey: '#5c5c5c',
  red: '#d21f2b',
  blood: '#a3121c',
  gold: '#e8a91c',
  amber: '#ffb347',
  violet: '#8b3dff',
  violetDark: '#5a1fb0',
  violetGlow: '#b78cff',
  green: '#39c24a',
  greenDark: '#1e7a2e',
};

// Move timing is in 60fps frames. Hitstop is deliberately tiny (0-2 frames)
// — impact comes from sparks, shake, flash and sound, not freezes.
export const FIGHTERS = {
  vex: {
    id: 'vex',
    name: 'VEX',
    title: 'DUAL PISTOLS',
    color: COLORS.red,
    accent: COLORS.red,
    walkSpeed: 4.7,
    jumpVel: -17.5,
    width: 54,
    height: 188,
    hover: 0,               // feet on the ground
    moves: {
      light: {
        name: 'DOUBLE-TAP SHOT', kind: 'projectile', dmg: 6,
        startup: 6, active: 3, recovery: 13, cooldown: 30,
        projSpeed: 17, projSize: 7, chip: 2, range: 560, hitstop: 0,
      },
      heavy: {
        name: 'PISTOL WHIP', kind: 'melee', dmg: 16,
        startup: 9, active: 5, recovery: 15, cooldown: 0,
        range: 95, knock: 8, chip: 3, hitstop: 1,
      },
      special: {
        name: 'FAN THE HAMMER', kind: 'burst', dmg: 5,
        startup: 12, active: 30, recovery: 24, cooldown: 540,
        shots: 4, shotEvery: 8, projSpeed: 19, projSize: 7, chip: 1,
        range: 560, hitstop: 1,
      },
      // Super: press the special key (H) while the meter is full.
      // A rapid revolver barrage — shots are spaced out (v8) with a longer
      // startup so the barrage is dodgeable between shots.
      super: {
        name: 'DEADEYE BARRAGE', kind: 'burst', dmg: 5,
        startup: 24, active: 36, recovery: 30, cooldown: 0,
        shots: 8, shotEvery: 6, projSpeed: 22, projSize: 8, chip: 3,
        range: 700, hitstop: 1, projKind: 'shot',
      },
    },
    dodge: { kind: 'roll', dist: 165, time: 20, invuln: 16 },
  },
  umbra: {
    id: 'umbra',
    name: 'UMBRA',
    title: 'ARCANE BOLTS',
    color: COLORS.violet,
    accent: COLORS.violet,
    walkSpeed: 4.1,
    jumpVel: -16.5,
    width: 56,
    height: 192,
    hover: 14,              // feet hover slightly off the ground
    moves: {
      light: {
        name: 'ARCANE BOLT', kind: 'projectile', dmg: 7,
        startup: 10, active: 3, recovery: 16, cooldown: 38,
        projSpeed: 13, projSize: 11, chip: 2, range: 700, hitstop: 0,
      },
      heavy: {
        name: 'MAGIC CLAW', kind: 'melee', dmg: 17,
        startup: 11, active: 5, recovery: 16, cooldown: 0,
        range: 100, knock: 9, chip: 3, hitstop: 1,
      },
      special: {
        name: 'METEOR FIREBALL', kind: 'projectile', dmg: 22,
        startup: 16, active: 3, recovery: 30, cooldown: 480,
        projSpeed: 10, projSize: 26, chip: 5, range: 900, hitstop: 2,
        big: true,
      },
      // Super: press the special key (;) while the meter is full.
      // One huge violet rune orb — v8: much faster, bigger hitbox and
      // harder-hitting, so it lands about as often as Vex's barrage.
      super: {
        name: 'VOID CATACLYSM', kind: 'projectile', dmg: 44,
        startup: 20, active: 3, recovery: 34, cooldown: 0,
        projSpeed: 14, projSize: 40, chip: 6, range: 900, hitstop: 2,
        big: true, projKind: 'void',
      },
    },
    dodge: { kind: 'blink', dist: 185, time: 14, invuln: 14 },
  },
};

export const HIT_WORDS = ['HIT!', 'POW!', 'BANG!', 'WHAM!', 'CRACK!'];
export const BLOCK_WORDS = ['BLOCK!', 'CLANG!'];
