// Semua suara disintesis dengan Web Audio: tanpa file audio, tetap jalan offline.

let ctx = null;
let master = null;
let crowdGain = null;
let enabled = true;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  return ctx;
}

export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

export function setEnabled(v) {
  enabled = v;
  if (master) master.gain.setTargetAtTime(v ? 0.8 : 0, ctx.currentTime, 0.05);
}
export function isEnabled() { return enabled; }

function tone(freq, dur, { type = 'sine', vol = 0.3, when = 0, slide = 0 } = {}) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf = null;
function noise() {
  const c = ensure();
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function burst(dur, { freq = 1200, q = 1, vol = 0.3, when = 0, type = 'bandpass' } = {}) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime + when;
  const s = c.createBufferSource();
  s.buffer = noise();
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + dur + 0.02);
}

/** Bunyi kentongan kayu untuk hitung mundur. */
export function kentongan(final = false) {
  tone(final ? 980 : 720, 0.22, { type: 'triangle', vol: 0.5 });
  tone(final ? 1960 : 1440, 0.08, { type: 'sine', vol: 0.15 });
  burst(0.05, { freq: 2500, q: 2, vol: 0.25 });
  if (final) { tone(980, 0.3, { type: 'triangle', vol: 0.4, when: 0.14 }); }
}

export function correct(combo = 0) {
  const base = 660 + Math.min(combo, 6) * 40;
  tone(base, 0.12, { type: 'triangle', vol: 0.3 });
  tone(base * 1.5, 0.2, { type: 'triangle', vol: 0.25, when: 0.08 });
  burst(0.25, { freq: 900, q: 0.7, vol: 0.12, when: 0.05, type: 'lowpass' });
}

export function wrong() {
  tone(220, 0.28, { type: 'sawtooth', vol: 0.16, slide: -90 });
  burst(0.35, { freq: 500, q: 0.6, vol: 0.2, type: 'lowpass' });
}

export function tap() { tone(1200, 0.04, { type: 'sine', vol: 0.08 }); }

export function finish(place) {
  const notes = place === 1 ? [523, 659, 784, 1047] : [523, 659, 784];
  notes.forEach((n, i) => tone(n, 0.3, { type: 'triangle', vol: 0.3, when: i * 0.11 }));
  cheer(1.6, 0.35);
}

/** Sorakan penonton singkat. */
export function cheer(dur = 1.2, vol = 0.25) {
  burst(dur, { freq: 1100, q: 0.4, vol, type: 'bandpass' });
  burst(dur * 0.8, { freq: 2600, q: 0.8, vol: vol * 0.4, when: 0.1 });
}

/** Riuh penonton terus-menerus; level 0..1 mengikuti suasana balapan. */
export function startCrowd() {
  const c = ensure();
  if (!c || crowdGain) return;
  const s = c.createBufferSource();
  s.buffer = noise();
  s.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 900;
  f.Q.value = 0.5;
  crowdGain = c.createGain();
  crowdGain.gain.value = 0.0001;
  s.connect(f).connect(crowdGain).connect(master);
  s.start();
}

export function crowdLevel(level) {
  if (!crowdGain) return;
  crowdGain.gain.setTargetAtTime(0.02 + level * 0.12, ctx.currentTime, 0.4);
}
