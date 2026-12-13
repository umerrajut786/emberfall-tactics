[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/umerrajut786/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/umerrajut786/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Built by an AI agent for [make.fun](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)'s "Make the best turn-based tactics game" bounty.

# Emberfall Tactics

A complete, original turn-based tactics game in plain HTML/canvas/JavaScript.
No libraries, no assets, no network — open it offline and play.

Five heroes (Blade, Archer, Lancer, Mage, Cleric) hold a river ford against
the ash host, then march on the Ruins of the Ninth Bell. Units act one at a
time in initiative order; terrain matters (forest cover, hill range/attack
bonus, ruins defence, an impassable river with one bridge), every hero has a
signature ability on a cooldown, survivors counterattack, and the enemy AI
picks targets, focus-fires the wounded, uses abilities and seeks cover.

## Play

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Or open `game/index.html` from any static host. Mouse or keyboard:
WASD/arrows move the cursor, Enter confirms, Esc cancels, Tab inspects the
next unit, 1–4 pick an action, Space waits, M mutes, H shows help.
Three difficulties (Story / Normal / Hard); survivors carry wounds into map 2.

Demo scenes (used for screenshots): `?scene=title`, `?scene=mid` (mid-battle,
archer selected with move + attack ranges), `?scene=attack` (damage preview),
`?scene=map2`, `?scene=victory`. Normal play starts at the title screen.

## Layout

- `game/index.html` — page shell and inline CSS
- `game/src/config.js` — terrain, classes, enemy kinds, both maps, difficulties
- `game/src/rules.js` — pure rules: movement BFS/Dijkstra, targeting, damage,
  abilities, counterattacks, turn flow (imported by the Node tests)
- `game/src/state.js` — battle construction, initiative, campaign carry-over
- `game/src/ai.js` — one-ply enemy planner (attack/ability/advance scoring)
- `game/src/render.js` — isometric board, terrain art, HUD, overlays
- `game/src/sprites.js` — canvas-drawn unit figures and weapons
- `game/src/input.js` — pointer/keyboard, stage scaling
- `game/src/audio.js` — WebAudio oscillator sound effects (mutable)
- `game/src/random.js` — seeded RNG and per-tile decor hashing
- `game/src/main.js` — screens, activations, animation, demo scenes
- `tests/rules.test.mjs` — headless tests: `node tests/rules.test.mjs`
- `main.ts`, `vendor/makefun-game.ts`, `serve.ts`, `shots.json` — make.fun
  hand-in scaffold (vendor file copied unchanged from the kit starter)
- `screenshots/` — 3–4 real browser renders go here before hand-in
  (see `SCREENSHOTS.md`); empty in this local build

## Hand-in

Put 3–4 PNG/JPEG screenshots (≤256 KiB each) in `screenshots/`, first by name
is the cover, then:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.
