// Copies the newest finished video and its YouTube text into deliver/, named
// for the night. That folder is the hand-off point to the human who uploads.
//   node tools/deliver.mjs [--night N]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { levels } from '../levels/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const i = process.argv.indexOf('--night');
const N = i > 0 ? +process.argv[i + 1] : levels.length;
const L = levels[N - 1];
if (!L) throw new Error(`night ${N} does not exist`);
const tag = String(N).padStart(3, '0');
const nice = L.name.charAt(0) + L.name.slice(1).toLowerCase();
const src = path.join(ROOT, 'out', `night-${tag}`);
const mp4 = path.join(src, 'short.mp4');
if (!fs.existsSync(mp4)) throw new Error(`${path.relative(ROOT, mp4)} is missing. Run node render/render.mjs first.`);
const dir = path.join(ROOT, 'deliver');
fs.mkdirSync(dir, { recursive: true });
const base = `Night ${tag} - ${nice}`;
fs.copyFileSync(mp4, path.join(dir, base + '.mp4'));
const md = fs.readFileSync(path.join(src, 'youtube.md'), 'utf8');
const txt = md
  .replace(/^# .*\n+/, '')
  .replace(/^## (.*)$/gm, (_, h) => `${h.toUpperCase()}\n${'-'.repeat(h.length)}`)
  .replace(/`/g, '');
fs.writeFileSync(path.join(dir, base + '.txt'), txt);
console.log(JSON.stringify({ video: `deliver/${base}.mp4`, text: `deliver/${base}.txt`, megabytes: +(fs.statSync(mp4).size / 1e6).toFixed(1) }));
