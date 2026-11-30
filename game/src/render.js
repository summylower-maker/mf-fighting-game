// render.js — all drawing: fighters, HUD, portraits, comic panels,
// cutscenes, endings, banners. Game logic lives elsewhere.

import { W, H, FLOOR, COLORS, MAX_HP, ROUND_TIME, SUPER_MAX } from './config.js';
import { halftone } from './arena.js';

const INK = '#141414';

// Umbra ending art — ann's reference image, pasted directly. Preloaded at
// module load so the ending never shows a blank frame (the ending is minutes
// into play). In the standalone single-file build the build script swaps
// this path for an embedded base64 data URL.
const UMBRA_ENDING_IMG = new Image();
UMBRA_ENDING_IMG.src = './assets/umbra-ending.jpg';
// Text box geometry measured from the reference image (1000x539 source px):
// black box x 138..851, y 18..141; 5 text-line centres y 34.5/55/76/97/118.5.
const UMBRA_ENDING_LINES = [
  'Behind the great green cauldron, Umbra laughs.',
  'He throws the ingredients in, one by one.',
  'Green bubbles rise. Something stirs inside.',
  'He does not care who the potion could save.',
  'He only wants to know whether it works.',
];
const UMBRA_ENDING_BOX = { x0: 138, x1: 851, y0: 18, y1: 141, lineY: [34.5, 55, 76, 97, 118.5] };

// Vex ending art — ann's reference image, pasted directly. Same treatment
// as the Umbra ending. Image is 1000x535; text box measured from it:
// black box x 138..851, y 21..144; 5 text-line centres y 38/59/80/100.5/123.
// Title background — ann's three-panel comic triptych (Umbra + cauldron,
// the Vault arena with the treasure chest, Vex under the full moon).
// Image is 1000x533; drawn cover (scale 720/533, ~35px cropped per side)
// so it fills the 1280x720 canvas with no distortion and no bars.
const TITLE_BG_IMG = new Image();
TITLE_BG_IMG.src = './assets/title-background.jpg';

const VEX_ENDING_IMG = new Image();
VEX_ENDING_IMG.src = './assets/vex-ending.jpg';
const VEX_ENDING_LINES = [
  'Vex picks up the suitcase and walks out of The Vault,',
  'through the parting crowd, into the cold night.',
  'He opens it. Gold light falls on his face.',
  'The debt is paid. He is free —',
  'but this freedom was bought with someone else’s blood.',
];
const VEX_ENDING_BOX = { x0: 138, x1: 851, y0: 21, y1: 144, lineY: [38, 59, 80, 100.5, 123] };

// Intro cutscene panels — ann's three comic panels, pasted directly.
// All three are 16:9, same as the 1280x720 canvas, so they draw cover-fit
// with no cropping. The captions are baked into the images; no caption
// text is drawn over them. Literal paths, so the single-file build can
// swap each for an embedded data URL.
const INTRO_PANEL_1 = new Image();
INTRO_PANEL_1.src = './assets/intro-panel-1.jpg';
const INTRO_PANEL_2 = new Image();
INTRO_PANEL_2.src = './assets/intro-panel-2.jpg';
const INTRO_PANEL_3 = new Image();
INTRO_PANEL_3.src = './assets/intro-panel-3.jpg';
const INTRO_PANEL_IMGS = [INTRO_PANEL_1, INTRO_PANEL_2, INTRO_PANEL_3];

// Boss/contract scene — ann's one-page comic (the backroom, the boss
// sliding the paper: "Sign. Or walk.", the contract, "Good luck.",
// "SLAM! FIGHT!"). Shown after character select, before the intro
// panels. 16:9, drawn cover-fit; all text is baked into the image.
const CONTRACT_IMG = new Image();
CONTRACT_IMG.src = './assets/contract-scene.jpg';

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
function poseOf(f, t) {
  // Returns pose params derived from fighter state.
  // t is the global frame counter (continuous), f.stateT resets per state.
  const p = { lean: 0, armExt: 0, armUp: 0, crouch: 0, bob: 0, roll: 0, fade: 1, breath: 0, sway: 0, swing: 0, superGlow: 0 };
  const st = f.stateT;
  if (f.state === 'idle') {
    // breathing: chest rises and falls, a slow sway — alive even standing still
    p.breath = Math.sin(t * 0.055);
    p.bob = p.breath * 2;
    p.sway = Math.sin(t * 0.033) * 0.012;
    p.lean = p.sway;
  }
  if (f.state === 'walk') {
    // a proper walk cycle: two-beat bob, forward lean, arms counter-swing
    p.bob = Math.sin(f.walkPhase * 2) * 2;
    p.lean = 0.05;
    p.swing = Math.sin(f.walkPhase);
  }
  if (f.state === 'block') { p.crouch = 8; p.armExt = 0.4; }
  if (f.state === 'hit') {
    // flinch: a hard lean back that eases as the stun wears off, arms flailing up
    const k = Math.max(0, 1 - st / 10);
    p.lean = -(0.06 + 0.26 * k);
    p.armUp = 0.9 * k + 0.2;
    p.crouch = 4 * k;
  }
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
    if (a.key === 'super') {
      // super telegraph: the fighter glows and leans into the wind-up
      p.armUp = 0.4;
      p.superGlow = a.phase === 'startup' ? 0.6 + 0.4 * Math.sin(t * 0.5) : 0.8;
    }
  }
  if (f.state === 'dodge' && f.def.dodge.kind === 'roll') {
    p.roll = (st / f.def.dodge.time) * Math.PI * 2 * f.dodgeDir;
  }
  if (f.state === 'dodge' && f.def.dodge.kind === 'blink') {
    p.fade = st < 4 ? 1 - st / 4 : (st > f.def.dodge.time - 4 ? (f.def.dodge.time - st) / 4 : 0.25);
  }
  if (f.state === 'win') { p.bob = Math.sin(st * 0.05) * 2; }
  return p;
}

// --- KO fall -----------------------------------------------------------------
// The death animation: a gradual crumple over ~36 frames instead of a snap
// to lying down. Frames 0-8 the fighter staggers back against the blow;
// frames 8-36 the body falls with an accelerating ease and a slight squash;
// after 36 it lies settled on the floor. The fall is driven by stateT,
// which the game advances for the loser through roundEnd/win (see main.js).
const KO_FALL_FRAMES = 36;
const KO_STAGGER_FRAMES = 8;
const KO_LAND_FRAME = 34; // the impact burst fires here
function koFallK(f) {
  if (f.state !== 'ko') return 0;
  return Math.min(1, Math.max(0, (f.stateT - KO_STAGGER_FRAMES) / (KO_FALL_FRAMES - KO_STAGGER_FRAMES)));
}
function koFallAngle(f) {
  if (f.state !== 'ko') return 0;
  const st = f.stateT;
  const k = koFallK(f);
  const ease = k * k; // accelerating fall
  const stagger = st < KO_STAGGER_FRAMES ? -0.10 * (st / KO_STAGGER_FRAMES) : 0;
  const settle = k >= 1 ? -0.02 * Math.sin(Math.min(1, (st - KO_FALL_FRAMES) / 10) * Math.PI) : 0;
  return f.facing * (Math.PI / 2 * 0.94) * ease + f.facing * stagger + settle;
}

// Vex's hat, drawn on its own so it can fly off during the KO: it detaches
// a few frames into the fall, arcs through the air tumbling, and lands on
// the floor just past the fallen body, where it stays.
function drawFlyingHat(ctx, f) {
  const st = f.stateT;
  const hp = Math.min(1, Math.max(0, (st - 4) / 26));
  const sx = f.x + f.facing * 6;
  const sy = f.y - 232;
  const ex = f.x + f.facing * 252;
  const ey = FLOOR - 6;
  const x = sx + (ex - sx) * hp;
  const y = sy + (ey - sy) * hp - Math.sin(hp * Math.PI) * 110;
  // tumble in the air, settle flat (brim tilt 0.3) on the floor
  const rot = 0.3 + (1 - hp) * 2.2 * f.facing * Math.sin(hp * Math.PI * 2);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1.28, 1.28);
  ctx.fillStyle = '#1d1d1d';
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 36, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-13, 0); ctx.quadraticCurveTo(-11, -16, 2, -16);
  ctx.quadraticCurveTo(15, -16, 13, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = COLORS.red;
  ctx.fillRect(-13, -6, 26, 4);
  ctx.fillStyle = '#e8a91c';
  ctx.fillRect(-2, -6, 4, 4);
  ctx.restore();
}

function drawPistol(ctx, x, y, angle, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#1a1a1a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  // barrel with a steel edge highlight
  ctx.beginPath(); ctx.rect(-4, -4, 30, 8); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#5a5a5a';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-2, -2.5); ctx.lineTo(24, -2.5); ctx.stroke();
  // cylinder: gold, per the sheet
  ctx.fillStyle = '#e8a91c';
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(6, 0, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath(); ctx.arc(4, -2, 2, 0, Math.PI * 2); ctx.fill();
  // hammer spur
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(-9, -9); ctx.lineTo(-6, -10); ctx.lineTo(-1, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
  // curved grip: wood, per the sheet, with a gold pin
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath();
  ctx.moveTo(0, 2); ctx.lineTo(8, 2); ctx.lineTo(6, 14); ctx.quadraticCurveTo(2, 16, -2, 13); ctx.lineTo(-4, 4);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(1, 4); ctx.quadraticCurveTo(3, 9, 2, 13); ctx.stroke();
  ctx.fillStyle = '#e8a91c';
  ctx.beginPath(); ctx.arc(2, 8, 1.6, 0, Math.PI * 2); ctx.fill();
  // trigger guard
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(8, 4); ctx.quadraticCurveTo(12, 10, 6, 11); ctx.stroke();
  // front sight (gold bead)
  ctx.fillStyle = '#e8a91c';
  ctx.fillRect(24, -3, 4, 5);
  ctx.restore();
}

function drawVex(ctx, f, t) {
  const p = poseOf(f, t);
  const bob = p.bob;
  const koK = f.state === 'ko' ? koFallK(f) : 0;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(1.28, 1.28);
  if (f.state === 'ko') {
    // crumple down over ~36 frames instead of snapping flat
    ctx.rotate(koFallAngle(f));
    ctx.translate(0, -14 * koK * koK);
    ctx.scale(1, 1 - 0.15 * koK * koK);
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
  // While the KO fall is still in progress the upright body tips over as a
  // whole; once it has landed (fallK >= 0.9) it swaps to the crumpled pose.
  if (f.state !== 'ko' || koK < 0.9) {
    // legs: dark trousers with a crease line — a real walk cycle:
    // each foot lifts as it swings forward, so it reads as walking, not sliding
    const step = f.state === 'walk' ? Math.sin(f.walkPhase) * 12 : 0;
    const liftL = f.state === 'walk' ? Math.max(0, Math.sin(f.walkPhase)) * 6 : 0;
    const liftR = f.state === 'walk' ? Math.max(0, -Math.sin(f.walkPhase)) * 6 : 0;
    limb(ctx, -2, -96, -18 - step, -2 - liftL, 13, flash ? '#ffffff' : '#2e2e2e');
    limb(ctx, 2, -96, 16 + step, -2 - liftR, 13, flash ? '#ffffff' : '#383838');
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -92); ctx.lineTo(-19 - step, -10 - liftL); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -92); ctx.lineTo(17 + step, -10 - liftR); ctx.stroke();
    // boots: pointed toe, heel, sole line
    const boot = (bx, lift) => {
      ctx.fillStyle = flash ? '#ffffff' : '#101010';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx - 10, -10 - lift); ctx.lineTo(bx + 8, -10 - lift); ctx.lineTo(bx + 16, -3 - lift);
      ctx.quadraticCurveTo(bx + 10, 1 - lift, bx - 2, 0 - lift); ctx.lineTo(bx - 12, 0 - lift);
      ctx.quadraticCurveTo(bx - 14, -5 - lift, bx - 10, -10 - lift);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = flash ? '#fff' : '#e8a91c';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(bx - 12, -1 - lift); ctx.lineTo(bx + 12, -1 - lift); ctx.stroke();
    };
    boot(-18 - step, liftL); boot(16 + step, liftR);
    // far-side (rear) arm, drawn BEFORE the coat so the body hides it:
    // only the gloved hand + second revolver peek out behind the back/hip
    // it counter-swings against the lead arm while walking
    const rearSwing = p.swing ? -p.swing * 8 : 0;
    if (f.state !== 'win' && f.state !== 'block' && !(f.attack && (f.attack.key === 'heavy' || f.attack.key === 'special'))) {
      limb(ctx, -4, -146 + bob, -44 + rearSwing, -70 + bob, 9, flash ? '#fff' : '#232323');
      ctx.fillStyle = flash ? '#fff' : '#1a1a1a';
      ctx.beginPath(); ctx.arc(-44 + rearSwing, -70 + bob, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      drawPistol(ctx, -44 + rearSwing, -70 + bob, 1.9, 0.9);
    }
    // long coat — the hem swings with the walk and breathes while idle
    const hemSwing = p.swing ? p.swing * 6 : 0;
    const hemBreath = p.breath ? p.breath * 3 : 0;
    ctx.fillStyle = coat;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-16, -158);
    ctx.quadraticCurveTo(-30 + Math.sin(t * 0.05) * 4, -110, -40 - bob + hemSwing, -44);
    ctx.quadraticCurveTo(-18, -34, -6, -38);
    ctx.lineTo(10, -38);
    ctx.quadraticCurveTo(28, -34, 36 - bob - hemSwing, -48);
    ctx.quadraticCurveTo(24, -110, 16, -156);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // coat shading: darker left side, warm rim light on the right edge
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.moveTo(-16, -158);
    ctx.quadraticCurveTo(-30, -110, -40 - bob + hemSwing, -44);
    ctx.quadraticCurveTo(-28, -38, -14, -40);
    ctx.quadraticCurveTo(-22, -100, -14, -156);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,90,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, -156);
    ctx.quadraticCurveTo(24, -110, 36 - bob - hemSwing, -48);
    ctx.stroke();
    // fold lines running down the coat
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-12, -140); ctx.quadraticCurveTo(-20, -100, -26, -52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, -140); ctx.quadraticCurveTo(20, -100, 26, -54); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -136); ctx.quadraticCurveTo(2, -100, 0, -60); ctx.stroke();
    // coat collar
    ctx.fillStyle = coatDark;
    ctx.beginPath();
    ctx.moveTo(-16, -158); ctx.lineTo(0, -138); ctx.lineTo(16, -158); ctx.lineTo(0, -168);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // buttoned coat front (no shirt showing in side view, per the sheet)
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -150); ctx.quadraticCurveTo(2, -120, 0, -100); ctx.stroke();
    // lapels
    ctx.fillStyle = coatDark;
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-16, -158); ctx.lineTo(-2, -134); ctx.lineTo(-8, -118); ctx.lineTo(-20, -150); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, -158); ctx.lineTo(2, -134); ctx.lineTo(8, -118); ctx.lineTo(20, -150); ctx.closePath(); ctx.fill(); ctx.stroke();
    // coat buttons down the chest, between the lapels
    ctx.fillStyle = flash ? '#fff' : '#e8a91c';
    [-140, -126, -112].forEach(by => { ctx.beginPath(); ctx.arc(0, by, 2.2, 0, Math.PI * 2); ctx.fill(); });
    // belt with buckle + holster on the left hip
    ctx.fillStyle = flash ? '#e8e8e8' : '#101010';
    ctx.fillRect(-24, -102, 48, 7);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(-24, -102, 48, 7);
    ctx.fillStyle = flash ? '#fff' : '#e8a91c';
    ctx.fillRect(-4, -103, 8, 9);
    ctx.strokeStyle = INK; ctx.strokeRect(-4, -103, 8, 9);
    ctx.fillStyle = flash ? '#e8e8e8' : '#1d1d1d';
    ctx.beginPath(); ctx.rect(-28, -100, 11, 16); ctx.fill(); ctx.stroke();
    // red scarf: band + flowing tail
    ctx.fillStyle = flash ? '#ffffff' : COLORS.red;
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-13, -158); ctx.quadraticCurveTo(0, -150, 13, -158);
    ctx.lineTo(10, -146); ctx.quadraticCurveTo(0, -140, -10, -146);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // long scarf tail flowing down the back, per the sheet's side view
    const wave = Math.sin(t * 0.09) * 6;
    ctx.beginPath();
    ctx.moveTo(-8, -152);
    ctx.quadraticCurveTo(-36, -146 + wave, -50 - Math.sin(t * 0.07) * 5, -118 + wave);
    ctx.quadraticCurveTo(-56, -100 + wave, -52, -84 + wave);
    ctx.lineTo(-44, -80 + wave);
    ctx.lineTo(-40, -90 + wave);
    ctx.lineTo(-34, -82 + wave);
    ctx.quadraticCurveTo(-32, -104, -28, -128 + wave);
    ctx.quadraticCurveTo(-26, -140, -12, -142);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // scarf fold line
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-14, -148); ctx.quadraticCurveTo(-34, -138 + wave, -46, -104 + wave); ctx.stroke();
    // head: masked face (balaclava, per the sheet) — only the eyes show
    ctx.fillStyle = flash ? '#ffffff' : '#1a1a1a';
    ctx.beginPath(); ctx.arc(2, -172, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    // hat shadow over the upper face
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(2, -172, 13, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    // eyes visible under the brim
    ctx.fillStyle = flash ? '#141414' : '#e8e4d8';
    ctx.beginPath(); ctx.arc(-2, -170, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7, -170, 1.8, 0, Math.PI * 2); ctx.fill();
    // hat: wide brim (slightly tilted) + flat crown + red band.
    // Not drawn while knocked out — the hat flies off (see drawFlyingHat).
    if (f.state !== 'ko') {
      ctx.fillStyle = flash ? '#e8e8e8' : '#1d1d1d';
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.save();
      ctx.translate(2, -182); ctx.rotate(-0.06);
      ctx.beginPath(); ctx.ellipse(0, 0, 36, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-13, -182); ctx.quadraticCurveTo(-11, -198, 2, -198);
      ctx.quadraticCurveTo(15, -198, 13, -182);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // crown dent + highlight
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-2, -196); ctx.quadraticCurveTo(0, -190, 2, -184); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-9, -193); ctx.quadraticCurveTo(-6, -187, -4, -183); ctx.stroke();
      ctx.fillStyle = COLORS.red;
      ctx.fillRect(-13, -188, 26, 4);
      ctx.fillStyle = flash ? '#fff' : '#e8a91c';
      ctx.fillRect(-2, -188, 4, 4);
    }
  } else {
    // KO: hat off, coat spread
    ctx.fillStyle = coat;
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-20, -30); ctx.quadraticCurveTo(0, -46, 30, -28);
    ctx.lineTo(26, 6); ctx.lineTo(-26, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(38, -14, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath(); ctx.arc(42, -16, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(48, -14, 1.8, 0, Math.PI * 2); ctx.fill();
    // (the hat is not drawn here — it flew off and lies beside him,
    // drawn in screen space by drawFlyingHat)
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
    } else if (f.attack && (f.attack.key === 'special' || f.attack.key === 'super')) {
      // both guns forward, fanning — the super fans wider and faster
      const isSuper = f.attack.key === 'super';
      const fanAmp = isSuper ? 0.16 : 0.08;
      const fanSpd = isSuper ? 1.4 : 0.9;
      const a1 = -0.15 + Math.sin(f.stateT * fanSpd) * fanAmp;
      const a2 = 0.15 - Math.sin(f.stateT * fanSpd) * fanAmp;
      limb(ctx, shX, shY, shX + 56, shY - 14 + a1 * 30, 9, flash ? '#fff' : '#232323');
      limb(ctx, -4, shY, shX + 50, shY + 6 + a2 * 30, 9, flash ? '#fff' : '#232323');
      drawPistol(ctx, shX + 58, shY - 14 + a1 * 30, a1, 1);
      drawPistol(ctx, shX + 52, shY + 6 + a2 * 30, a2, 1);
      if (f.attack.phase === 'active' && f.stateT % 6 < 3) {
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(shX + 92, shY - 14, 12, 0, Math.PI * 2); ctx.fill();
      }
      if (isSuper && f.attack.phase === 'active') {
        // super muzzle flash: bigger, gold, on both guns
        ctx.fillStyle = 'rgba(255,217,138,0.9)';
        ctx.beginPath(); ctx.arc(shX + 92, shY + 6, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(shX + 92, shY + 6, 7, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // idle / walk / light shot: right arm extends with extension,
      // swinging gently against the legs while walking
      const armSwing = p.swing ? p.swing * 7 : 0;
      const hx = shX + 18 + ext * 46 + armSwing;
      const hy = shY + 6 - ext * 18 + (p.swing ? Math.abs(p.swing) * 2 : 0);
      limb(ctx, shX, shY, hx, hy, 9, flash ? '#fff' : '#232323');
      drawPistol(ctx, hx + 4, hy, -0.1 * (1 - ext), 1);
      if (f.attack && f.attack.phase === 'active' && f.attack.key === 'light') {
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(hx + 38, hy - 2, 20, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(hx + 38, hy - 2); ctx.lineTo(hx + 72, hy - 2); ctx.stroke();
      }
      // (rear arm with the second revolver is drawn before the coat,
      //  peeking out behind the back — see the body block above)
    }
  }
  ctx.restore();
  // Vex's hat flies off when he is knocked out and lands beside him.
  if (f.state === 'ko' && f.stateT >= 4) drawFlyingHat(ctx, f);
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

// faceted purple arcane shard (the "ARCANE SHARDS" inset on the sheet)
function drawShard(ctx, x, y, s, rot, fill, edge) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.55, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.55, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke();
  ctx.restore();
}

function drawUmbra(ctx, f, t) {
  const p = poseOf(f, t);
  const hover = Math.sin(t * 0.04) * 5;
  const bob = p.bob;
  const koK = f.state === 'ko' ? koFallK(f) : 0;
  ctx.save();
  ctx.translate(f.x, f.y + hover);
  ctx.scale(1.28, 1.28);
  if (f.state === 'ko') {
    // crumple down over ~36 frames instead of snapping flat
    ctx.rotate(koFallAngle(f));
    ctx.translate(0, -10 * koK * koK);
    ctx.scale(1, 1 - 0.15 * koK * koK);
  } else {
    ctx.scale(f.facing, 1);
    ctx.rotate(p.lean);
  }
  ctx.globalAlpha = p.fade;
  const flash = f.flash > 0;
  const robe = flash ? '#ffffff' : '#2a2140';
  const robeDark = flash ? '#e8e8e8' : '#1a1428';

  // While the KO fall is still in progress the upright robe tips over as a
  // whole; once it has landed (fallK >= 0.9) it swaps to the collapsed pile.
  if (f.state !== 'ko' || koK < 0.9) {
    // far-side (rear) arm, drawn BEFORE the robe so the body hides it:
    // only the pale clawed hand peeks out behind the back
    if (f.state !== 'win' && f.state !== 'block' && !(f.attack && (f.attack.key === 'heavy' || f.attack.key === 'special'))) {
      limb(ctx, -8, -138 + bob, -50, -92 + bob, 10, flash ? '#fff' : robe);
      ctx.fillStyle = flash ? '#fff' : '#d8c8f0';
      ctx.beginPath(); ctx.arc(-50, -92 + bob, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    }
    // robe: layered bell with a deep tattered hem — it sways as he glides
    // and breathes while he hovers, so the cloth reads as alive
    const robeSway = p.swing ? p.swing * 5 : 0;
    const robeBreath = p.breath ? p.breath * 2 : 0;
    ctx.fillStyle = robe;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-20, -160);
    ctx.quadraticCurveTo(-34, -110, -46 + robeSway, -58);
    ctx.lineTo(-34 + robeSway, -30); ctx.lineTo(-24 + robeSway, -50); ctx.lineTo(-14, -28);
    ctx.lineTo(-4, -48); ctx.lineTo(4, -28); ctx.lineTo(14, -50);
    ctx.lineTo(24, -30); ctx.lineTo(34 - robeSway, -52); ctx.lineTo(44 - robeSway, -58);
    ctx.quadraticCurveTo(32, -110, 20, -160);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // centre front panel (slightly lighter, reads as layered cloth)
    ctx.fillStyle = flash ? '#ffffff' : '#352a52';
    ctx.beginPath();
    ctx.moveTo(-10, -156); ctx.lineTo(10, -156);
    ctx.quadraticCurveTo(14, -100, 12, -52);
    ctx.lineTo(-12, -52);
    ctx.quadraticCurveTo(-14, -100, -10, -156);
    ctx.closePath(); ctx.fill();
    // robe shading: dark left side, violet rim light on the right edge
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.moveTo(-20, -160);
    ctx.quadraticCurveTo(-34, -110, -46, -58);
    ctx.lineTo(-34, -30); ctx.lineTo(-24, -50);
    ctx.quadraticCurveTo(-26, -100, -18, -158);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(183,140,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, -160);
    ctx.quadraticCurveTo(32, -110, 44, -58);
    ctx.stroke();
    // deep fold lines
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-14, -148); ctx.quadraticCurveTo(-20, -100, -18, -48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -148); ctx.quadraticCurveTo(20, -100, 18, -48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -150); ctx.quadraticCurveTo(2, -100, 0, -56); ctx.stroke();
    // waist sash with a rune buckle
    ctx.fillStyle = flash ? '#e8e8e8' : '#120d20';
    ctx.fillRect(-26, -104, 52, 7);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(-26, -104, 52, 7);
    drawRuneGlyph(ctx, 0, -100, 5, 0, flash ? '#fff' : COLORS.violetGlow);
    // chest runes down the front
    for (let i = 0; i < 3; i++) {
      drawRuneGlyph(ctx, 0, -138 + i * 14, 4.5, 0, flash ? '#fff' : COLORS.violetGlow);
    }
    // violet rune trim on the hem
    ctx.fillStyle = flash ? '#fff' : COLORS.violet;
    for (let i = -2; i <= 2; i++) {
      drawRuneGlyph(ctx, i * 13, -44, 5, 0, flash ? '#fff' : COLORS.violetGlow);
    }
    // high cowl collar behind the hood
    ctx.fillStyle = robeDark;
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-22, -156); ctx.quadraticCurveTo(-14, -172, 0, -172);
    ctx.quadraticCurveTo(14, -172, 22, -156);
    ctx.lineTo(16, -146); ctx.lineTo(-16, -146);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // violet glow behind the hood — dims as he collapses
    const hg = ctx.createRadialGradient(0, -176, 4, 0, -176, 46);
    hg.addColorStop(0, `rgba(139,61,255,${0.28 * (1 - koK)})`);
    hg.addColorStop(1, 'rgba(139,61,255,0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, -176, 46, 0, Math.PI * 2); ctx.fill();
    // hood: peaked tip sweeping back, per the sheet's side view
    ctx.fillStyle = robeDark;
    ctx.beginPath();
    ctx.moveTo(-18, -158);
    ctx.quadraticCurveTo(-24, -184, -16, -206);
    ctx.quadraticCurveTo(-14, -212, -8, -208);
    ctx.quadraticCurveTo(2, -202, 6, -194);
    ctx.quadraticCurveTo(20, -188, 18, -158);
    ctx.quadraticCurveTo(0, -148, -18, -158);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // hood fold crease + rim light
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-12, -202); ctx.quadraticCurveTo(-14, -180, -14, -160); ctx.stroke();
    ctx.strokeStyle = 'rgba(183,140,255,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, -196); ctx.quadraticCurveTo(16, -178, 16, -160); ctx.stroke();
    // void face with an inner shadow ring
    ctx.fillStyle = '#050505';
    ctx.beginPath(); ctx.ellipse(1, -176, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(139,61,255,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(1, -176, 11, 13, 0, 0, Math.PI * 2); ctx.stroke();
    // glowing violet eyes, slanted and menacing — they dim as he collapses
    const eyeGlow = (0.7 + 0.3 * Math.sin(t * 0.07)) * (1 - koK);
    ctx.fillStyle = `rgba(183,140,255,${eyeGlow})`;
    ctx.beginPath(); ctx.ellipse(-4, -178, 3.5, 5, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -178, 3.5, 5, 0.35, 0, Math.PI * 2); ctx.fill();
    // faint violet light spilling under the eyes
    ctx.fillStyle = `rgba(139,61,255,${0.18 * eyeGlow})`;
    ctx.beginPath(); ctx.ellipse(1, -166, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
    // orbiting runes — the ring breathes with him, widening and narrowing;
    // as he collapses they fade and scatter outward
    const n = 6;
    const orbitR = 62 + (p.breath ? p.breath * 5 : 0) + koK * 36;
    const runeFade = 1 - koK;
    for (let i = 0; i < n; i++) {
      const a = t * 0.02 + (i / n) * Math.PI * 2;
      const rx = Math.cos(a) * orbitR;
      const ry = -118 + Math.sin(a) * 42;
      ctx.globalAlpha = p.fade * runeFade * (0.55 + 0.45 * Math.sin(a + t * 0.03));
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
    } else if (f.attack && (f.attack.key === 'special' || f.attack.key === 'super')) {
      // both hands raised, a fireball forming above — the super's orb is
      // far bigger, ringed with violet light
      const isSuper = f.attack.key === 'super';
      limb(ctx, shX, shY, 30, -196, 10, flash ? '#fff' : robe);
      limb(ctx, -8, shY, -6, -198, 10, flash ? '#fff' : robe);
      if (f.attack.phase !== 'recovery') {
        const r = (isSuper ? 26 : 12) + Math.sin(t * 0.3) * 4;
        const mg = ctx.createRadialGradient(12, -216, 2, 12, -216, r + 18);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.4, COLORS.violet);
        mg.addColorStop(1, 'rgba(139,61,255,0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(12, -216, r + 18, 0, Math.PI * 2); ctx.fill();
        if (isSuper) {
          ctx.strokeStyle = COLORS.violetGlow;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(12, -216, r + 30 + Math.sin(t * 0.2) * 4, 0, Math.PI * 2); ctx.stroke();
          for (let i = 0; i < 5; i++) {
            const a = t * 0.06 + i * 1.26;
            drawRuneGlyph(ctx, 12 + Math.cos(a) * (r + 30), -216 + Math.sin(a) * (r + 30), 6, a, COLORS.violetGlow);
          }
        }
      }
    } else {
      // idle / walk / light bolt: hand extended, bolt orb forming
      const hx = shX + 16 + ext * 44;
      const hy = shY + 4 - ext * 14;
      limb(ctx, shX, shY, hx, hy, 10, flash ? '#fff' : robe);
      // wide sleeve cuff at the casting wrist, per the sheet
      ctx.fillStyle = flash ? '#fff' : robe;
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx - 14, hy - 11);
      ctx.lineTo(hx + 2, hy - 9);
      ctx.lineTo(hx + 4, hy + 9);
      ctx.lineTo(hx - 14, hy + 11);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // clawed hand at the casting palm
      ctx.fillStyle = flash ? '#fff' : '#d8c8f0';
      ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = flash ? '#fff' : '#d8c8f0';
      ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(hx + 4, hy + i * 4);
        ctx.quadraticCurveTo(hx + 14, hy + i * 5, hx + 20, hy + i * 7);
        ctx.stroke();
      }
      // floating arcane shards around the casting hand, per the sheet
      const shardDefs = [[18, -16, 9, 0.4], [28, 0, 6, -0.3], [10, -28, 6, 0.2], [-2, -20, 5, -0.5]];
      shardDefs.forEach(([dx, dy, s, rot], i) => {
        const by = Math.sin(t * 0.09 + i * 1.7) * 3;
        drawShard(ctx, hx + dx, hy + dy + by, s, rot + Math.sin(t * 0.05 + i) * 0.2, flash ? '#fff' : '#b78cff', flash ? '#fff' : COLORS.violet);
      });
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
      // (rear arm is drawn before the robe, peeking out behind the back —
      //  see the body block above)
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
  ctx.ellipse(f.x, groundY + 8, 66 * squash + 26, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // super aura: a pulsing glow while the super winds up and fires
  if (f.attack && f.attack.key === 'super') {
    const pulse = 0.35 + 0.25 * Math.sin(t * 0.5);
    const g = ctx.createRadialGradient(f.x, f.y - 130, 10, f.x, f.y - 130, 190);
    g.addColorStop(0, f.id === 'vex' ? `rgba(210,31,43,${pulse})` : `rgba(139,61,255,${pulse})`);
    g.addColorStop(0.6, f.id === 'vex' ? 'rgba(232,169,28,0.12)' : 'rgba(183,140,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(f.x, f.y - 130, 190, 0, Math.PI * 2); ctx.fill();
  }
  if (f.id === 'vex') drawVex(ctx, f, t);
  else drawUmbra(ctx, f, t + hover * 0);
  // combo count: big comic word above the fighter, growing with the combo
  if (f.combo >= 2 && f.state !== 'ko') {
    const size = Math.min(72, 40 + f.combo * 5);
    const bounce = Math.sin(t * 0.25) * 4;
    outlineText(ctx, `${f.combo} HITS!`, f.x, f.y - 292 + bounce, size, f.color, 8);
  }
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
  } else if (pr.kind === 'void') {
    // Umbra's super: a huge slow violet orb, ringed with spinning runes
    const pulse = 1 + 0.08 * Math.sin(t * 0.3);
    const g = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, (pr.size + 34) * pulse);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, COLORS.violetGlow);
    g.addColorStop(0.65, COLORS.violet);
    g.addColorStop(1, 'rgba(139,61,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, (pr.size + 34) * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#12041f';
    ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.size * 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = COLORS.violetGlow;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.size + 12, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = t * 0.12 + i * 1.05;
      drawRuneGlyph(ctx, pr.x + Math.cos(a) * (pr.size + 12), pr.y + Math.sin(a) * (pr.size + 12), 7, a, '#ffffff');
    }
  }
  ctx.restore();
}

// --- HUD --------------------------------------------------------------------
function drawPortrait(ctx, x, y, id) {
  ctx.save();
  panel(ctx, x, y, 78, 78, '#1c1c1c');
  ctx.beginPath(); ctx.rect(x, y, 78, 78); ctx.clip();
  if (id === 'vex') {
    // masked face, per the sheet — only the eyes show
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(x + 39, y + 46, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath(); ctx.arc(x + 32, y + 44, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 46, y + 44, 2.5, 0, Math.PI * 2); ctx.fill();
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
    ctx.beginPath(); ctx.moveTo(x + 12, y + 78); ctx.quadraticCurveTo(x + 10, y + 22, x + 33, y + 8); ctx.lineTo(x + 39, y + 2); ctx.lineTo(x + 45, y + 8); ctx.quadraticCurveTo(x + 68, y + 22, x + 66, y + 78); ctx.closePath(); ctx.fill();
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

function superMeter(ctx, x, y, w, pct, color, flip, ready, t) {
  // thin super meter under the health bar; gold and pulsing when full
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(0, 0, w, 10);
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(0, 0, w, 10);
  const fw = Math.max(0, (w - 4) * Math.min(1, pct / 100));
  if (fw > 0) {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    if (ready) { grad.addColorStop(0, COLORS.gold); grad.addColorStop(1, '#fff3c4'); }
    else { grad.addColorStop(0, color); grad.addColorStop(1, '#ffffff'); }
    ctx.fillStyle = grad;
    ctx.fillRect(2, 2, fw, 6);
  }
  if (ready) {
    ctx.save();
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 0.15);
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 3;
    ctx.strokeRect(-2, -2, w + 4, 14);
    ctx.restore();
  }
  ctx.restore();
}

export function drawHUD(ctx, g) {
  const a = g.fighterA, b = g.fighterB;
  // left: Vex — compact bar, clear of the centre
  drawPortrait(ctx, 26, 22, a.id);
  healthBar(ctx, 114, 26, 320, (a.hp / MAX_HP) * 100, COLORS.red, false);
  superMeter(ctx, 114, 60, 320, (a.meter / SUPER_MAX) * 100, COLORS.red, false, a.superReady, g.t);
  ctx.fillStyle = '#fff';
  ctx.font = '900 26px "Arial Black", sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(a.name, 120, 86);
  ctx.fillStyle = COLORS.red;
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.fillText(`${Math.ceil((a.hp / MAX_HP) * 100)}%`, 190, 86);
  // round pips
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < a.wins ? COLORS.gold : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(250 + i * 24, 86, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  }
  // live combo count in the HUD
  if (a.combo >= 2) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = '900 20px "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`COMBO x${a.combo}`, 306, 86);
  }
  ctx.fillStyle = '#cfcfcf';
  ctx.font = '700 15px "Arial Black", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(a.def.title, 120, 112);
  // pistol icons
  ctx.fillStyle = '#1a1a1a';
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillRect(280, 100, 30, 8); ctx.strokeRect(280, 100, 30, 8);
  ctx.fillRect(314, 100, 30, 8); ctx.strokeRect(314, 100, 30, 8);

  // right: Umbra (mirrored) — anchored to the right edge, clear of the centre
  drawPortrait(ctx, W - 104, 22, b.id);
  healthBar(ctx, W - 114, 26, 320, (b.hp / MAX_HP) * 100, COLORS.violet, true);
  superMeter(ctx, W - 114, 60, 320, (b.meter / SUPER_MAX) * 100, COLORS.violet, true, b.superReady, g.t);
  ctx.fillStyle = '#fff';
  ctx.font = '900 26px "Arial Black", sans-serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText(b.name, W - 120, 86);
  ctx.fillStyle = COLORS.violetGlow;
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.fillText(`${Math.ceil((b.hp / MAX_HP) * 100)}%`, W - 250, 86);
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < b.wins ? COLORS.gold : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(W - 320 - i * 24, 86, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  }
  if (b.combo >= 2) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = '900 20px "Arial Black", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`COMBO x${b.combo}`, W - 372, 86);
  }
  ctx.fillStyle = '#cfcfcf';
  ctx.font = '700 15px "Arial Black", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(b.def.title, W - 120, 112);
  // rune icons
  drawRuneGlyph(ctx, W - 300, 108, 9, 0.3, COLORS.violetGlow);
  drawRuneGlyph(ctx, W - 268, 108, 9, -0.3, COLORS.violetGlow);

  // centre: round + timer on its own second level, clear of the health bars
  ctx.save();
  ctx.translate(W / 2, 148);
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

  // super prompt / special cooldown — the super prompt wins when the meter is full
  const cdA = a.cooldowns.special, cdB = b.cooldowns.special;
  ctx.font = '700 12px "Arial Black", sans-serif';
  ctx.textAlign = 'left';
  if (a.superReady) {
    ctx.fillStyle = `rgba(232,169,28,${0.75 + 0.25 * Math.sin(g.t * 0.2)})`;
    ctx.font = '900 15px "Arial Black", sans-serif';
    ctx.fillText('SUPER READY — PRESS H!', 120, 128);
  } else {
    ctx.fillStyle = cdA <= 0 ? COLORS.gold : 'rgba(255,255,255,0.4)';
    ctx.fillText(cdA <= 0 ? 'SPECIAL READY [H]' : 'SPECIAL CHARGING...', 120, 128);
  }
  ctx.textAlign = 'right';
  if (b.superReady) {
    ctx.fillStyle = `rgba(232,169,28,${0.75 + 0.25 * Math.sin(g.t * 0.2)})`;
    ctx.font = '900 15px "Arial Black", sans-serif';
    ctx.fillText('SUPER READY — PRESS ; !', W - 120, 128);
  } else {
    ctx.fillStyle = cdB <= 0 ? COLORS.gold : 'rgba(255,255,255,0.4)';
    ctx.fillText(cdB <= 0 ? 'SPECIAL READY [;]' : 'SPECIAL CHARGING...', W - 120, 128);
  }
}

// --- screens ------------------------------------------------------------------
export function drawTitle(ctx, g, t, sel) {
  // comic cover: ann's three-panel triptych as the full-screen background.
  // The fighters are already in the image — no code-drawn figures on top,
  // or they would double. (This also retires the old title bug for good:
  // the title no longer draws fighters, so no stale ko/flash state from a
  // finished match can ever leak onto this screen.)
  if (TITLE_BG_IMG.complete && TITLE_BG_IMG.naturalWidth) {
    const s = Math.max(W / TITLE_BG_IMG.naturalWidth, H / TITLE_BG_IMG.naturalHeight);
    const dw = TITLE_BG_IMG.naturalWidth * s;
    const dh = TITLE_BG_IMG.naturalHeight * s;
    ctx.drawImage(TITLE_BG_IMG, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    // Fallback while the image is still loading: dark background, no blank frame.
    ctx.fillStyle = '#101010';
    ctx.fillRect(0, 0, W, H);
    halftone(ctx, 0, 0, W, 320, 13, 3.4, 0.12);
  }

  // Subtle dark scrim behind the bottom hints — the triptych's floor
  // (banknotes, chest glow) is too busy and light for the small white text.
  const scrim = ctx.createLinearGradient(0, 575, 0, 650);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(0.33, 'rgba(0,0,0,0.5)');
  scrim.addColorStop(0.67, 'rgba(0,0,0,0.5)');
  scrim.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 575, W, 75);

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
  // Two side-by-side columns: one fighter per column, so every control
  // fits inside the panel with room to spare instead of running down
  // past the bottom edge.
  const cols = [
    { x: 180, title: 'VEX — PLAYER 1', color: COLORS.red, lines: [
      'A / D — move      W — jump',
      'S — block (hold)',
      'F — double-tap shot',
      'G — pistol whip',
      'H — FAN THE HAMMER (special)',
      'H at full SUPER — DEADEYE BARRAGE',
      'Double-tap A / D or SHIFT — roll dodge',
    ] },
    { x: 660, title: 'UMBRA — PLAYER 2', color: COLORS.violet, lines: [
      'ARROW KEYS — move / jump',
      'DOWN — block (hold)',
      'K — arcane bolt',
      'L — magic claw',
      '; — METEOR FIREBALL (special)',
      '; at full SUPER — VOID CATACLYSM',
      'Double-tap ARROWS or / — blink dodge',
    ] },
  ];
  ctx.textAlign = 'left';
  cols.forEach((c) => {
    ctx.fillStyle = c.color;
    ctx.font = '700 20px "Arial Black", sans-serif';
    ctx.fillText(c.title, c.x, 158);
    ctx.fillStyle = '#333';
    ctx.font = '600 18px Georgia, serif';
    c.lines.forEach((ln, i) => ctx.fillText(ln, c.x, 192 + i * 32));
  });
  // divider between the controls and the rules below
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(180, 414); ctx.lineTo(1100, 414); ctx.stroke();
  // super & combos
  ctx.fillStyle = COLORS.gold;
  ctx.font = '700 20px "Arial Black", sans-serif';
  ctx.fillText('SUPER & COMBOS', 180, 448);
  ctx.fillStyle = '#333';
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText('Hits fill your SUPER meter — combo hits fill it faster. Taking hits fills it a little too.', 180, 482);
  ctx.fillText('When the meter glows gold, press SPECIAL for your SUPER. It can be blocked or dodged.', 180, 514);
  ctx.fillText('Consecutive hits build a COMBO, shown over your fighter. Getting hit breaks it.', 180, 546);
  ctx.fillStyle = '#141414';
  ctx.fillText('Blocking absorbs hits for a little chip damage. First to win 2 rounds takes the suitcase.', 180, 590);
  ctx.fillText('In 1P mode the computer fights the other side. Press any key or click to go back.', 180, 622);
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
// --- cutscene -------------------------------------------------------------------
export const INTRO_PANEL_COUNT = 3;

export function drawCutscenePanel(ctx, idx, t) {
  // One of ann's three intro panels, in the same paper frame the drawn
  // cutscene used. The image is 16:9 and fills the frame exactly
  // (784x441); its caption is baked in, so no title or lines are drawn.
  // Progress dots and the skip hint sit below the frame, in the dark.
  // t is the frames this panel has been on screen (cutT): the image drifts
  // with a very slow Ken Burns zoom + pan so the still art feels alive
  // rather than frozen. Over ~10s it zooms 1.00 -> 1.05 and pans a few
  // percent — slow enough to read comfortably and never dizzying.
  const img = INTRO_PANEL_IMGS[idx];
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 240, 70, 800, 470, '#f2efe6');
  if (img && img.complete && img.naturalWidth) {
    const k = Math.min(1, t / 600);
    const zoom = 1 + 0.05 * k;
    const sw = img.naturalWidth / zoom;
    const sh = img.naturalHeight / zoom;
    const dir = [1, -1, 0][idx] || 0; // each panel drifts a different way
    const sx = (img.naturalWidth - sw) * (0.5 + 0.35 * dir * k);
    const sy = (img.naturalHeight - sh) * (0.5 - 0.3 * k);
    ctx.drawImage(img, sx, sy, sw, sh, 248, 78, 784, 441);
  } else {
    ctx.fillStyle = '#161616';
    ctx.fillRect(248, 78, 784, 441);
  }
  const accent = [COLORS.gold, COLORS.red, COLORS.violet][idx] || COLORS.gold;
  INTRO_PANEL_IMGS.forEach((_, i) => {
    ctx.fillStyle = i === idx ? accent : 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(614 + i * 26, 580, 7, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '600 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press any key or click to continue', 640, 620);
}

export function drawCutsceneGrid(ctx, t) {
  // All three intro panels at once — the deterministic ?shot=cutscene view.
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(0, 0, W, H);
  outlineText(ctx, 'THE VAULT', 640, 56, 44, COLORS.paper, 8);
  const xs = [40, 440, 840];
  INTRO_PANEL_IMGS.forEach((img, i) => {
    const x = xs[i];
    panel(ctx, x, 200, 400, 232, '#f2efe6');
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, x + 8, 208, 384, 216);
    } else {
      ctx.fillStyle = '#161616';
      ctx.fillRect(x + 8, 208, 384, 216);
    }
    ctx.fillStyle = '#888';
    ctx.font = '900 16px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`PANEL ${i + 1} / 3`, x + 200, 462);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('The fight begins after the third panel.', 640, 668);
}

export function drawContract(ctx, t) {
  // The boss/contract comic page, full-bleed cover-fit (16:9, same as the
  // canvas). All text is baked into the image; the only addition is a
  // small skip hint in a dark strip at the very bottom edge.
  // t is the frames this scene has been on screen (stateT): the image
  // drifts with a very slow Ken Burns zoom + pan, same as the intro
  // panels, so the page feels alive rather than frozen.
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(0, 0, W, H);
  if (CONTRACT_IMG.complete && CONTRACT_IMG.naturalWidth) {
    const k = Math.min(1, t / 600);
    const zoom = 1 + 0.05 * k;
    const sw = CONTRACT_IMG.naturalWidth / zoom;
    const sh = CONTRACT_IMG.naturalHeight / zoom;
    const sx = (CONTRACT_IMG.naturalWidth - sw) * (0.5 - 0.3 * k);
    const sy = (CONTRACT_IMG.naturalHeight - sh) * (0.5 - 0.2 * k);
    ctx.drawImage(CONTRACT_IMG, sx, sy, sw, sh, 0, 0, W, H);
  }
  ctx.fillStyle = 'rgba(12,12,12,0.72)';
  ctx.fillRect(470, 686, 340, 26);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Press any key or click to continue', 640, 699);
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
  ctx.translate(640, 220);
  ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
  ctx.rotate(-0.02);
  // starburst — bigger, so the bigger WINNER fits with room to spare
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 300 : 245;
    const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.62;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
  // WINNER — the biggest, heaviest word on the screen: strong red letters
  // with a thick clean WHITE outline (描白边) and a hard drop shadow, so it
  // pops against both the yellow starburst and the dark money-rain
  // background. Red on gold with a white edge is the classic comic-book
  // look and reads at a glance. It must stay clearly larger than the
  // fighter name below it.
  ctx.font = '900 90px "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 8;
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('WINNER', 0, -64);
  ctx.fillStyle = COLORS.red;
  ctx.fillText('WINNER', 0, -64);
  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetY = 0;
  outlineText(ctx, winner.name, 0, 24, 66, winner.color, 10);
  ctx.fillStyle = '#141414';
  ctx.font = '700 20px "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(winner.def.title, 0, 76);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press any key to see the ending', 640, 660);
}

export function drawEndingVex(ctx, t) {
  // ann's reference art, pasted directly — Vex walking out with the
  // suitcase into the cold night, gold light on his face, the crowd
  // parting, full moon. Image is 1000x535, canvas is 1280x720: fit to
  // width (scale 1.28, ~18px black bars top/bottom) so the whole art,
  // including its outer frame, is preserved — no cropping into the art.
  if (VEX_ENDING_IMG.complete && VEX_ENDING_IMG.naturalWidth) {
    const s = W / VEX_ENDING_IMG.naturalWidth;
    const dh = VEX_ENDING_IMG.naturalHeight * s;
    const dy = (H - dh) / 2;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(VEX_ENDING_IMG, 0, dy, W, dh);
    // The 5 text lines are baked into the image inside its black text box,
    // so cover the box with a matching flat-black rect + the same thin
    // cream border (the box is flat black, so the cover is invisible),
    // then draw the lines in code — completely static, no tremble.
    const b = VEX_ENDING_BOX;
    const bx = b.x0 * s, bw = (b.x1 - b.x0) * s;
    const by = b.y0 * s + dy, bh = (b.y1 - b.y0) * s;
    ctx.fillStyle = '#0f0e11';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#d8cdb4';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
    const cx = (b.x0 + b.x1) / 2 * s;
    ctx.fillStyle = COLORS.paper;
    ctx.font = '700 27px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    VEX_ENDING_LINES.forEach((ln, i) => {
      ctx.fillText(ln, cx, b.lineY[i] * s + dy);
    });
    // NOTE: no "Press any key" prompt drawn here — it is already baked
    // into the image at the bottom; drawing it again would double it.
    // Key handling is untouched (any key in 'ending' still goes to rematch).
    return;
  }
  // Fallback while the image is still loading: dark background + caption,
  // so the ending never shows a blank frame.
  ctx.fillStyle = '#0b0e1a';
  ctx.fillRect(0, 0, W, H);
  captionBox(ctx, 190, 40, 900, VEX_ENDING_LINES, 20);
}

export function drawEndingUmbra(ctx, t) {
  // ann's reference art, pasted directly — Umbra laughing behind the big
  // green bubbling cauldron. Image is 1000x539, canvas is 1280x720: fit to
  // width (scale 1.28, ~15px black bars top/bottom) so the whole art,
  // including its outer frame, is preserved — no cropping into the art.
  if (UMBRA_ENDING_IMG.complete && UMBRA_ENDING_IMG.naturalWidth) {
    const s = W / UMBRA_ENDING_IMG.naturalWidth;
    const dh = UMBRA_ENDING_IMG.naturalHeight * s;
    const dy = (H - dh) / 2;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(UMBRA_ENDING_IMG, 0, dy, W, dh);
    // The 5 text lines are baked into the image inside its black text box,
    // so cover the box with a matching flat-black rect + the same thin
    // cream border (the box is flat black, so the cover is invisible),
    // then draw the lines in code — completely static, no tremble.
    const b = UMBRA_ENDING_BOX;
    const bx = b.x0 * s, bw = (b.x1 - b.x0) * s;
    const by = b.y0 * s + dy, bh = (b.y1 - b.y0) * s;
    ctx.fillStyle = '#0f0e11';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#d2c8af';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
    const cx = (b.x0 + b.x1) / 2 * s;
    ctx.fillStyle = COLORS.paper;
    ctx.font = '700 27px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    UMBRA_ENDING_LINES.forEach((ln, i) => {
      ctx.fillText(ln, cx, b.lineY[i] * s + dy);
    });
    // NOTE: no "Press any key" prompt drawn here — it is already baked
    // into the image at the bottom; drawing it again would double it.
    // Key handling is untouched (any key in 'ending' still goes to rematch).
    return;
  }
  // Fallback while the image is still loading: dark background + caption,
  // so the ending never shows a blank frame.
  ctx.fillStyle = '#0d0a18';
  ctx.fillRect(0, 0, W, H);
  captionBox(ctx, 190, 30, 900, UMBRA_ENDING_LINES, 20);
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
