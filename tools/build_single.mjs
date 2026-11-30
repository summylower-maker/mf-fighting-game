// Build the standalone single-file THE VAULT for ann's computer:
// inline all nine src/*.js modules (in dependency order) into one
// <script type="module">, strip imports/exports, fix the mulberry32
// collision, and add the R namespace shim main.js expects.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const SRC = '/home/hatch/workspace/makefun-batch/fighting-game/game/src';
const HTML = '/home/hatch/workspace/makefun-batch/fighting-game/game/index.html';
const OUT = '/home/hatch/workspace/your_files/the-vault-fighting-game/the-vault.html';

const ORDER = ['config.js', 'input.js', 'cpu.js', 'audio.js', 'fighter.js', 'effects.js', 'arena.js', 'render.js', 'main.js'];

function strip(code, file) {
  let out = code
    .split('\n')
    .filter((line) => !/^\s*import\s+.*from\s+['"]\.\/.*['"];?\s*$/.test(line))
    .filter((line) => !/^\s*export\s*\{[^}]*\};?\s*$/.test(line))
    .map((line) => line.replace(/^export\s+/, ''))
    .join('\n');
  if (file === 'arena.js') out = out.replaceAll('mulberry32', 'mulberry32Arena');
  return out;
}

const parts = {};
for (const f of ORDER) parts[f] = `// ---- ${f} ----\n` + strip(readFileSync(`${SRC}/${f}`, 'utf8'), f);

// Ending art: embed both reference images as base64 data URLs so the
// single file stays a double-clickable offline file. The multi-file game
// loads them from ./assets/*.jpg; the standalone swaps the paths.
const UMBRA_ENDING_B64 = readFileSync('/home/hatch/workspace/makefun-batch/fighting-game/game/assets/umbra-ending.jpg').toString('base64');
parts['render.js'] = parts['render.js'].replaceAll(
  "'./assets/umbra-ending.jpg'",
  `'data:image/jpeg;base64,${UMBRA_ENDING_B64}'`,
);
const VEX_ENDING_B64 = readFileSync('/home/hatch/workspace/makefun-batch/fighting-game/game/assets/vex-ending.jpg').toString('base64');
parts['render.js'] = parts['render.js'].replaceAll(
  "'./assets/vex-ending.jpg'",
  `'data:image/jpeg;base64,${VEX_ENDING_B64}'`,
);
const TITLE_BG_B64 = readFileSync('/home/hatch/workspace/makefun-batch/fighting-game/game/assets/title-background.jpg').toString('base64');
parts['render.js'] = parts['render.js'].replaceAll(
  "'./assets/title-background.jpg'",
  `'data:image/jpeg;base64,${TITLE_BG_B64}'`,
);
// v4 story art: the 3 intro panels and the boss/contract scene.
for (const name of ['intro-panel-1.jpg', 'intro-panel-2.jpg', 'intro-panel-3.jpg', 'contract-scene.jpg']) {
  const b64 = readFileSync(`/home/hatch/workspace/makefun-batch/fighting-game/game/assets/${name}`).toString('base64');
  parts['render.js'] = parts['render.js'].replaceAll(
    `'./assets/${name}'`,
    `'data:image/jpeg;base64,${b64}'`,
  );
}
if (!parts['render.js'].includes('data:image/jpeg;base64,')) throw new Error('umbra ending image not embedded');
if ((parts['render.js'].match(/data:image\/jpeg;base64,/g) || []).length < 7) throw new Error('not all seven images embedded');
if (parts['render.js'].includes('./assets/')) throw new Error('asset path left in bundle');

// R namespace shim: main.js does `import * as R from './render.js'`.
// NOTE: this list MUST include every R.<name> main.js uses, including
// drawContract (contract scene after character select) and the
// INTRO_PANEL_COUNT const (cutscene advance). v6 shipped without them and
// the single-file black-screened right after picking a fighter
// (TypeError: R.drawContract is not a function). The guard below fails
// the build loudly if the shim ever drifts from main.js again.
const R_SHIM = `// ---- R namespace (was: import * as R from './render.js') ----
const R = { drawCenterBanner, drawContract, drawCutsceneGrid, drawCutscenePanel, drawEndingUmbra, drawEndingVex, drawFighter, drawHUD, drawHowTo, drawPick, drawProjectile, drawRematch, drawRoundIntro, drawTitle, drawWinnerBanner, INTRO_PANEL_COUNT };`;

// Guard: every R.<name> used in main.js must be in the shim.
{
  const mainSrc = parts['main.js'];
  const used = new Set([...mainSrc.matchAll(/\bR\.([A-Za-z_][A-Za-z0-9_]*)/g)].map(m => m[1]));
  const inShim = new Set([...R_SHIM.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\b/g)].map(m => m[1]));
  const missing = [...used].filter(n => !inShim.has(n));
  if (missing.length) throw new Error('R shim missing: ' + missing.join(', '));
}

const index = readFileSync(HTML, 'utf8');
const style = index.match(/<style>([\s\S]*?)<\/style>/)[1];
let body = index.match(/<body>([\s\S]*?)<\/body>/)[1];
body = body.replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, '').trim();

const code = [
  parts['config.js'], parts['input.js'], parts['cpu.js'], parts['audio.js'],
  parts['fighter.js'], parts['effects.js'], parts['arena.js'], parts['render.js'],
  R_SHIM,
  parts['main.js'],
].join('\n\n');

// sanity checks: no import/export statements left, no leftover mulberry32 collision
if (/^\s*import\s/m.test(code)) throw new Error('import statement left in bundle');
if (/^\s*export\s/m.test(code)) throw new Error('export statement left in bundle');
if ((code.match(/function mulberry32\(/g) || []).length > 1) throw new Error('mulberry32 collision not resolved');
if (!code.includes('mulberry32Arena')) throw new Error('arena rename missing');

const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>THE VAULT — A Two-Player Fighting Game</title>
<style>${style}</style>
</head>
<body>
${body}
<script type="module">
${code}
</script>
</body>
</html>
`;
mkdirSync('/home/hatch/workspace/your_files/the-vault-fighting-game', { recursive: true });
writeFileSync(OUT, doc);
console.log('wrote', OUT, doc.length, 'bytes');
