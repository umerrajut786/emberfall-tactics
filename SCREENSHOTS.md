# Screenshots — to be taken in a real browser (not faked)

`screenshots/` is intentionally empty in this local build: the dossier builder
accepts only PNG/JPEG images there, so this note lives beside it instead.

Serve the game (`node serve.ts`, http://localhost:8080), size the viewport to
1280×800, and capture these four scenes (also listed in `shots.json`):

1. `screenshots/1-title.jpg` — `?scene=title` (cover: title, hero lineup, difficulty)
2. `screenshots/2-mid-battle.jpg` — `?scene=mid` (round 3, archer on a hill
   selected, blue move range + red attack range, turn order, unit card, actions)
3. `screenshots/3-attack-preview.jpg` — `?scene=attack` (attack mode with the
   damage-preview card over the wounded husk)
4. `screenshots/4-victory.jpg` — `?scene=victory` (campaign victory + stats)

Keep each file ≤256 KiB (JPEG quality ~80 at 1280×800 is plenty), then run
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` to verify the dossier.
