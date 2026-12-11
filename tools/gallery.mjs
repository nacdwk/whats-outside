// Rewrites the gallery block in README.md from the levels and their posters.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { levels } from '../levels/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(ROOT, 'README.md');
const nice = (s) => s.charAt(0) + s.slice(1).toLowerCase();
const cells = levels.map((L) => {
  const tag = String(L.n).padStart(3, '0');
  const img = fs.existsSync(path.join(ROOT, 'posters', `${tag}.jpg`)) ? `<img src="posters/${tag}.jpg" width="150" alt="Night ${L.n}: ${nice(L.name)}"><br>` : '';
  return `<td align="center" valign="top">${img}<sub><b>Night ${L.n}</b><br>${nice(L.name)}</sub></td>`;
});
const rows = [];
for (let i = 0; i < cells.length; i += 5) rows.push('<tr>' + cells.slice(i, i + 5).join('') + '</tr>');
const block = `<!-- gallery:start -->\n**${levels.length} level${levels.length === 1 ? '' : 's'} so far.** Newest: night ${levels.length}, ${nice(levels[levels.length - 1].name).toLowerCase()}.\n\n<table>\n${rows.join('\n')}\n</table>\n<!-- gallery:end -->`;
const src = fs.readFileSync(file, 'utf8');
const out = src.replace(/<!-- gallery:start -->[\s\S]*<!-- gallery:end -->/, block);
if (out === src && !src.includes(block)) throw new Error('README.md has no gallery markers');
fs.writeFileSync(file, out);
console.log(`gallery: ${levels.length} levels`);
