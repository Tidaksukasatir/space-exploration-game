# Starlight Surveyor

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tidaksukasatir/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tidaksukasatir/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A complete 2D space exploration game for the [make.fun best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200). It runs in a desktop browser from static files with no network request, played with keyboard and mouse.

## The game

Fly the survey ship **SS Lumen** through the Aurelia system. Chart all **7 worlds**, bank **150 credits**, and dock home at **Haven Ring** to complete the survey.

- **Thrust and drift** — WASD or arrow keys; inertia is real and fuel is not free.
- **Scan** — press **E** near an uncharted world or site to chart it and write its story into the discovery log.
- **Resources** — fuel, hull, ore and credits, all on the HUD. Scoop ore from drifting crystals, sell it at Haven Ring (2 credits per ore), repair and refuel there.
- **Route decisions** — gas giants refuel you for free; the star's corona scoops fuel too, but cooks your hull. Asteroids hurt. Running dry in open space ends the run.
- **Anti-gravity** — Null-G wells repel the ship and kill drag inside them. Hold **Q** for the Null Drive: it flips a well's pull, boosts thrust, and siphons fuel from the well's core while its charge lasts.
- **Sites worth a detour** — the Kestrel Wreck (salvage), the First Monolith, and The Hum, an anomaly that answers in your own voice.
- **Mouse** — click the map to set a waypoint the ship flies itself toward.
- **Screens** — title, play, pause (P/Esc), and three endings: Survey Complete, Ship Lost, Stranded. Best score is kept in the browser.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Node 22 or later. No build step, no dependencies, no network requests — every
file the page loads lives under `game/`, and all art and sound are drawn and
synthesized in code.

## Layout

- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  `config.js` (tuning, worlds, palette), `random.js` (seeded RNG), `system.js`
  (the Aurelia system), `voyage.js` (rules: physics, fuel, scan, dock, log,
  win/lose), `input.js` (keyboard + waypoint mouse), `audio.js` (synth sounds),
  `render.js` (canvas: map, ship, HUD, log, minimap, screens), `shots.js`
  (screenshot scenes + autopilot), `main.js` (loop and screens).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `/output/dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `screenshots/` — 4 real renders of the game's own code (see `shots.json`).
- `serve.ts` — a tiny static server for local play-testing.

## License

MIT — see `LICENSE`.
