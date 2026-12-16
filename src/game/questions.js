// Bank soal, format teks/JSON (sama dengan Karapan Sapi), dan prompt AI.

const BANK_BUDAYA = `
PG | Pacu Jalur adalah lomba perahu panjang tradisional dari provinsi … | Riau | Jambi | Bengkulu | Lampung | A
PG | Perahu panjang dalam lomba Pacu Jalur disebut … | Jalur | Pinisi | Jukung | Sampan | A
PG | Pacu Jalur berasal dari Kabupaten … | Kuantan Singingi | Kampar | Siak | Bengkalis | A
PG | Ibu kota Provinsi Riau adalah … | Pekanbaru | Padang | Medan | Jambi | A
PG | Penari cilik yang berdiri di ujung depan perahu jalur sering disebut … | Anak coki | Joki | Nakhoda | Pawang | A
PG | Ujung depan perahu disebut … | Haluan | Buritan | Lambung | Geladak | A
PG | Ujung belakang perahu disebut … | Buritan | Haluan | Dayung | Tiang | A
PG | Agar perahu melaju lurus dan cepat, para pendayung harus … | Mendayung serempak | Mendayung sesuka hati | Berdiri semua | Diam saja | A
PG | Sikap sportif ketika tim kita kalah adalah … | Memberi selamat kepada pemenang | Marah-marah | Merusak perahu | Menuduh lawan curang | A
BS | Pacu Jalur diadakan di sungai. | B
BS | Satu perahu jalur didayung oleh puluhan orang. | B
BS | Perahu jalur dibuat dari plastik. | S
BS | Pacu Jalur biasanya meriah pada bulan Agustus untuk memperingati kemerdekaan Indonesia. | B
BS | Haluan adalah bagian belakang perahu. | S
BS | Penonton Pacu Jalur hanya sedikit. | S
IS | Perahu panjang dalam Pacu Jalur disebut … | jalur
IS | Bagian depan perahu disebut … | haluan
`;

const BANK_MTK = `
PG | Hasil dari 144 : 12 = … | 12 | 14 | 11 | 13 | A
PG | Bilangan prima di antara berikut adalah … | 17 | 21 | 27 | 33 | A
PG | 3/4 jika diubah ke persen menjadi … | 75% | 34% | 25% | 80% | A
PG | Luas persegi panjang 8 cm × 5 cm adalah … | 40 cm² | 13 cm² | 26 cm² | 45 cm² | A
PG | KPK dari 4 dan 6 adalah … | 12 | 24 | 2 | 10 | A
PG | FPB dari 18 dan 24 adalah … | 6 | 3 | 12 | 9 | A
PG | Besar sudut siku-siku adalah … | 90° | 45° | 180° | 60° | A
PG | Perahu menempuh 120 m dalam 10 detik. Kecepatannya … | 12 m/detik | 10 m/detik | 120 m/detik | 1.200 m/detik | A
PG | Keliling persegi dengan sisi 9 cm adalah … | 36 cm | 18 cm | 81 cm | 27 cm | A
PG | 0,25 sama dengan pecahan … | 1/4 | 1/2 | 2/5 | 1/25 | A
BS | 7 × 8 = 56 | B
BS | 0,5 sama dengan 1/2 | B
BS | Segitiga memiliki 4 sisi. | S
BS | 100 − 45 = 65 | S
BS | Bilangan 2 adalah bilangan prima. | B
BS | 1 kilometer sama dengan 100 meter. | S
IS | 15 + 27 = … | 42
IS | 9 × 6 = … | 54
IS | 81 : 9 = … | 9
IS | 2³ = … | 8
IS | 250 + 375 = … | 625
IS | 1/2 + 1/4 dalam bentuk desimal = … | 0,75/0.75
IS | Satu jalur punya 40 pendayung. Tiga jalur punya … pendayung | 120
`;

const BANK_TKA = `
PG | Hasil dari 2.345 + 1.678 = … | 4.023 | 3.923 | 4.013 | 3.913 | A
PG | Hasil dari 25 × 16 = … | 400 | 350 | 410 | 380 | A
PG | Hasil dari 3/5 + 1/4 = … | 17/20 | 4/9 | 4/20 | 3/20 | A
PG | Bentuk desimal dari 7/8 adalah … | 0,875 | 0,78 | 0,87 | 0,785 | A
PG | Volume kubus dengan rusuk 6 cm adalah … | 216 cm³ | 36 cm³ | 180 cm³ | 144 cm³ | A
PG | Rata-rata dari 7, 8, 9, 6, dan 10 adalah … | 8 | 7 | 9 | 8,5 | A
PG | Luas lingkaran berjari-jari 7 cm (π = 22/7) adalah … | 154 cm² | 44 cm² | 144 cm² | 308 cm² | A
PG | Skala 1 : 100.000 berarti 1 cm di peta sama dengan … di jarak sebenarnya | 1 km | 10 km | 100 m | 100 km | A
PG | Hasil dari −8 + 15 = … | 7 | −7 | 23 | −23 | A
PG | 40% dari 250 adalah … | 100 | 40 | 120 | 80 | A
BS | Hasil dari 12 × 12 = 144 | B
BS | Akar pangkat tiga dari 27 adalah 9. | S
BS | Jaring-jaring kubus terdiri atas 6 persegi. | B
BS | 1 jam sama dengan 3.600 detik. | B
BS | Hasil dari −5 × −3 = −15 | S
IS | 1.000 − 357 = … | 643
IS | 18 × 25 = … | 450
IS | FPB dari 24 dan 36 adalah … | 12
IS | KPK dari 6 dan 8 adalah … | 24
IS | Akar kuadrat dari 225 adalah … | 15
`;

export function parseTxt(txt) {
  const out = [];
  String(txt || '').split(/\r?\n/).forEach((line) => {
    const p = line.split(/\||\t/).map((s) => s.trim());
    if (p.length < 3) return;
    const t = p[0].toUpperCase();
    if (t === 'PG' && p.length >= 7) {
      const k = 'ABCD'.indexOf(p[6].toUpperCase().charAt(0));
      if (k >= 0 && p.slice(1, 6).every(Boolean)) out.push({ t: 'pg', q: p[1], o: p.slice(2, 6), a: k });
    } else if (t === 'BS' && p[1]) {
      const v = p[2].toUpperCase().charAt(0);
      if (v === 'B' || v === 'T') out.push({ t: 'bs', q: p[1], a: true });
      else if (v === 'S' || v === 'F') out.push({ t: 'bs', q: p[1], a: false });
    } else if (t === 'IS' && p[1] && p[2]) {
      out.push({ t: 'is', q: p[1], a: p[2] });
    }
  });
  return out;
}

export function toTxt(list) {
  return list.map((x) => {
    if (x.t === 'pg') return ['PG', x.q, ...x.o, 'ABCD'.charAt(x.a)].join(' | ');
    if (x.t === 'bs') return ['BS', x.q, x.a ? 'B' : 'S'].join(' | ');
    return ['IS', x.q, x.a].join(' | ');
  }).join('\n');
}

export function parseJson(txt) {
  const s = String(txt || '').trim();
  const i = s.indexOf('[');
  const j = s.lastIndexOf(']');
  if (i < 0 || j < i) throw new Error('JSON harus berupa daftar [ … ].');
  const arr = JSON.parse(s.slice(i, j + 1));
  const out = [];
  arr.forEach((o) => {
    if (!o) return;
    const t = String(o.tipe || o.type || '').toLowerCase();
    const q = o.soal || o.question || o.q;
    const k = o.kunci ?? o.answer ?? o.a;
    if (!q || k == null) return;
    if (t === 'pg' || t === 'mcq' || o.opsi || o.options) {
      const op = (o.opsi || o.options || []).map(String);
      if (op.length < 4) return;
      let ki = typeof k === 'number' ? k : 'ABCD'.indexOf(String(k).trim().toUpperCase().charAt(0));
      if (String(k).trim().length > 1) { const f = op.indexOf(String(k)); if (f >= 0) ki = f; }
      if (ki < 0 || ki > 3) return;
      out.push({ t: 'pg', q: String(q), o: op.slice(0, 4), a: ki });
    } else if (t === 'bs' || t === 'tf' || typeof k === 'boolean') {
      const v = typeof k === 'boolean' ? k : /^(b|benar|true|t|ya)/i.test(String(k).trim());
      out.push({ t: 'bs', q: String(q), a: v });
    } else {
      out.push({ t: 'is', q: String(q), a: String(k) });
    }
  });
  return out;
}

export function toJson(list) {
  return JSON.stringify(list.map((x) => {
    if (x.t === 'pg') return { tipe: 'pg', soal: x.q, opsi: x.o, kunci: 'ABCD'.charAt(x.a) };
    if (x.t === 'bs') return { tipe: 'bs', soal: x.q, kunci: x.a ? 'benar' : 'salah' };
    return { tipe: 'is', soal: x.q, kunci: x.a };
  }), null, 1);
}

const LS_MINE = 'pacuPerahu.soalSaya'; // format lama (satu paket teks), dipindah otomatis ke pustaka
const LS_LIB = 'pacuPerahu.paket';

/** Soal layak dimainkan: pertanyaan terisi dan kunci jawaban lengkap. */
export function isValidQ(x) {
  if (!x || !String(x.q || '').trim()) return false;
  if (x.t === 'pg') return Array.isArray(x.o) && x.o.length === 4 && x.o.every((o) => String(o).trim()) && x.a >= 0 && x.a <= 3;
  if (x.t === 'bs') return typeof x.a === 'boolean';
  if (x.t === 'is') return !!String(x.a || '').trim();
  return false;
}

/** Pustaka paket buatan guru: [{ id, name, list }], disimpan di perangkat ini. */
export function loadLibrary() {
  try {
    const v = JSON.parse(localStorage.getItem(LS_LIB) || 'null');
    if (Array.isArray(v)) return v.filter((p) => p && p.id && Array.isArray(p.list));
  } catch { /* data rusak: mulai baru */ }
  const lib = [];
  try {
    const old = parseTxt(localStorage.getItem(LS_MINE));
    if (old.length) lib.push({ id: 'saya', name: 'Soal Saya', list: old });
  } catch { /* abaikan */ }
  return lib;
}

export function saveLibrary(lib) {
  try {
    localStorage.setItem(LS_LIB, JSON.stringify(lib));
    localStorage.removeItem(LS_MINE);
    return true;
  } catch { return false; }
}

/* ---------- paket dari folder paket/ ---------- */
// Setiap file paket/gratis/*.json dan paket/pro/*.json menjadi satu paket bawaan.
// Nama file menjadi nama paket. Dimuat oleh src/game/paket-folder.js dan diperiksa oleh scripts/cek-paket.mjs.
export const FOLDER_MIN = 4;

/** Membaca satu file paket. Hasil: { id, name, free, list, skipped } atau { error }. */
export function packFromFile(path, raw) {
  const m = String(path).replace(/\\/g, '/').match(/paket\/(gratis|pro)\/([^/]+)\.json$/i);
  if (!m) return { error: 'File harus ada di folder paket/gratis atau paket/pro dan berakhiran .json.' };
  const name = m[2].trim();
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) return { error: 'Nama file harus berisi huruf atau angka.' };
  let all;
  try { all = parseJson(raw); } catch (e) { return { error: `Format JSON salah: ${e.message}` }; }
  const list = all.filter(isValidQ);
  let total = 0;
  try { total = JSON.parse(String(raw).slice(String(raw).indexOf('['), String(raw).lastIndexOf(']') + 1)).length; } catch { total = all.length; }
  if (list.length < FOLDER_MIN) return { error: `Hanya ${list.length} soal yang terbaca. Minimal ${FOLDER_MIN} soal.` };
  return { id: `f-${slug}`, name, free: m[1].toLowerCase() === 'gratis', list, skipped: total - list.length };
}

const extraPacks = [];
/** Dipanggil sekali oleh paket-folder.js sebelum menu dibuat. */
export function registerExtraPacks(list) {
  list.forEach((p) => { if (!extraPacks.some((x) => x.id === p.id)) extraPacks.push(p); });
}

export function builtinPacks() {
  const budaya = parseTxt(BANK_BUDAYA);
  const mtk = parseTxt(BANK_MTK);
  const tka = parseTxt(BANK_TKA);
  return [
    { id: 'campuran', name: 'Campuran', list: [...budaya, ...mtk] },
    { id: 'budaya', name: 'Budaya Pacu Jalur', list: budaya },
    { id: 'mtk', name: 'Matematika SD Kelas 4–6', list: mtk },
    { id: 'tka', name: 'Latihan TKA Matematika SD Kelas 6', list: tka },
    ...extraPacks.map((p) => ({ id: p.id, name: p.name, list: p.list, free: p.free })),
  ];
}

/** Semua paket untuk menu: bawaan memakai id biasa, paket guru memakai awalan "u:". */
export function getPacks() {
  const packs = {};
  builtinPacks().forEach((p) => { packs[p.id] = { name: p.name, list: p.list, free: p.free }; });
  loadLibrary().forEach((p) => { packs[`u:${p.id}`] = { name: p.name, list: p.list.filter(isValidQ), user: true }; });
  return packs;
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const NUMERIC = /^-?\d+([.,]\d+)?$/;

/** Jawaban isian berupa angka memakai papan angka; selain itu diubah menjadi pilihan ganda. */
export function prepareQuestions(list) {
  const textAnswers = list.filter((x) => x.t === 'is').map((x) => x.a.split('/')[0].trim());
  return list.map((x) => {
    if (x.t !== 'is') return x;
    const answers = x.a.split('/').map((s) => s.trim()).filter(Boolean);
    if (answers.every((s) => NUMERIC.test(s.replace(/\./g, '').replace(',', '.')) || !Number.isNaN(normalizeNum(s)))) {
      return { ...x, t: 'num', answers };
    }
    const pool = shuffle(textAnswers.filter((s) => s.toLowerCase() !== answers[0].toLowerCase()));
    const distract = [...new Set(pool)].slice(0, 3);
    if (distract.length < 3) return null;
    return { t: 'pg', q: x.q, o: [answers[0], ...distract], a: 0 };
  }).filter(Boolean);
}

export function normalizeNum(s) {
  let v = String(s).trim().replace(/\s/g, '');
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '');
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

export function buildPrompt({ topic, grade, count, diff }) {
  return `Buatkan ${count} soal kuis berbahasa Indonesia tentang "${topic}" untuk siswa ${grade} dengan tingkat kesulitan ${String(diff).toLowerCase()}.
Jenis soal: campuran, sekitar 50% pilihan ganda (pg), 25% benar/salah (bs), 25% isian singkat (is).
Aturan:
- Soal singkat dan jelas (maksimal 18 kata) karena tampil di panel kecil.
- Pilihan ganda: tepat 4 opsi, opsi singkat (maksimal 4 kata), hanya satu jawaban benar.
- Isian singkat: jawaban berupa angka atau satu kata. Jika ada beberapa jawaban benar, pisahkan dengan "/" (contoh "0,5/0.5").
- Keluarkan HANYA JSON array tanpa penjelasan, dengan format persis seperti ini:
[
 {"tipe":"pg","soal":"...","opsi":["...","...","...","..."],"kunci":"A"},
 {"tipe":"bs","soal":"...","kunci":"benar"},
 {"tipe":"is","soal":"...","kunci":"..."}
]`;
}
