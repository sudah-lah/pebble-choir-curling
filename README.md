# Pebble Choir — Curling in Four Ends

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/sudah-lah/pebble-choir-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/sudah-lah/pebble-choir-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Entry for the [make.fun "Make the best curling game" bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

A complete, original curling game for desktop Chrome: a top-down pebbled-ice
sheet, the house, eight stones a side, real curl, sweeping that bends the line,
take-outs, guards, draws, hammer advantage, and four scored ends against an
AI skip that plans each shot by simulating the physics before it throws.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Mouse aims, arrow keys fine-tune angle and weight, `Z`/`X` choose the turn
(curl), `Enter` or click delivers, and holding `Space` or the mouse while a
stone slides sweeps it — less friction, straighter line, visible brush trail.
`1`/`2`/`3` set AI difficulty, `H` help, `P` pause, `M` sound, `R` restart.

## Layout

- `game/` — the offline static game (no network, no build step, no libraries)
  - `src/config.js` sheet geometry and team colours
  - `src/physics.js` stone motion, curl, collisions, end scoring
  - `src/ai.js` the opposing skip: candidate shots scored by simulation
  - `src/render.js` pebbled ice, house, stones, brush trails, scoreboard
  - `src/audio.js` synthesized slide, sweep, collision and scoring sounds
  - `src/shots.js` deterministic screenshot scenes (`?shot=cover` etc.)
  - `src/main.js` turn flow, input, ends, hammer, win/lose
- `main.ts` — hands `game/` and `screenshots/` in with a dossier
- `tools/simulate.mjs` — AI-vs-AI balance simulation and physics checks

Hand in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
