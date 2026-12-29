// Aurora Sheet hand-in program (Node 22, standard library only).
//
// The entry is a static curling game under game/ plus screenshots/. This
// program copies both folders to the output directory (/output in the
// grader, MAKEFUN_OUTPUT_DIR when run locally) and writes dossier.json
// there with the vendored make.fun library, exactly as the kit requires.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts   (then open the printed address)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the gate: at most 4 screenshots of 256 KiB, game/ within
// 993 entries / 48 MiB / 1000-byte paths, dossier text capped at 160 KiB.
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryFolders(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shotsDir = join(repoDir, 'screenshots');
  if (existsSync(shotsDir)) {
    cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });
  }
}

function writeDossier(): boolean {
  try {
    const dossier = buildDossier(outputDir, gateCaps);
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
    console.log(`dossier.json written (${dossier.length} bytes) to ${outputDir}`);
    return true;
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`buildDossier refused this entry: ${err.message}`);
      return false;
    }
    throw err;
  }
}

copyEntryFolders();
if (!writeDossier()) process.exitCode = 1;
