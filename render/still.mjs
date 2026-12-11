// Render single frames to PNG so the art can be looked at before a full render.
//
//   node render/still.mjs --level 3              the standard look-at set for one level
//   node render/still.mjs --times 0.5,3,9.5      frames of the nightly video, captions on
//   node render/still.mjs --shots '[{"d":2.5,"t":4,"name":"mid"}]'
// Options: --night N (pretend the world stops at N), --half (540x960), --out DIR, --fixtures

import fs from 'node:fs';
import path from 'node:path';
import { runPage, ROOT } from './browser.mjs';

export function parseArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) a[key] = true;
    else {
      a[key] = next;
      i++;
    }
  }
  return a;
}

export async function renderStills({ shots, night, half = false, out, fixtures = false, w, h }) {
  const dir = path.resolve(ROOT, out || 'out/stills');
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  const params = {
    mode: 'stills',
    shots: JSON.stringify(shots),
    w: w || (half ? 540 : 1080),
    h: h || (half ? 960 : 1920),
  };
  if (night) params.night = night;
  if (fixtures) params.fixtures = 1;
  const done = await runPage({
    page: 'render/page.html',
    params,
    handlers: {
      '/still': async (body, url) => {
        const f = path.join(dir, url.searchParams.get('name') + '.png');
        fs.writeFileSync(f, body);
        files.push(f);
      },
    },
  });
  return { files, ...done };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = parseArgs(process.argv.slice(2));
  let shots;
  if (a.shots) shots = JSON.parse(a.shots);
  else if (a.times) {
    shots = String(a.times)
      .split(',')
      .map((s) => ({ time: +s, name: `t${(+s).toFixed(2).replace('.', '_')}` }));
  } else if (a.level) {
    const k = +a.level;
    const p = String(k).padStart(3, '0');
    shots = [
      { d: k - 0.001, t: 2, name: `L${p}-full-t02` },
      { d: k - 0.001, t: 9, name: `L${p}-full-t09` },
      { d: k - 0.001, t: 60, name: `L${p}-full-t60` },
      { d: k - 0.75, t: 9, name: `L${p}-in-25` },
      { d: k - 0.5, t: 9, name: `L${p}-in-50` },
      { d: k - 0.25, t: 9, name: `L${p}-in-75` },
      { d: k + 0.2, t: 9, name: `L${p}-outside` },
    ];
    if (!a.night) a.night = k;
  } else {
    console.error('Give --level N, --times a,b,c or --shots JSON');
    process.exit(2);
  }
  const t0 = Date.now();
  const r = await renderStills({ shots, night: a.night && +a.night, half: !!a.half, out: a.out, fixtures: !!a.fixtures });
  console.log(JSON.stringify({ ms: Date.now() - t0, duration: r.duration, files: r.files.map((f) => path.relative(ROOT, f)) }, null, 1));
}
