// Lagu latar pilihan guru: berkas audio dari perangkat, disimpan di IndexedDB peramban.
// Dua slot: 'menu' (menu, trailer, hasil) dan 'race' (hitung mundur sampai pengumuman juara).

const DB = 'pacu-perahu-musik';
const STORE = 'lagu';
export const MAX_BYTES = 25 * 1024 * 1024;

let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB tidak tersedia')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r && r.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const tracks = { menu: null, race: null }; // { name, url }
const els = { menu: null, race: null };
let enabled = true;
let volume = 0.6;
let want = null;
const STEP = 0.04; // perubahan volume tiap 50 ms (± 1,2 detik dari senyap ke penuh)

export async function loadTracks() {
  for (const slot of ['menu', 'race']) {
    try {
      const rec = await tx('readonly', (s) => s.get(slot));
      if (rec && rec.blob) tracks[slot] = { name: rec.name, url: URL.createObjectURL(rec.blob) };
    } catch { /* peramban tanpa IndexedDB: lagu tidak tersimpan */ }
  }
  return trackNames();
}

export function trackNames() { return { menu: tracks.menu && tracks.menu.name, race: tracks.race && tracks.race.name }; }

export async function setTrack(slot, file) {
  if (file.size > MAX_BYTES) throw new Error('Berkas terlalu besar (maksimal 25 MB).');
  stopSlot(slot);
  if (tracks[slot]) URL.revokeObjectURL(tracks[slot].url);
  tracks[slot] = { name: file.name, url: URL.createObjectURL(file) };
  let saved = true;
  try { await tx('readwrite', (s) => s.put({ name: file.name, blob: file }, slot)); } catch { saved = false; }
  if (want === slot) { want = null; play(slot); }
  return saved;
}

export async function clearTrack(slot) {
  stopSlot(slot);
  if (tracks[slot]) URL.revokeObjectURL(tracks[slot].url);
  tracks[slot] = null;
  try { await tx('readwrite', (s) => s.delete(slot)); } catch { /* abaikan */ }
}

function fadeTo(el, target, done) {
  clearInterval(el._fade);
  el._fade = setInterval(() => {
    const d = target - el.volume;
    if (Math.abs(d) <= STEP) {
      el.volume = Math.max(0, Math.min(1, target));
      clearInterval(el._fade);
      if (done) done();
      return;
    }
    el.volume = Math.max(0, Math.min(1, el.volume + Math.sign(d) * STEP));
  }, 50);
}

function stopSlot(slot) {
  const el = els[slot];
  if (!el) return;
  fadeTo(el, 0, () => el.pause());
}

/** Pilih slot yang seharusnya terdengar sekarang ('menu' | 'race' | null). Murah dipanggil tiap frame. */
export function play(slot) {
  if (slot === want) return;
  want = slot;
  for (const k of ['menu', 'race']) if (k !== slot) stopSlot(k);
  if (!slot || !enabled || !tracks[slot]) return;
  let el = els[slot];
  if (!el || el.src !== tracks[slot].url) {
    if (el) el.pause();
    el = els[slot] = new Audio(tracks[slot].url);
    el.loop = true;
  }
  el.volume = 0;
  if (slot === 'race') el.currentTime = 0;
  el.play().then(() => fadeTo(el, volume)).catch(() => { want = null; });
}

/** Panggil ulang play() di frame berikutnya, misalnya setelah izin suara dibuka. */
export function retry() { want = undefined; }

export function setEnabled(v) {
  enabled = v;
  const s = want;
  want = undefined;
  if (!v) { stopSlot('menu'); stopSlot('race'); } else play(s);
}

export function setVolume(v) {
  volume = v;
  for (const k of ['menu', 'race']) if (els[k] && k === want && !els[k].paused) fadeTo(els[k], v);
}
