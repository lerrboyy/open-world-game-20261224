// Sable Coast Courier — entrypoint for the make.fun open world bounty.
// The game itself is the static site in game/ (plain HTML + ES modules,
// no libraries, no network). This program hands it in: it copies game/
// and screenshots/ beside itself into the output directory and writes
// dossier.json with the vendored make.fun library, refusing loudly if
// any dossier cap is broken so a bad entry never ships silently.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the scorer's: at most 4 screenshots of 256 KiB, a bounded
// game tree, and a text budget for the source outline.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(root, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ beside main.ts`);
  mkdirSync(join(outDir, name), { recursive: true });
  cpSync(from, join(outDir, name), { recursive: true });
}

function checkScreenshots(): string[] {
  const problems: string[] = [];
  const dir = join(root, 'screenshots');
  const shots = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  if (shots.length === 0) problems.push('screenshots/ is empty');
  if (shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images, max 4`);
  for (const name of shots) {
    const bytes = statSync(join(dir, name)).size;
    if (bytes > 262144) problems.push(`${name} is ${bytes} bytes, over the 256 KiB cap`);
    if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`${name} is not a PNG or JPEG`);
  }
  return problems;
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  const problems = checkScreenshots();
  if (problems.length) {
    for (const p of problems) console.error(`sable-coast: ${p}`);
    process.exitCode = 1;
    return;
  }
  copyTree('game');
  copyTree('screenshots');
  try {
    const dossier = buildDossier(outDir, caps);
    writeFileSync(join(outDir, 'dossier.json'), dossier);
    console.log(`sable-coast: dossier.json written (${dossier.length} bytes)`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`sable-coast: dossier refused: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
