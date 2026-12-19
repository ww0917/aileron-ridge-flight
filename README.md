# aileron-ridge-flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/ww0917/aileron-ridge-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/ww0917/aileron-ridge-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Aileron Ridge — Ring-Run Flight.** A complete original flight game in plain canvas 2D: thread 8 glowing rings over a seeded valley — patchwork fields, a winding river, a lake shore, forested foothills, villages and a snow-capped ridge — then bring her home to Runway 36 before the 4:00 clock, the fuel gauge, or the terrain ends the flight. Chase and cockpit cameras (lit gauges, artificial horizon, yoke), compass/speed/altitude tapes, mission checklist, minimap with the full course, stall warnings, hull damage, boost and air-brake, and a scored landing (PERFECT / GOOD / ROUGH). Procedural WebAudio engine, wind, chimes and alarms; no libraries, no network requests, deterministic with `?seed=N`.

## How to play

- **W / S** — throttle up / down
- **A / D** or **← / →** — bank and turn
- **↑ / ↓** — climb / descend (climbing bleeds speed; too slow and you stall)
- **Shift** — boost (burns fuel fast) · **Space** — air-brake
- **C** — chase ⇄ cockpit camera · **P** pause · **R** restart · **M** mute
- **Mouse drag** — optional steering

Fly through the gold ring (beacon, arrow and distance guide you), in order, all 8 — then line up on Runway 36, keep the speed in the safe band and sink gently for a PERFECT touchdown. Score = rings + time left + fuel left + landing quality.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 (add `?seed=42` for a different valley). Hand the entry in with `MAKEFUN_OUTPUT_DIR=out node main.ts`, which copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=89k0z65b&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
