// STAIR OF THE DROWNED BELL — high ground hits harder (Node 22, stdlib only).
// A turn-based tactics duel on one wide isometric causeway (13x11): four
// heights, a two-tile flooded canal with a single stone bridge, four jobs (Knight, Archer, Mage, Cleric),
// speed-ordered turns, facing bonuses (flank +15%, back +30%), high ground
// (+15% damage and +1 range per level), and a boss whose 3x3 toll is
// telegraphed a full turn before it blasts. The game is static files under
// game/ (offline, keyboard + mouse, seeded deterministic sim separate from
// the renderer); this program hands it in by copying game/ and screenshots/
// to /output and writing /output/dossier.json with the vendored library.
//
// Play locally:  node serve.ts          (then http://localhost:8080)
// Hand in:       mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Balance gate:  node tests/bot-sim.mjs 600

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const shotCount = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((f) => /\.(jpe?g|png)$/i.test(f)).length
  : 0;
if (shotCount < 3 || shotCount > 4) {
  console.error(`main.ts: ${shotCount} screenshots, the gate wants 3 or 4`);
  process.exit(1);
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${out} (${shotCount} screenshots)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('main.ts: dossier refused: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
