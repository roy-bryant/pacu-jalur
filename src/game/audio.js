// Semua suara disintesis dengan Web Audio: tanpa file audio, tetap jalan offline.

let ctx = null;
let master = null;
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

/** Gulungan bedug/tambur sebelum nama juara diumumkan. */
export function drumroll(dur = 1.6) {
  const n = Math.round(dur * 18);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    burst(0.07, { freq: 160 + k * 120, q: 0.9, vol: 0.12 + k * 0.22, when: i / 18, type: 'lowpass' });
  }
  tone(70, 0.5, { type: 'sine', vol: 0.5, when: dur, slide: -30 });
}

/** Fanfare kemenangan: melodi tiup naik lalu akor panjang. */
export function fanfare() {
  const mel = [[523, 0], [523, 0.14], [523, 0.28], [698, 0.42], [880, 0.78], [784, 1.0], [1047, 1.22]];
  mel.forEach(([f, w], i) => {
    const d = i === mel.length - 1 ? 1.4 : 0.22;
    tone(f, d, { type: 'sawtooth', vol: 0.09, when: w });
    tone(f, d, { type: 'triangle', vol: 0.22, when: w });
  });
  [523, 659, 784].forEach((f) => tone(f, 1.5, { type: 'triangle', vol: 0.12, when: 1.22 }));
  burst(1.2, { freq: 5000, q: 0.5, vol: 0.05, when: 1.22, type: 'highpass' });
  cheer(3, 0.4);
}

/** Dentum kembang api di kejauhan. */
let lastBoom = 0;
export function firework() {
  const c = ensure();
  if (!c || c.currentTime - lastBoom < 0.18) return;
  lastBoom = c.currentTime;
  const v = 0.12 + Math.random() * 0.1;
  burst(0.6, { freq: 180, q: 0.7, vol: v * 2, type: 'lowpass' });
  for (let i = 0; i < 6; i++) burst(0.05, { freq: 3000 + Math.random() * 3000, q: 3, vol: v * 0.5, when: 0.25 + Math.random() * 0.6 });
}

/** Denting naik saat kartu podium muncul. */
export function reveal(step = 0) {
  tone(392 * Math.pow(1.26, step), 0.3, { type: 'triangle', vol: 0.28 });
  burst(0.12, { freq: 2400, q: 1.5, vol: 0.12 });
}

/* ---------------- penonton ---------------- */
// Riuh dasar + kejadian acak: tepuk tangan berirama, siulan, sorak "hore", gendang, dan teriakan.
// Gaya: 'meriah' (semua), 'tenang' (riuh pelan + tepuk), 'gendang' (irama gendang dan tepuk menonjol).

let crowdBus = null;
let murmurGain = null;
let crowdTimer = 0;
let crowdLvl = 0.3;
let crowdStyle = 'meriah';
let busyUntil = { clap: 0, drum: 0, chant: 0 };

export function setCrowdStyle(style) { crowdStyle = style; }

function bandNoise(t, dur, { freq, q = 1, vol, attack = 0.01, type = 'bandpass', dest = crowdBus || master, sweep = 0 }) {
  const c = ctx;
  const s = c.createBufferSource();
  s.buffer = noise();
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.linearRampToValueAtTime(freq + sweep, t + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.05);
}

function crowdTone(t, freq, dur, { type = 'sine', vol = 0.1, slide = 0, vib = 0 } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
  if (vib) {
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = 7 + Math.random() * 3;
    lg.gain.value = vib;
    l.connect(lg).connect(o.frequency);
    l.start(t); l.stop(t + dur + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(crowdBus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Tepuk tangan serempak: beberapa ketukan berirama, sedikit tidak rapi seperti manusia. */
function clapTrain(t, beats, tempo, vol) {
  for (let i = 0; i < beats; i++) {
    const tt = t + i / tempo + (Math.random() - 0.5) * 0.03;
    for (let k = 0; k < 3; k++) bandNoise(tt + Math.random() * 0.025, 0.07, { freq: 1500 + Math.random() * 900, q: 1.2, vol: vol * (0.6 + Math.random() * 0.4), attack: 0.003 });
  }
}

/** Gendang: dum - dum-dum - tak, berulang beberapa birama. */
function drumBars(t, bars, vol) {
  const beat = 0.36;
  const pattern = [[0, 'dum'], [1, 'tak'], [1.5, 'dum'], [2, 'dum'], [3, 'tak']];
  for (let b = 0; b < bars; b++) {
    pattern.forEach(([p, kind]) => {
      const tt = t + (b * 4 + p) * beat;
      if (kind === 'dum') crowdTone(tt, 95, 0.32, { vol: vol, slide: -40 });
      else bandNoise(tt, 0.09, { freq: 900, q: 2, vol: vol * 0.7, attack: 0.002 });
    });
  }
  return bars * 4 * beat;
}

/** Sorak "hoo-re": dua ombak suara manusia (noise berformant). */
function chant(t, vol) {
  [0, 0.55].forEach((d, i) => {
    bandNoise(t + d, 0.5, { freq: i ? 950 : 650, q: 3, vol, attack: 0.12 });
    bandNoise(t + d, 0.5, { freq: i ? 2300 : 1100, q: 4, vol: vol * 0.5, attack: 0.12 });
  });
}

function whistle(t, vol) {
  const f = 1900 + Math.random() * 700;
  if (Math.random() < 0.5) crowdTone(t, f, 0.5, { vol, slide: 500, vib: 30 });
  else { crowdTone(t, f, 0.16, { vol }); crowdTone(t + 0.22, f * 1.12, 0.38, { vol, slide: -200 }); }
}

function yell(t, vol) {
  bandNoise(t, 0.7 + Math.random() * 0.5, { freq: 700 + Math.random() * 500, q: 5, vol, attack: 0.05, sweep: 300 });
}

function crowdTick() {
  if (!ctx || !crowdBus || !enabled) return;
  const t = ctx.currentTime + 0.05;
  const lvl = crowdLvl;
  const r = () => Math.random();
  const calm = crowdStyle === 'tenang';
  const drumStyle = crowdStyle === 'gendang';
  const v = 0.05 + lvl * 0.08;
  // tepuk tangan berirama
  if (t > busyUntil.clap && r() < (drumStyle ? 0.16 : 0.09) * (0.4 + lvl)) {
    const beats = 6 + Math.floor(r() * 8);
    const tempo = 2 + r() * 0.8;
    clapTrain(t, beats, tempo, v * (calm ? 0.6 : 1));
    busyUntil.clap = t + beats / tempo + 1.5;
  }
  if (calm) return;
  // gendang
  if (t > busyUntil.drum && r() < (drumStyle ? 0.22 : 0.05) * (0.3 + lvl)) {
    busyUntil.drum = t + drumBars(t, 2 + Math.floor(r() * (drumStyle ? 4 : 2)), v * 1.6) + (drumStyle ? 0.3 : 3);
  }
  // sorak hore
  if (t > busyUntil.chant && lvl > 0.4 && r() < 0.05 * lvl) { chant(t, v * 1.3); busyUntil.chant = t + 3; }
  // siulan dan teriakan acak
  if (r() < 0.06 * lvl) whistle(t + r() * 0.2, v * 0.5);
  if (r() < 0.08 * lvl) yell(t + r() * 0.2, v * 0.7);
}

/** Sorakan penonton singkat, berganti-ganti bentuk. */
export function cheer(dur = 1.2, vol = 0.25) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  burst(dur, { freq: 1000 + Math.random() * 300, q: 0.4, vol, type: 'bandpass' });
  burst(dur * 0.8, { freq: 2400 + Math.random() * 600, q: 0.8, vol: vol * 0.4, when: 0.1 });
  if (!crowdBus) return;
  const pick = Math.random();
  if (pick < 0.35) whistle(t + 0.15, vol * 0.35);
  else if (pick < 0.65) chant(t + 0.2, vol * 0.5);
  else clapTrain(t + 0.3, 5, 2.6, vol * 0.4);
  for (let i = 0; i < 3; i++) yell(t + Math.random() * 0.4, vol * 0.25);
}

/** Riuh penonton terus-menerus; level 0..1 mengikuti suasana balapan. */
export function startCrowd() {
  const c = ensure();
  if (!c || crowdBus) return;
  crowdBus = c.createGain();
  crowdBus.gain.value = 1;
  crowdBus.connect(master);
  murmurGain = c.createGain();
  murmurGain.gain.value = 0.0001;
  murmurGain.connect(crowdBus);
  // dua lapis riuh dengan filter yang bergeser pelan agar tidak terdengar seperti desis datar
  [[620, 0.07], [1350, 0.11]].forEach(([freq, rate]) => {
    const s = c.createBufferSource();
    s.buffer = noise();
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.7;
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = rate;
    lg.gain.value = freq * 0.25;
    lfo.connect(lg).connect(f.frequency);
    const swell = c.createGain();
    swell.gain.value = 0.7;
    const lfo2 = c.createOscillator();
    const lg2 = c.createGain();
    lfo2.frequency.value = rate * 2.3;
    lg2.gain.value = 0.3;
    lfo2.connect(lg2).connect(swell.gain);
    s.connect(f).connect(swell).connect(murmurGain);
    s.start(0, Math.random());
    lfo.start(); lfo2.start();
  });
  crowdTimer = setInterval(crowdTick, 250);
}

export function crowdLevel(level) {
  crowdLvl = level;
  if (!murmurGain) return;
  const base = crowdStyle === 'tenang' ? 0.6 : 1;
  murmurGain.gain.setTargetAtTime((0.02 + level * 0.12) * base, ctx.currentTime, 0.4);
}
