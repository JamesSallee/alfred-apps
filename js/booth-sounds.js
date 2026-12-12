// The Recording Booth's house pads: twelve sounds made in the page with Web Audio, so there are no sound files and
// nothing to license. Each recipe plays into `out` from time `t` and returns how long it lasts, in seconds.
// James's own clips are handled in js/booth-board.js; this file only makes noises.
//
//   import { HOUSE } from "./js/booth-sounds.js";
//   const secs = HOUSE.find((p) => p.id === "gong").play(audioContext, someGainNode, audioContext.currentTime);

const noiseBufs = new WeakMap();
/** Two seconds of white noise, made once per audio context. */
function noiseBuf(ac) {
  let b = noiseBufs.get(ac);
  if (!b) {
    b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(ac, b);
  }
  return b;
}

const Q = 0.0001; // "silence" for exponential ramps, which can't reach zero

/** A pitched note. f can glide to f2; vib adds a wobble ({ rate, depth } in Hz). */
function tone(ac, out, { type = "sine", f, f2, glide, t, a = 0.005, d, vol, hold = 0, vib, filter }) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (glide ?? a + hold + d));
  if (vib) {
    const l = ac.createOscillator(), lg = ac.createGain();
    l.frequency.value = vib.rate; lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(vib.depth, t + (vib.after ?? 0) + 0.15);
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + a + hold + d + 0.05);
  }
  g.gain.setValueAtTime(Q, t);
  g.gain.exponentialRampToValueAtTime(vol, t + a);
  if (hold) g.gain.setValueAtTime(vol, t + a + hold);
  g.gain.exponentialRampToValueAtTime(Q, t + a + hold + d);
  let head = o;
  if (filter) { const fl = ac.createBiquadFilter(); fl.type = filter.type || "lowpass"; fl.frequency.value = filter.f; fl.Q.value = filter.q ?? 0.7; head = o.connect(fl); }
  head.connect(g).connect(out);
  o.start(t); o.stop(t + a + hold + d + 0.05);
}

/** A burst of filtered noise. sweep is a list of [seconds after t, frequency] for the filter. */
function noise(ac, out, { t, a = 0.002, d, vol, type = "bandpass", f, q = 1, sweep, hold = 0 }) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf(ac);
  s.loop = true;
  fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  for (const [dt, fx] of sweep || []) fl.frequency.exponentialRampToValueAtTime(fx, t + dt);
  g.gain.setValueAtTime(Q, t);
  g.gain.exponentialRampToValueAtTime(vol, t + a);
  if (hold) g.gain.setValueAtTime(vol, t + a + hold);
  g.gain.exponentialRampToValueAtTime(Q, t + a + hold + d);
  s.connect(fl).connect(g).connect(out);
  s.start(t, Math.random()); s.stop(t + a + hold + d + 0.05);
}

/** A bell: a few inharmonic partials, the high ones dying first. */
function bell(ac, out, f, t, len, vol, parts = [1, 2.76, 5.4, 8.93]) {
  parts.forEach((m, i) => tone(ac, out, { f: f * m, t, a: 0.002, d: len / (1 + i * 0.8), vol: vol / (1 + i * 1.6) }));
}

/** A brassy note: two detuned saws through a filter that opens as the note speaks. */
function brass(ac, out, f, t, len, vol, vib) {
  const fl = ac.createBiquadFilter(), g = ac.createGain();
  fl.type = "lowpass"; fl.Q.value = 2;
  fl.frequency.setValueAtTime(f * 1.5, t);
  fl.frequency.exponentialRampToValueAtTime(f * 7, t + 0.06);
  fl.frequency.exponentialRampToValueAtTime(f * 4, t + Math.max(0.1, len * 0.6));
  g.gain.setValueAtTime(Q, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
  g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.04, len - 0.12));
  g.gain.exponentialRampToValueAtTime(Q, t + len);
  fl.connect(g).connect(out);
  for (const cents of [-7, 7]) {
    const o = ac.createOscillator();
    o.type = "sawtooth"; o.frequency.value = f; o.detune.value = cents;
    if (vib) {
      const l = ac.createOscillator(), lg = ac.createGain();
      l.frequency.value = vib.rate; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib.depth, t + len * 0.5);
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + len + 0.05);
    }
    o.connect(fl); o.start(t); o.stop(t + len + 0.05);
  }
}

const snare = (ac, out, t, vol) => {
  noise(ac, out, { t, d: 0.13, vol, f: 1900, q: 0.8 });
  tone(ac, out, { type: "triangle", f: 240, f2: 160, t, d: 0.08, vol: vol * 0.6 });
};
const tom = (ac, out, t, f, vol) => tone(ac, out, { f, f2: f * 0.55, t, a: 0.003, d: 0.32, vol });
const cymbal = (ac, out, t, len, vol) => {
  noise(ac, out, { t, d: len, vol, type: "highpass", f: 6500, q: 0.5 });
  noise(ac, out, { t, d: len * 0.6, vol: vol * 0.6, f: 10000, q: 1.5 });
};

/** The house pads, in board order. colour is one of the pad colours in js/booth-board.js. */
export const HOUSE = [
  { id: "rimshot", name: "Ba-dum-tss", colour: "rust", play(ac, out, t) {
    snare(ac, out, t, 0.35); tom(ac, out, t, 210, 0.5);
    tom(ac, out, t + 0.17, 130, 0.6);
    cymbal(ac, out, t + 0.4, 1.4, 0.3);
    return 1.9;
  } },
  { id: "applause", name: "Applause", colour: "brass", play(ac, out, t) {
    const len = 3.2;
    for (let i = 0; i < 170; i++) {
      const at = t + len * 0.85 * Math.pow(Math.random(), 1.3);
      noise(ac, out, { t: at, d: 0.025 + Math.random() * 0.04, vol: 0.3 + Math.random() * 0.4, f: 900 + Math.random() * 1700, q: 1.1 });
    }
    noise(ac, out, { t, a: 0.3, hold: 1.6, d: 1.2, vol: 0.12, type: "lowpass", f: 2500 });
    return len;
  } },
  { id: "tada", name: "Ta-da!", colour: "green", play(ac, out, t) {
    for (const f of [392, 493.9, 587.3]) brass(ac, out, f, t, 0.13, 0.07);
    for (const f of [523.3, 659.3, 784, 1046.5]) brass(ac, out, f, t + 0.17, 1.4, 0.06, { rate: 5.5, depth: f * 0.008 });
    return 1.65;
  } },
  { id: "trombone", name: "Sad trombone", colour: "plum", play(ac, out, t) {
    const notes = [293.7, 277.2, 261.6];
    notes.forEach((f, i) => brass(ac, out, f / 2, t + i * 0.48, 0.44, 0.16));
    brass(ac, out, 246.9 / 2, t + 1.44, 1.5, 0.16, { rate: 5, depth: 4 });
    return 3;
  } },
  { id: "drumroll", name: "Drumroll", colour: "navy", play(ac, out, t) {
    const len = 2.3, n = Math.round(len * 24);
    for (let i = 0; i < n; i++) snare(ac, out, t + i / 24 + Math.random() * 0.006, 0.05 + 0.25 * (i / n) ** 1.5);
    tom(ac, out, t + len, 90, 0.55); cymbal(ac, out, t + len, 2, 0.3);
    return len + 2;
  } },
  { id: "gong", name: "Gong", colour: "brass", play(ac, out, t) {
    tone(ac, out, { f: 62, f2: 45, t, a: 0.004, d: 0.5, vol: 0.5 });
    [1, 1.52, 2.04, 2.63, 3.21, 4.17, 5.4].forEach((m, i) => {
      for (const beat of [0, 0.7]) tone(ac, out, { f: 98 * m + beat, t, a: 0.02 + i * 0.03, d: 5 / (1 + i * 0.35), vol: 0.13 / (1 + i * 0.5) });
    });
    noise(ac, out, { t, d: 0.4, vol: 0.12, f: 400, q: 0.6 });
    return 5;
  } },
  { id: "correct", name: "Correct!", colour: "green", play(ac, out, t) {
    [1046.5, 1318.5, 1568].forEach((f, i) => bell(ac, out, f, t + i * 0.12, 1.1, 0.16));
    return 1.4;
  } },
  { id: "wrong", name: "Wrong", colour: "rust", play(ac, out, t) {
    tone(ac, out, { type: "square", f: 116, t, a: 0.01, hold: 0.75, d: 0.08, vol: 0.12, filter: { f: 1400 } });
    tone(ac, out, { type: "sawtooth", f: 122, t, a: 0.01, hold: 0.75, d: 0.08, vol: 0.1, filter: { f: 1400 } });
    return 0.9;
  } },
  { id: "crickets", name: "Crickets", colour: "teal", play(ac, out, t) {
    const chirp = (at, f, vol) => { for (let p = 0; p < 3; p++) tone(ac, out, { f, t: at + p * 0.055, a: 0.006, hold: 0.025, d: 0.02, vol }); };
    for (let k = 0; k < 6; k++) { chirp(t + k * 0.55, 4400, 0.16); if (k % 2) chirp(t + k * 0.55 + 0.27, 4950, 0.08); }
    return 3.4;
  } },
  { id: "whoosh", name: "Whoosh", colour: "navy", play(ac, out, t) {
    noise(ac, out, { t, a: 0.45, d: 0.55, vol: 0.75, f: 300, q: 0.9, sweep: [[0.45, 2800], [1, 500]] });
    return 1.05;
  } },
  { id: "scratch", name: "Record scratch", colour: "plum", play(ac, out, t) {
    const sweep = [[0.07, 2600], [0.16, 450], [0.25, 2000], [0.42, 300]];
    noise(ac, out, { t, a: 0.01, hold: 0.3, d: 0.12, vol: 0.75, f: 600, q: 2.5, sweep });
    tone(ac, out, { type: "sawtooth", f: 140, t, a: 0.01, hold: 0.3, d: 0.12, vol: 0.06, filter: { f: 1800 } });
    return 0.5;
  } },
  { id: "boing", name: "Boing", colour: "teal", play(ac, out, t) {
    tone(ac, out, { type: "triangle", f: 150, f2: 520, glide: 0.07, t, a: 0.005, d: 0.8, vol: 0.6, vib: { rate: 16, depth: 45 } });
    return 0.85;
  } },
];
