# tactics-game-20261213

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kikiady09-commits/tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kikiady09-commits/tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberline Tactics — The Ford at Dusk.** A complete turn-based tactics battle on one river ford at sunset: five Emberline wardens — Captain Sera the knight, Lio the longbow archer, Odile the pyre mage, Brother Ansel the dawn cleric, and Rook the fleetfoot scout — against seven of the Ashen Company holding the east bank and the little fort above the road. Blue tiles show where a warden can move, red where they can strike; a combat forecast prices every blow before you commit, counterattacks punish careless charges, pinewood and fort walls soak damage, hills lend height, Odile's Ember Nova splashes a cross of foes, and Ansel mends the wounded. Rout the company — or slip a warden onto the fort gate and seize it — before the company cuts Sera down. The turn-order bar runs fastest-first, the enemy AI hunts wounded prey and your captain, and every battle is seeded, so `?seed=` replays the same fight.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. Add `?seed=7` for a different battle's luck.

## How to play

- **Click a warden** (or **Tab** through them) — blue tiles are movement, red tiles are strike range, the dotted gold line previews the path and its cost.
- **Click a blue tile** to move, then **Attack / Mend / Seize / Wait** (buttons or keys **1–4**), or click a bracketed foe directly to strike. **Esc** steps back before you commit.
- **Arrows / WASD** move the cursor, **Enter** selects, **Space** ends the turn. **M** mutes, **R** restarts.
- Terrain matters: pinewood +2 DEF and −20% enemy hit, hills +1 ATK, fort +3 DEF and heals its holders, the river only crosses at the stone ford. Bows can't shoot point-blank (range 2–3); magic ignores terrain defence.
- Win by routing all seven of the Ashen Company or seizing the fort gate. Lose if Captain Sera falls. The victory screen grades the battle S–C.

## Layout

- `game/index.html` — the page: one 1280×480 canvas, nothing fetched.
- `game/src/map.js` — the ford: terrain table and the 12×9 battlefield.
- `game/src/units.js` — classes, weapons, abilities and both rosters.
- `game/src/rules.js` — movement ranges, threat tiles, forecasts, combat with counterattacks and splash, healing.
- `game/src/ai.js` — Ashen Company tactics: kills first, wounded prey, cover, the gate warden holds his post.
- `game/src/render.js` — all drawing: dusk field, unit figures, overlays, turn order, unit card, forecast, log.
- `game/src/main.js` — input, turn flow, enemy phase, animation.
- `game/src/shots.js` — the staged screenshot states (`?shot=cover|battle|ability|victory&seed=1`).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` out and writes `dossier.json`.

Screenshots are real renders of the game's own code, staged with `?shot=…&seed=1` (see `shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=wk27fxyg&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
