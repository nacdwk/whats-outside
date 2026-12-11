// The soundtrack, synthesised from nothing. No samples, no libraries.
//
// Musical plan (the same every night, so the series has a sound):
//   - a D drone under everything: open fifths, no third, so nothing can clash
//   - every level owns one note of D major pentatonic. Flying out through the
//     levels plays them in order: a melody one note longer every night
//   - an endlessly falling Shepard tone tied to the zoom. It lands back in tune
//     exactly when a level is centred
//   - the reveal blooms into D major
//   - the outro moves to A, the dominant, and tonight's note rings alone over
//     it: a question. The next video opens on D and answers it.

import fs from 'node:fs';

export const SR = 48000;
const TAU = Math.PI * 2;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const dB = (x) => 20 * Math.log10(Math.max(1e-9, x));

function noiseSrc(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}
function randSrc(seed) {
  const n = noiseSrc(seed);
  return () => n() * 0.5 + 0.5;
}
const panGains = (p) => {
  const a = ((clamp(p, -1, 1) + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
};

class Stem {
  constructor(n) {
    this.L = new Float32Array(n);
    this.R = new Float32Array(n);
    this.sendL = new Float32Array(n);
    this.sendR = new Float32Array(n);
  }
  add(i, l, r, send = 0) {
    if (i < 0 || i >= this.L.length) return;
    this.L[i] += l;
    this.R[i] += r;
    if (send) {
      this.sendL[i] += l * send;
      this.sendR[i] += r * send;
    }
  }
  rms() {
    let s = 0;
    for (let i = 0; i < this.L.length; i++) s += this.L[i] * this.L[i] + this.R[i] * this.R[i];
    return Math.sqrt(s / (2 * this.L.length));
  }
  peak() {
    let p = 0;
    for (let i = 0; i < this.L.length; i++) p = Math.max(p, Math.abs(this.L[i]), Math.abs(this.R[i]));
    return p;
  }
}

// ---- voices ------------------------------------------------------------

// music-box / kalimba pluck
function pluck(st, t0, midi, gain, pan = 0, send = 0.4) {
  const f = hz(midi);
  const [gl, gr] = panGains(pan);
  const n0 = Math.floor(t0 * SR);
  const kf = Math.pow(clamp(520 / f, 0.45, 1.8), 0.4);
  const parts = [
    [1, 1.0, 1.35 * kf],
    [2, 0.28, 0.7 * kf],
    [3, 0.1, 0.4 * kf],
    [4.02, 0.04, 0.22 * kf],
    [0.5, 0.1, 1.2 * kf],
  ];
  const n = Math.floor(3.4 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const att = t < 0.004 ? 0.5 - 0.5 * Math.cos((Math.PI * t) / 0.004) : 1;
    let s = 0;
    for (const [ratio, amp, tau] of parts) s += amp * Math.exp(-t / tau) * Math.sin(TAU * f * ratio * t);
    s *= att * gain * 0.42;
    st.add(n0 + i, s * gl, s * gr, send);
  }
}

// lub-dub
function heartbeat(st, t0, gain) {
  const thump = (start, g, f0) => {
    const n0 = Math.floor(start * SR);
    const n = Math.floor(0.42 * SR);
    let ph = 0;
    const nz = noiseSrc(4242 + n0);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = f0 + 30 * Math.exp(-t / 0.045);
      ph += (TAU * f) / SR;
      const env = (1 - Math.exp(-t / 0.004)) * Math.exp(-t / 0.13);
      lp += 0.06 * (nz() - lp);
      const s = (Math.sin(ph) + 0.42 * Math.sin(2 * ph) * Math.exp(-t / 0.07) + 0.16 * Math.sin(3 * ph) * Math.exp(-t / 0.05)) * env + lp * 1.4 * Math.exp(-t / 0.014);
      st.add(n0 + i, s * g * 0.5, s * g * 0.5, 0.06);
    }
  };
  thump(t0, gain, 52);
  thump(t0 + 0.25, gain * 0.55, 62);
}

// a match catching
function ignite(st, t0) {
  const n0 = Math.floor(t0 * SR);
  const n = Math.floor(1.25 * SR);
  const nz = noiseSrc(77);
  const nz2 = noiseSrc(78);
  let low = 0;
  let band = 0;
  let hp = 0;
  let hpPrev = 0;
  const rnd = randSrc(31);
  const crackles = Array.from({ length: 18 }, () => ({ t: 0.06 + rnd() * 1.05, g: 0.08 + rnd() * 0.3, len: 0.001 + rnd() * 0.003 }));
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const x = nz();
    // rising band-pass "fwip"
    const fc = 500 + 6500 * clamp(t / 0.22);
    const f = 2 * Math.sin((Math.PI * Math.min(fc, 7500)) / SR);
    low += f * band;
    const high = x - low - 0.55 * band;
    band += f * high;
    const fw = band * (1 - Math.exp(-t / 0.006)) * Math.exp(-t / 0.09) * 0.55;
    // hiss
    const y = nz2();
    hp = 0.86 * (hp + y - hpPrev);
    hpPrev = y;
    const hiss = hp * (1 - Math.exp(-t / 0.02)) * Math.exp(-t / 0.3) * 0.2;
    let cr = 0;
    for (const c of crackles) {
      const dt = t - c.t;
      if (dt >= 0 && dt < 0.02) cr += hp * c.g * Math.exp(-dt / c.len) * 2.2;
    }
    const s = (fw + hiss + cr) * 0.34;
    const p = 0.15 * Math.sin(t * 7);
    st.add(n0 + i, s * (1 - p), s * (1 + p), 0.25);
  }
}

// sustained chord tone with slow attack and release
function swell(st, t0, f, gain, { attack = 0.4, hold = 1.2, release = 3.0, pan = 0, send = 0.5 } = {}) {
  const n0 = Math.floor(t0 * SR);
  const n = Math.floor((attack + hold + release) * SR);
  const [gl, gr] = panGains(pan);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env;
    if (t < attack) env = 0.5 - 0.5 * Math.cos((Math.PI * t) / attack);
    else if (t < attack + hold) env = 1;
    else env = Math.exp(-(t - attack - hold) / (release * 0.33));
    const trem = 0.88 + 0.12 * Math.sin(TAU * 0.9 * t + f);
    const a = Math.sin(TAU * f * t);
    const b = Math.sin(TAU * f * 1.0035 * t + 1.3);
    const c = 0.16 * Math.sin(TAU * 2 * f * t + 0.4);
    const l = (a + 0.35 * b + c) * env * trem * gain;
    const r = (b + 0.35 * a + c) * env * trem * gain;
    st.add(n0 + i, l * gl * 1.2, r * gr * 1.2, send);
  }
}

function subDrop(st, t0, gain) {
  const n0 = Math.floor(t0 * SR);
  const n = Math.floor(1.1 * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 41 + 46 * Math.exp(-t / 0.16);
    ph += (TAU * f) / SR;
    const env = (1 - Math.exp(-t / 0.01)) * Math.exp(-t / 0.32);
    const s = (Math.sin(ph) + 0.3 * Math.sin(2 * ph) * Math.exp(-t / 0.2)) * env * gain;
    st.add(n0 + i, s, s, 0);
  }
}

function riser(st, t0, dur) {
  const n0 = Math.floor(t0 * SR);
  const n = Math.floor(dur * SR);
  const nzL = noiseSrc(901);
  const nzR = noiseSrc(902);
  let lL = 0;
  let bL = 0;
  let lR = 0;
  let bR = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const fc = 180 * Math.pow(30, u); // 180 Hz -> 5.4 kHz
    const f = 2 * Math.sin((Math.PI * Math.min(fc, 7000)) / SR);
    const q = 0.7;
    lL += f * bL;
    bL += f * (nzL() - lL - q * bL);
    lR += f * bR;
    bR += f * (nzR() - lR - q * bR);
    // swell, then cut just before the downbeat
    const tail = clamp((1 - u) / 0.02);
    const g = Math.pow(u, 2.2) * 0.2 * tail;
    st.add(n0 + i, bL * g, bR * g, 0.3);
  }
}

// ---- continuous layers -------------------------------------------------

function drone(st, tl, askAt) {
  const n = st.L.length;
  const voice = (f, g, rate, ph) => ({ f, g, rate, ph, p1: 0, p2: ph });
  // Weighted towards the mids so it survives a phone speaker.
  const dVoices = [
    voice(hz(38), 0.2, 0.05, 0.3), // D2
    voice(hz(50), 0.7, 0.083, 1.1), // D3
    voice(hz(57), 0.8, 0.061, 2.2), // A3
    voice(hz(62), 0.62, 0.11, 0.7), // D4
    voice(hz(69), 0.3, 0.13, 1.9), // A4
    voice(hz(74), 0.1, 0.09, 2.9), // D5
  ];
  const aVoices = [
    voice(hz(45), 0.3, 0.06, 0.2), // A2
    voice(hz(52), 0.75, 0.09, 1.5), // E3
    voice(hz(57), 0.8, 0.07, 2.6), // A3
    voice(hz(59), 0.5, 0.12, 0.9), // B3
    voice(hz(64), 0.5, 0.1, 2.0), // E4
    voice(hz(69), 0.2, 0.08, 0.4), // A4
  ];
  const end = tl.duration;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const fadeIn = clamp((t - 0.25) / 2.2);
    const fadeOut = clamp((end - t) / 0.7);
    const master = fadeIn * fadeIn * fadeOut * 0.05;
    const toA = askAt == null ? 0 : clamp((t - askAt) / 1.1);
    const mixA = toA * toA * (3 - 2 * toA);
    let l = 0;
    let r = 0;
    const run = (vs, g) => {
      if (g < 0.001) return;
      for (const v of vs) {
        const lfo = 0.72 + 0.28 * Math.sin(TAU * v.rate * t + v.ph);
        const a = Math.sin(TAU * v.f * t);
        const b = Math.sin(TAU * v.f * 1.0028 * t + v.ph);
        const c = 0.2 * Math.sin(TAU * 2 * v.f * t + v.ph * 2) + 0.07 * Math.sin(TAU * 3 * v.f * t + v.ph);
        l += (a + 0.3 * b + c) * v.g * lfo * g;
        r += (b + 0.3 * a + c) * v.g * lfo * g;
      }
    };
    run(dVoices, 1 - 0.8 * mixA);
    run(aVoices, mixA);
    st.add(i, l * master, r * master, 0.25);
  }
}

// Shepard tone: octave-spaced partials under a fixed bell, all sliding down one
// octave per level. At whole-number depths every partial is a D.
function shepard(st, tl) {
  const n = st.L.length;
  const M = 8;
  const base = hz(26); // D1
  const phases = new Float64Array(M);
  let speed = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const d = tl.depthAt(t);
    if (i % 64 === 0) speed = tl.speedAt(t);
    const g = (0.008 + 0.075 * Math.pow(clamp(speed / 2.5), 0.8)) * clamp(t / 0.6) * clamp((tl.duration - t) / 0.5);
    let s = 0;
    for (let m = 0; m < M; m++) {
      let p = (m - d) % M;
      if (p < 0) p += M;
      const f = base * Math.pow(2, p);
      phases[m] += (TAU * f) / SR;
      if (phases[m] > TAU) phases[m] -= TAU;
      const w = Math.sin((Math.PI * p) / M);
      s += Math.sin(phases[m]) * w * w * w * w;
    }
    s *= g;
    st.add(i, s, s, 0.2);
  }
}

function whoosh(st, tl) {
  const n = st.L.length;
  const nzL = noiseSrc(11);
  const nzR = noiseSrc(12);
  let lL = 0;
  let bL = 0;
  let lR = 0;
  let bR = 0;
  let speed = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (i % 64 === 0) speed = tl.speedAt(t);
    const v = clamp(speed / 6);
    const g = 0.3 * Math.pow(clamp(speed / 3), 1.15);
    if (g < 0.0005) {
      nzL();
      nzR();
      continue;
    }
    const fc = 260 + 3000 * Math.pow(v, 0.7);
    const f = 2 * Math.sin((Math.PI * fc) / SR);
    const q = 0.9;
    lL += f * bL;
    bL += f * (nzL() - lL - q * bL);
    lR += f * bR;
    bR += f * (nzR() - lR - q * bR);
    st.add(i, bL * g, bR * g, 0.15);
  }
}

// ---- reverb (Freeverb-style) -------------------------------------------

function reverb(inL, inR, room = 0.88, damp = 0.28) {
  const n = inL.length;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  const scale = SR / 44100;
  const combT = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const apT = [556, 441, 341, 225];
  const mk = (spread) => ({
    combs: combT.map((d) => ({ buf: new Float32Array(Math.round((d + spread) * scale)), i: 0, store: 0 })),
    aps: apT.map((d) => ({ buf: new Float32Array(Math.round((d + spread) * scale)), i: 0 })),
  });
  const run = (bank, out) => {
    for (let k = 0; k < n; k++) {
      const x = (inL[k] + inR[k]) * 0.015;
      let y = 0;
      for (const c of bank.combs) {
        const o = c.buf[c.i];
        c.store = o * (1 - damp) + c.store * damp;
        c.buf[c.i] = x + c.store * room;
        if (++c.i >= c.buf.length) c.i = 0;
        y += o;
      }
      for (const a of bank.aps) {
        const b = a.buf[a.i];
        const o = -y + b;
        a.buf[a.i] = y + b * 0.5;
        if (++a.i >= a.buf.length) a.i = 0;
        y = o;
      }
      out[k] = y;
    }
  };
  run(mk(0), outL);
  run(mk(23), outR);
  return [outL, outR];
}

// ---- the whole mix -----------------------------------------------------

export function synthesize(tl) {
  const n = Math.ceil(tl.duration * SR);
  const stems = {};
  const stem = (name) => (stems[name] ||= new Stem(n));
  const rnd = randSrc(2026);

  const ask = tl.events.find((e) => e.type === 'ask');
  drone(stem('drone'), tl, ask ? ask.t : null);
  shepard(stem('shepard'), tl);
  whoosh(stem('whoosh'), tl);

  let alt = 1;
  for (const e of tl.events) {
    if (e.type === 'ignite') ignite(stem('ignite'), e.t);
    else if (e.type === 'beat') heartbeat(stem('heart'), e.t, 0.5 * e.gain);
    else if (e.type === 'note') {
      alt = -alt;
      pluck(stem('melody'), e.t, e.midi, e.gain, e.solo ? 0 : alt * 0.28, e.solo ? 0.6 : 0.4);
      if (e.solo) pluck(stem('melody'), e.t, e.midi + 12, e.gain * 0.22, 0, 0.6);
    } else if (e.type === 'riser') riser(stem('riser'), e.t, e.dur);
    else if (e.type === 'bloom') {
      const g = 0.055 * (e.gain ?? 1);
      const st = stem('bloom');
      // D major add9, spread wide
      swell(st, e.t, hz(66), g, { pan: -0.5 }); // F#4
      swell(st, e.t, hz(69), g * 0.9, { pan: 0.5 }); // A4
      swell(st, e.t, hz(74), g * 0.8, { pan: -0.2 }); // D5
      swell(st, e.t, hz(76), g * 0.55, { pan: 0.3, attack: 0.7 }); // E5
      swell(st, e.t, hz(50), g * 1.0, { pan: 0, attack: 0.25 }); // D3
      subDrop(stem('sub'), e.t, 0.3 * (e.gain ?? 1));
      const twinkle = [86, 90, 93, 88, 95, 98, 93];
      twinkle.forEach((m, j) => {
        pluck(stem('twinkle'), e.t + 0.08 + j * 0.085 + rnd() * 0.03, m, 0.2 * (e.gain ?? 1), rnd() * 1.6 - 0.8, 0.6);
      });
    }
  }

  // sum, with reverb on the sends
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const sL = new Float32Array(n);
  const sR = new Float32Array(n);
  const report = {};
  for (const [name, st] of Object.entries(stems)) {
    report[name] = { rms: +dB(st.rms()).toFixed(1), peak: +dB(st.peak()).toFixed(1) };
    for (let i = 0; i < n; i++) {
      L[i] += st.L[i];
      R[i] += st.R[i];
      sL[i] += st.sendL[i];
      sR[i] += st.sendR[i];
    }
  }
  const [wL, wR] = reverb(sL, sR);
  const WET = 2.4;
  let dcL = 0;
  let dcR = 0;
  let pL = 0;
  let pR = 0;
  for (let i = 0; i < n; i++) {
    const l = L[i] + wL[i] * WET;
    const r = R[i] + wR[i] * WET;
    // DC blocker
    dcL = l - pL + 0.9985 * dcL;
    pL = l;
    dcR = r - pR + 0.9985 * dcR;
    pR = r;
    const t = i / SR;
    const fade = clamp(t / 0.01) * clamp((tl.duration - t) / 0.35);
    L[i] = dcL * fade;
    R[i] = dcR * fade;
  }
  return { L, R, report };
}

// Scale to a target, then round off anything that would clip.
export function applyGain(L, R, gainDb, ceiling = 0.75) {
  const g = Math.pow(10, gainDb / 20);
  const knee = ceiling * 0.78;
  const span = ceiling - knee;
  const lim = (x) => {
    const a = Math.abs(x);
    if (a <= knee) return x;
    return Math.sign(x) * (knee + span * Math.tanh((a - knee) / span));
  };
  for (let i = 0; i < L.length; i++) {
    L[i] = lim(L[i] * g);
    R[i] = lim(R[i] * g);
  }
}

export function writeWav(file, L, R) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}
