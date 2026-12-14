# stair-of-the-drowned-bell

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/meongs123/stair-of-the-drowned-bell/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/meongs123/stair-of-the-drowned-bell/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**STAIR OF THE DROWNED BELL — high ground hits harder.** One wide
isometric causeway (13×11), four heights — blue-slate roof platform, grey
ruin terraces, cliff shelves, a two-tile flooded canal crossed by a single
stone bridge — and the Bell Warden waiting on the roof platform. Four climbers — Knight, Archer, Mage,
Cleric — act in speed order on a visible turn ribbon. Every step is priced:
climbing costs extra movement, canal water slows you and bites for 3 HP a
turn, and position is damage — **+15% per level of high ground** (and +1
range), **+15% from the flank, +30% from behind**. The gold arrow under
each unit shows its facing; never show your back.

The Warden's **Tolling Doom** telegraphs a striped 3×3 blast a full turn
before it lands for 18 — scatter, or pay. Stall and the bell enrages him.
Knight slams and staggers a foe down the timeline, Archer volleys through
a crowd, Mage novas a 3×3, Cleric mends. Move and act in any order, or
Wait to return sooner.

## Run it

```sh
# play: serve game/ over http and open index.html (offline, no network)
node serve.ts            # then http://localhost:8080
# hand in: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# sim checks: node tests/sim.test.mjs
# balance gate: node tests/bot-sim.mjs 600
```

Controls: click a cyan-outlined tile to move, a red foe to attack; **A** ability,
**W** Wait, arrow keys set facing, **H** help, **R** restart, **M** mute.
`?seed=` reproduces a battle.

## Architecture

Simulation and rendering are separate: `game/src/sim.js` is pure, DOM-free
and deterministic (seeded RNG in `rng.js`, arena and unit tables in
`data.js`, enemy turns in `ai.js`); `render.js` only reads state and draws
the layered causeway — roof platform, ruin terraces and broken walls,
cliff boulders, bushes, the wide canal and its stone bridge, braziers,
banners, the great bell — and `art.js` draws each unit from an original chibi sprite
(`game/assets/<job>.png`, head ~1/3 of body, layered job outfit, painterly
shading; the Bell Warden looms 1.35x) so jobs read by silhouette at a
glance, flipping + darkening with a folded cape panel over the torso for back views and falling
back to procedural multi-part canvas units until the PNGs load.
`tests/bot-sim.mjs` drives the real sim headlessly:
over 600 games per bot a random party wins **0.0%**, a greedy damage-first
party that ignores the telegraph wins **6.8%**, and a toll-aware party
wins **48.5%** — reading the striped tiles is the game. Sound is procedural
WebAudio; no fonts, no network.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
