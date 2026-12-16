// Lisensi Pacu Perahu Pro.
// Kode berisi nama pemegang lisensi dan tanda tangan ECDSA P-256 dari admin (scripts/lisensi.mjs).
// Peramban hanya memeriksa tanda tangan dengan kunci publik, jadi kode tidak bisa dibuat tanpa kunci rahasia.
// Pemeriksaan ini berjalan di perangkat: orang yang mengubah kode JavaScript tetap bisa melewatinya.
import { PUBLIC_KEY } from './kunci-publik.js';

const LS_KEY = 'pacuPerahu.lisensi';

/** Link checkout lynk.id. Kosong = tombolnya disembunyikan. */
export const BUY_GURU = 'https://lynk.id/kelasbaru/klxoxnev0qo0/checkout';
export const BUY_SEKOLAH = 'https://lynk.id/kelasbaru/r8kpkqe5red1/checkout';
// Permintaan soal khusus (khusus Pro) dikirim lewat DM Instagram.
export const REQUEST_HANDLE = '@kelasbaru.my.id';
export const REQUEST_URL = 'https://ig.me/m/kelasbaru.my.id';

/** Paket bawaan yang tetap gratis. Paket bawaan baru otomatis khusus Pro. */
export const FREE_PACKS = ['campuran', 'budaya', 'mtk', 'tka'];
export const FREE_MAX_PLAYERS = 2;

let current = null; // { n, s, t, d, id }
const listeners = new Set();

const fromB64u = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

let keyPromise = null;
function publicKey() {
  if (!keyPromise) {
    keyPromise = crypto.subtle.importKey('spki', fromB64u(PUBLIC_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  }
  return keyPromise;
}

/** Ambil kode dari teks tempelan, termasuk link utuh "...#pro=PP1.xxx.yyy". */
export function extractCode(text) {
  const m = String(text || '').match(/PP1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
  return m ? m[0] : '';
}

/** Periksa kode. Hasil: data lisensi, atau melempar Error berisi pesan untuk guru. */
export async function verifyCode(code) {
  const [pre, body, sig] = extractCode(code).split('.');
  if (pre !== 'PP1' || !body || !sig) throw new Error('Kode tidak dikenali. Salin ulang kode lengkap dari pesan admin.');
  if (!globalThis.crypto?.subtle) throw new Error('Peramban ini tidak bisa memeriksa kode. Buka game lewat alamat https.');
  let ok = false;
  try {
    ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await publicKey(), fromB64u(sig), new TextEncoder().encode(body));
  } catch { ok = false; }
  if (!ok) throw new Error('Kode tidak sah. Periksa apakah ada huruf yang terpotong.');
  const data = JSON.parse(new TextDecoder().decode(fromB64u(body)));
  if (data.v !== 1 || !data.n) throw new Error('Kode tidak sah.');
  return data;
}

export const isPro = () => !!current;
export const license = () => current;
export function onChange(fn) { listeners.add(fn); }
const emit = () => listeners.forEach((fn) => fn(current));

/** Aktifkan kode dan simpan di perangkat ini. */
export async function activate(code) {
  const data = await verifyCode(code);
  try { localStorage.setItem(LS_KEY, extractCode(code)); } catch { /* tetap aktif untuk sesi ini */ }
  current = data;
  emit();
  return data;
}

export function deactivate() {
  try { localStorage.removeItem(LS_KEY); } catch { /* abaikan */ }
  current = null;
  emit();
}

/** Muat lisensi tersimpan dan kode dari link aktivasi (#pro=...). Hasil: 'link' jika baru diaktifkan lewat link. */
export async function init() {
  const fromHash = /[#&]pro=([^&]+)/.exec(location.hash);
  if (fromHash) {
    history.replaceState(null, '', location.pathname + location.search);
    try {
      await activate(decodeURIComponent(fromHash[1]));
      return { via: 'link' };
    } catch (e) {
      return { error: e.message };
    }
  }
  let saved = '';
  try { saved = localStorage.getItem(LS_KEY) || ''; } catch { /* abaikan */ }
  if (!saved) return {};
  try {
    current = await verifyCode(saved);
    emit();
  } catch { /* kode tersimpan rusak: kembali ke versi gratis */ }
  return {};
}

export const isSchool = () => current?.t === 's';

/** Teks pemegang lisensi untuk watermark: "Bu Rina · SDN 1" (guru) atau "SDN 1" (sekolah). */
export function holderText() {
  if (!current) return '';
  if (current.t === 's') return current.s || current.n;
  return [current.n, current.s].filter(Boolean).join(' · ');
}

/** Kolom identitas rekap yang dikunci oleh lisensi: guru {guru, sekolah}, sekolah {sekolah}. */
export function lockedIdentity() {
  if (!current) return {};
  if (current.t === 's') return { sekolah: current.s || current.n };
  return current.s ? { guru: current.n, sekolah: current.s } : { guru: current.n };
}
