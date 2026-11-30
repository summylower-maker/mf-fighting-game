# THE VAULT — a two-player fighting game

[![make.fun](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/summylower-maker/mf-fighting-game/rank.svg)](https://make.fun)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/summylower-maker/mf-fighting-game/reward.svg)](https://make.fun)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

An original 2D two-player fighting game built for the
[make.fun](https://make.fun) bounty
"Make the best two-player fighting game". It runs entirely offline in a
desktop browser from the static files under `game/` — no build step, no
network requests.

## The game

THE VAULT is an underground black-market fighting pit. Two fighters meet
under the neon `$ NO REFUNDS` sign for a suitcase of unmarked bills —
winner takes all.

- **VEX** — a gunslinger in a long coat and wide-brim hat, red scarf, two
  short pistols. He owes a debt that must be paid tonight. Quick double-tap
  shots, a close pistol-whip, a rolling dodge, a "fan the hammer" burst,
  and a DEADEYE BARRAGE super — a spaced-out revolver barrage with a
  clear telegraph — when his super meter is full.
- **UMBRA** — a hooded dark sorcerer wreathed in violet runes, feet hovering
  off the ground. He needs the prize money for mysterious potion
  ingredients. Long-range arcane bolts, a close magic-claw swipe, a blink
  teleport dodge, a fast meteor fireball, and a VOID CATACLYSM super —
  one huge fast rune orb — when his super meter is full.

Comic-book / graphic-novel style: black and white dominant with red, gold,
violet and green accents, bold panel borders, halftone dots, and big impact
words like `HIT!`. All art and sounds are original and made for this game;
all music and sound effects are synthesized in code with the Web Audio API.

## Play it

Open `game/index.html` in a desktop browser, or serve `game/` with any
static server. Title screen offers **1P VS CPU** (pick Vex or Umbra; the
computer fights back) and **2P LOCAL** on one keyboard. Best of 3 rounds,
60-second timer, health bars, blocking, dodging, specials — plus a
boss/contract signing scene after character select, a 3-panel intro
cutscene (ann's comic panels), and a different ending for each winner. Landing hits fills
your SUPER meter (combo hits fill it faster); when it glows gold, press
your special key to unleash your super. Consecutive hits build a COMBO,
shown over your fighter — getting hit breaks it.

Controls — P1 (Vex): `A`/`D` move, `W` jump, `S` block, `F` light,
`G` heavy, `H` special (super when the meter is full), double-tap `A`/`D`
to roll. P2 (Umbra): arrow keys move/jump/block, `K` light, `L` heavy,
`;` special (super when the meter is full), double-tap arrows to blink.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the vendored make.fun
library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots in `screenshots/` are real renders of the game's own code: the
title screen, the intro cutscene, a mid-fight hit, and the winner's
money-rain celebration.
