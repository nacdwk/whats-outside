// The gate every nightly build must pass before it ships.
//
//   node render/check.mjs            check every level
//   node render/check.mjs --bless 7  replace level 7's golden (only for the level built tonight)
//
// What it protects:
//   - the contract every level must honour (see LEVELS.md)
//   - determinism: the same moment always draws the same picture
//   - OLD LEVELS NEVER CHANGE: each level's full view is compared with a small
//     reference picture ("golden") saved the night it was built

import fs from 'node:fs';
import path from 'node:path';
import { runPage, ROOT } from './browser.mjs';
import { parseArgs } from './still.mjs';
import { VIEW, SHELL } from '../engine/world.js';

const a = parseArgs(process.argv.slice(2));
const { levels } = await import('../levels/index.js');
const problems = [];
const say = (k, msg) => problems.push(`level ${k}: ${msg}`);

const files = fs
  .readdirSync(path.join(ROOT, 'levels'))
  .filter((f) => /^\d{3}-.+\.js$/.test(f))
  .sort();
if (files.length !== levels.length) problems.push(`levels/ has ${files.length} level files but levels/index.js lists ${levels.length}`);

const PENTATONIC = new Set([2, 4, 6, 9, 11]); // D E F# A B
const BANNED = [/Math\.random/, /Date\.now/, /new Date/, /performance\.now/, /requestAnimationFrame/, /fetch\(/, /document\./, /window\./];

levels.forEach((L, i) => {
  const k = i + 1;
  const file = files[i] || '';
  if (L.n !== k) say(k, `n is ${L.n}, expected ${k}`);
  if (!file.startsWith(String(k).padStart(3, '0') + '-')) say(k, `file name "${file}" should start with ${String(k).padStart(3, '0')}-`);
  if (file && L.slug && file !== `${String(k).padStart(3, '0')}-${L.slug}.js`) say(k, `file name "${file}" does not match slug "${L.slug}"`);
  if (typeof L.name !== 'string' || L.name !== L.name.toUpperCase() || L.name.length > 22) say(k, 'name must be UPPER CASE and at most 22 characters');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(L.date || '')) say(k, 'date must be YYYY-MM-DD');
  if (!Number.isInteger(L.note) || L.note < 62 || L.note > 88 || !PENTATONIC.has(L.note % 12)) say(k, `note ${L.note} must be D major pentatonic (D E F# A B) between 62 and 88`);
  if (!L.shell || !['circle', 'rect'].includes(L.shell.type)) say(k, 'shell.type must be "circle" or "rect"');
  if (typeof L.moth !== 'string' || L.moth.length < 4) say(k, 'moth must say where the moth is');
  if (!Array.isArray(L.reveal) || L.reveal.length !== 2 || L.reveal.some((s) => typeof s !== 'string' || s.length > 24 || s !== s.toUpperCase())) say(k, 'reveal must be two UPPER CASE lines of at most 24 characters');
  if (L.ask && (!Array.isArray(L.ask) || L.ask.length > 2 || L.ask.some((s) => s.length > 24))) say(k, 'ask must be one or two lines of at most 24 characters');
  if (typeof L.draw !== 'function') say(k, 'draw must be a function');
  if (k === 1) {
    if (L.inner) say(k, 'level 1 has nothing inside it');
  } else {
    const n = L.inner;
    if (!n || ![n.x, n.y, n.s].every(Number.isFinite)) say(k, 'inner needs x, y, s');
    else {
      if (n.s < 1 / 40 || n.s > 1 / 4) say(k, `inner.s ${n.s} must be between 0.025 and 0.25`);
      const child = levels[i - 1].shell;
      const reach = child.type === 'circle' ? SHELL.circleR : Math.hypot(SHELL.rectHW, SHELL.rectHH);
      if (Math.abs(n.x) + reach * n.s > VIEW.hw - 0.02 || Math.abs(n.y) + reach * n.s > VIEW.hh - 0.04) say(k, 'the level inside must sit fully within the full view, with a margin');
      if (Math.abs(n.rot || 0) > 1.2) say(k, 'inner.rot beyond about 70 degrees makes the camera spin too hard');
      if (typeof L.drawOver !== 'function') say(k, 'drawOver is required from level 2 on: it draws the rim of whatever holds the level inside');
    }
  }
  if (file) {
    const src = fs.readFileSync(path.join(ROOT, 'levels', file), 'utf8');
    for (const re of BANNED) if (re.test(src)) say(k, `source uses ${re.source.replace(/\\/g, '')}, which breaks determinism or the sandbox`);
  }
});

if (a.bless) {
  const g = path.join(ROOT, 'goldens', String(+a.bless).padStart(3, '0') + '.png');
  if (+a.bless !== levels.length) {
    console.error(`Refusing to bless level ${a.bless}: only tonight's level (${levels.length}) may be re-blessed.`);
    process.exit(2);
  }
  fs.rmSync(g, { force: true });
}

fs.mkdirSync(path.join(ROOT, 'goldens'), { recursive: true });
const { report } = await runPage({
  page: 'render/page.html',
  params: { mode: 'check' },
  handlers: {
    '/golden': async (body, url) => {
      const f = path.join(ROOT, 'goldens', url.searchParams.get('name') + '.png');
      if (!fs.existsSync(f)) fs.writeFileSync(f, body);
    },
  },
});
for (const r of report) for (const p of r.problems) say(r.k, p);

// the public site must still boot and draw every level
try {
  const site = await runPage({ page: 'index.html', params: { selfcheck: 1 }, idleMs: 25000, quiet: true });
  if (!site.ok || site.levels !== levels.length) problems.push(`site check: expected ${levels.length} levels, got ${JSON.stringify(site)}`);
} catch (e) {
  problems.push('site check failed: ' + e.message);
}

const table = report.map((r) => ({ level: r.k, slug: r.slug, msPerFrame: r.ms, golden: r.golden === 'new' ? 'saved (new)' : `diff ${r.goldenDiff}` }));
console.log(JSON.stringify({ ok: problems.length === 0, levels: levels.length, problems, table }, null, 1));
process.exit(problems.length ? 1 : 0);
