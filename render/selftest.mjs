// Engine self-test on the fixture levels. Run after any change under engine/ or render/.
//   node render/selftest.mjs            seams + coverage, fast
//   node render/selftest.mjs --video    also render a 5-level preview video to out/selftest-005/

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { runPage, ROOT } from './browser.mjs';

const r = await runPage({ page: 'render/page.html', params: { mode: 'selftest', fixtures: 1 } });
const problems = [];
for (const s of r.seams) if (s.diff > 1.2) problems.push(`visible jump crossing level ${s.at} (difference ${s.diff}/255)`);
if (r.holes.length) problems.push(`unpainted pixels at depths ${r.holes.slice(0, 6).map((h) => h.d).join(', ')}`);
console.log(JSON.stringify({ ok: problems.length === 0, problems, seams: r.seams, worstStep: r.worstStep }, null, 1));
if (problems.length) process.exit(1);

if (process.argv.includes('--video')) {
  const v = spawnSync('node', [path.join(ROOT, 'render/render.mjs'), '--fixtures', '--preview'], { stdio: 'inherit' });
  process.exit(v.status ?? 1);
}
