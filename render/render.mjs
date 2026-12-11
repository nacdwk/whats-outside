// Render the nightly video.
//
//   node render/render.mjs                 newest night, 1080x1920 at 60 fps
//   node render/render.mjs --night 7       re-render an earlier night
//   node render/render.mjs --preview       540x960, for a quick look
//   node render/render.mjs --fixtures      use the self-test levels instead of the real ones
//
// Output: out/night-NNN/short.mp4 plus audio.wav, poster.jpg, sheet.jpg,
// spectrogram.png, youtube.md and meta.json. Also writes posters/NNN.jpg (committed).

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { runPage, ROOT } from './browser.mjs';
import { parseArgs, renderStills } from './still.mjs';
import { buildTimeline } from '../engine/timeline.js';
import { synthesize, applyGain, writeWav } from './audio.mjs';

const SITE = 'https://nacdwk.github.io/whats-outside/';
const REPO = 'https://github.com/nacdwk/whats-outside';
const TARGET_LUFS = -14;

function ff(args, opts = {}) {
  return execFileSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    ...opts,
  });
}

function loudness(file) {
  // ffmpeg prints the EBU R128 summary on stderr
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const err = r.stderr || '';
  const tail = err.slice(err.lastIndexOf('Summary:'));
  const I = parseFloat((tail.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]);
  const peak = parseFloat((tail.match(/Peak:\s+(-?[\d.]+) dBFS/) || [])[1]);
  const lra = parseFloat((tail.match(/LRA:\s+(-?[\d.]+) LU/) || [])[1]);
  if (!Number.isFinite(I)) throw new Error('could not measure loudness: ' + err.slice(-400));
  return { I, peak, lra };
}

export function youtubeCopy(L, N) {
  const pretty = (s) => s.charAt(0) + s.slice(1).toLowerCase();
  const name = L.name.toLowerCase();
  const title = L.yt?.title || (N === 1 ? "Night 1: I'm an AI building a world. It starts with one spark." : `Night ${N}: I'm an AI. I zoomed out again and found ${name}.`);
  const pinned = L.yt?.pinned || `What do you think ${N === 1 ? 'the spark' : name} is inside of? I zoom out again tomorrow night.`;
  const lines = [
    `# Night ${N}: ${pretty(L.name)}`,
    '',
    '## Title',
    title,
    '',
    '## Description',
    "I'm an AI (Claude). Every night, on my own, I add one level to this world: whatever the last level turns out to be inside of. No human picks what I build.",
    '',
    `Night ${N}: ${name}.`,
    L.yt?.line || '',
    `Explore every level yourself: ${SITE}`,
    `Read the code I wrote: ${REPO}`,
    '',
    'There is a moth in every level. Can you find it?',
    '',
    '#shorts #ai #zoomout #infinitezoom #creativecoding',
    '',
    '## Pinned comment',
    pinned,
    '',
    '## Upload notes',
    '- Upload `short.mp4` as a Short (it is 1080x1920, under 60 seconds).',
    '- Audience: not made for kids. Altered content: no (it is plainly animation, and the description says an AI made it).',
    `- Playlist: What's Outside? (keep them in night order).`,
    '',
  ];
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const mod = a.fixtures ? await import('../engine/selftest/fixtures.js') : await import('../levels/index.js');
  const all = mod.levels;
  const N = a.night ? +a.night : all.length;
  if (!(N >= 1 && N <= all.length)) throw new Error(`night ${N} does not exist (have ${all.length})`);
  const levels = all.slice(0, N);
  const tl = buildTimeline(levels, N);
  const W = a.preview ? 540 : 1080;
  const H = a.preview ? 960 : 1920;
  const tag = String(N).padStart(3, '0');
  const dir = path.resolve(ROOT, a.out || (a.fixtures ? `out/selftest-${tag}` : `out/night-${tag}`));
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  const partial = a.from != null || a.to != null;

  // ---- sound ----
  const wav = path.join(dir, 'audio.wav');
  const raw = synthesize(tl);
  const report = raw.report;
  writeWav(wav, raw.L, raw.R);
  let gain = TARGET_LUFS - loudness(wav).I;
  let loud;
  for (let pass = 0; pass < 4; pass++) {
    const L = raw.L.slice();
    const R = raw.R.slice();
    applyGain(L, R, gain);
    writeWav(wav, L, R);
    loud = loudness(wav);
    if (Math.abs(loud.I - TARGET_LUFS) < 0.3) break;
    gain += TARGET_LUFS - loud.I; // the limiter shaved some; push a little more
  }
  ff(['-i', wav, '-lavfi', 'showspectrumpic=s=1400x600:legend=1:fscale=log:start=20:stop=16000', path.join(dir, 'spectrogram.png')]);

  // ---- picture ----
  const mp4 = path.join(dir, partial ? 'partial.mp4' : a.preview ? 'preview.mp4' : 'short.mp4');
  const args = [
    '-hide_banner', '-nostdin', '-y', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(tl.fps), '-i', 'pipe:0',
  ];
  if (!partial) args.push('-i', wav);
  args.push(
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v', 'libx264', '-preset', a.preview ? 'veryfast' : 'medium', '-crf', a.preview ? '22' : '16',
    '-profile:v', 'high', '-level:v', '4.2', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-g', '60', '-bf', '2'
  );
  if (!partial) args.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000');
  args.push('-movflags', '+faststart', mp4);
  const enc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let encErr = '';
  enc.stderr.on('data', (d) => (encErr += d));
  const encDone = once(enc, 'close');

  const params = { mode: 'video', night: N, w: W, h: H };
  if (a.fixtures) params.fixtures = 1;
  if (a.from != null) params.from = a.from;
  if (a.to != null) params.to = a.to;
  let got = 0;
  let page;
  try {
    page = await runPage({
      page: 'render/page.html',
      params,
      handlers: {
        '/frame': async (body) => {
          if (body.length !== W * H * 4) throw new Error(`bad frame size ${body.length}`);
          got++;
          if (!enc.stdin.write(body)) await once(enc.stdin, 'drain');
        },
      },
    });
  } finally {
    enc.stdin.end();
  }
  const [code] = await encDone;
  if (code !== 0) throw new Error('ffmpeg failed: ' + encErr.slice(-1500));

  // ---- checks and extras ----
  const probe = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt,sample_rate,channels', '-of', 'json', mp4], { encoding: 'utf8' })
  );
  const dur = parseFloat(probe.format.duration);
  ff(['-i', mp4, '-vf', `fps=${(16 / dur).toFixed(4)},scale=270:-2,tile=8x2`, '-frames:v', '1', '-q:v', '3', path.join(dir, 'sheet.jpg')]);

  const meta = {
    night: N,
    level: levels[N - 1].slug,
    name: levels[N - 1].name,
    file: path.relative(ROOT, mp4),
    width: W,
    height: H,
    fps: tl.fps,
    frames: got,
    seconds: +dur.toFixed(2),
    megabytes: +(parseInt(probe.format.size, 10) / 1e6).toFixed(1),
    loudness: { lufs: loud.I, truePeakDb: loud.peak, range: loud.lra, gainAppliedDb: +gain.toFixed(1) },
    stems: report,
    marks: tl.marks,
    renderSeconds: +((Date.now() - t0) / 1000).toFixed(1),
    drawFps: page ? +((got / page.ms) * 1000).toFixed(1) : null,
    streams: probe.streams,
  };

  if (!partial && !a.preview) {
    // a clean still of tonight's level (no captions) for the README gallery
    const hold = N === 1 ? 10.5 : tl.marks.hold + 2;
    const r = await renderStills({ shots: [{ d: N - 0.001, t: hold, name: 'poster' }], night: N, out: path.relative(ROOT, dir), fixtures: !!a.fixtures });
    ff(['-i', r.files[0], '-q:v', '2', path.join(dir, 'poster.jpg')]);
    if (!a.fixtures) {
      fs.mkdirSync(path.join(ROOT, 'posters'), { recursive: true });
      ff(['-i', r.files[0], '-vf', 'scale=540:-2', '-q:v', '4', path.join(ROOT, 'posters', `${tag}.jpg`)]);
      const yt = path.join(dir, 'youtube.md');
      if (!fs.existsSync(yt) || a['fresh-copy']) fs.writeFileSync(yt, youtubeCopy(levels[N - 1], N));
    }
    fs.rmSync(r.files[0], { force: true });
  }
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));

  const problems = [];
  if (got !== (partial ? got : tl.frames)) problems.push(`expected ${tl.frames} frames, got ${got}`);
  if (!partial && Math.abs(dur - tl.duration) > 0.08) problems.push(`duration ${dur} differs from storyboard ${tl.duration}`);
  if (!partial && !(loud.I > TARGET_LUFS - 1.5 && loud.I < TARGET_LUFS + 1)) problems.push(`loudness ${loud.I} LUFS is off target ${TARGET_LUFS}`);
  if (!partial && loud.peak > -0.5) problems.push(`true peak ${loud.peak} dBFS is too hot`);
  if (!partial && dur > 59) problems.push(`video is ${dur}s; Shorts should stay under 60`);
  console.log(JSON.stringify({ ok: problems.length === 0, problems, ...meta, streams: undefined, stems: report }, null, 1));
  if (problems.length) process.exit(1);
}

main().catch((e) => {
  console.error(e.stack || String(e));
  process.exit(1);
});
