// Penulis PDF kecil tanpa pustaka: satu halaman A4, huruf Helvetica bawaan PDF (WinAnsi).
// Cukup untuk lembar rekap: teks, garis, kotak berwarna.

const W = 595.28;
const H = 841.89;

// karakter di luar Latin-1 yang punya kode WinAnsi
const WIN = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };
const ASCII_FALLBACK = { '×': 'x', '÷': ':', '·': '-', '−': '-' };

function enc(text) {
  let out = '';
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    let code;
    if (ASCII_FALLBACK[ch] && cp > 0xff) code = ASCII_FALLBACK[ch].charCodeAt(0);
    else if (WIN[ch]) code = WIN[ch];
    else if (cp >= 0x20 && cp <= 0x7e) code = cp;
    else if (cp >= 0xa0 && cp <= 0xff) code = cp;
    else code = 0x3f; // '?'
    const c = String.fromCharCode(code);
    out += c === '(' || c === ')' || c === '\\' ? `\\${c}` : c;
  }
  return out;
}

// lebar huruf Helvetica (per 1000 unit) untuk ASCII 32..126, dipakai untuk rata kanan/tengah dan memotong teks
const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const HELV_B = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];

export function textWidth(text, size, bold = false) {
  const t = bold ? HELV_B : HELV;
  let w = 0;
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    w += c >= 32 && c <= 126 ? t[c - 32] : 556;
  }
  return (w / 1000) * size;
}

function fit(text, size, bold, max) {
  let s = String(text);
  if (textWidth(s, size, bold) <= max) return s;
  while (s.length > 1 && textWidth(`${s}…`, size, bold) > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

const rgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' ');
};

class Page {
  constructor() { this.ops = []; }
  // koordinat masukan dari atas-kiri (seperti layar), diubah ke koordinat PDF (bawah-kiri)
  text(x, y, str, { size = 10, bold = false, color = '#2b2420', align = 'left', max = 0 } = {}) {
    let s = max ? fit(str, size, bold, max) : String(str);
    let tx = x;
    if (align !== 'left') {
      const w = textWidth(s, size, bold);
      tx = align === 'right' ? x - w : x - w / 2;
    }
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${tx.toFixed(2)} ${(H - y).toFixed(2)} Td (${enc(s)}) Tj ET`);
  }
  rect(x, y, w, h, fill) {
    this.ops.push(`${rgb(fill)} rg ${x.toFixed(2)} ${(H - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }
  line(x1, y1, x2, y2, color = '#cfc4ae', width = 0.6) {
    this.ops.push(`${rgb(color)} RG ${width} w ${x1.toFixed(2)} ${(H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(H - y2).toFixed(2)} l S`);
  }
}

function assemble(content) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    `<< /Producer (Pacu Perahu) /Title (Rekap Pacu Perahu) >>`,
  ];
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offs.forEach((o) => { out += `${String(o).padStart(10, '0')} 00000 n \n`; });
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF`;
  // semua karakter sudah ≤ 0xFF, jadi satu karakter = satu bita
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

/**
 * info: { guru, sekolah, kelas, mapel, tanggal, paket, lintasan, jumlahSoal }
 * rows: [{ pos, name, time, correct, wrong, acc, combo, points, finished }]
 */
export function recapPdf(info, rows) {
  const p = new Page();
  const L = 48;
  const R = W - 48;
  const ink = '#2b2420';
  const soft = '#6d6358';

  // pita judul
  p.rect(0, 0, W, 8, '#d8432f');
  p.text(L, 58, 'REKAP HASIL PACU PERAHU', { size: 18, bold: true });
  p.text(L, 76, 'Kuis balap perahu di kelas', { size: 10, color: soft });
  p.text(R, 58, info.tanggal, { size: 10, color: soft, align: 'right' });

  // identitas kelas: dua kolom
  const idY = 104;
  p.rect(L, idY - 16, R - L, 74, '#f6f0e3');
  const pair = (x, y, label, value) => {
    p.text(x, y, label, { size: 8, bold: true, color: soft });
    p.text(x, y + 14, value || '-', { size: 11, bold: true, color: ink, max: (R - L) / 2 - 24 });
  };
  const mid = L + (R - L) / 2;
  pair(L + 14, idY, 'GURU', info.guru);
  pair(mid + 6, idY, 'SEKOLAH', info.sekolah);
  pair(L + 14, idY + 34, 'KELAS', info.kelas);
  pair(mid + 6, idY + 34, 'MATA PELAJARAN', info.mapel);

  const meta = [`Paket soal: ${info.paket}`, `Lintasan: ${info.lintasan}`, `Soal terjawab: ${info.jumlahSoal}`].join('     ');
  p.text(L, idY + 82, meta, { size: 9, color: soft, max: R - L });

  // tabel
  const cols = [
    { k: 'pos', label: 'No', w: 30, align: 'center' },
    { k: 'name', label: 'Nama', w: 150, align: 'left' },
    { k: 'time', label: 'Waktu', w: 70, align: 'left' },
    { k: 'correct', label: 'Benar', w: 44, align: 'right' },
    { k: 'wrong', label: 'Salah', w: 44, align: 'right' },
    { k: 'acc', label: 'Akurasi', w: 52, align: 'right' },
    { k: 'combo', label: 'Combo', w: 46, align: 'right' },
    { k: 'points', label: 'Poin', w: 63.28, align: 'right' },
  ];
  let y = idY + 106;
  const rowH = 24;
  p.rect(L, y, R - L, rowH, '#2b2420');
  let x = L;
  const cellX = (c, x0) => (c.align === 'right' ? x0 + c.w - 8 : c.align === 'center' ? x0 + c.w / 2 : x0 + 8);
  cols.forEach((c) => {
    p.text(cellX(c, x), y + 16, c.label, { size: 9, bold: true, color: '#fffaf0', align: c.align });
    x += c.w;
  });
  y += rowH;
  rows.forEach((r, i) => {
    if (r.pos === 1) p.rect(L, y, R - L, rowH, '#fbe7a8');
    else if (i % 2 === 1) p.rect(L, y, R - L, rowH, '#f8f4ea');
    x = L;
    cols.forEach((c) => {
      const v = c.k === 'pos' ? String(r.pos) : String(r[c.k]);
      p.text(cellX(c, x), y + 16, v, { size: 10, bold: c.k === 'name' || (r.pos === 1 && c.k === 'points'), align: c.align, max: c.w - 14 });
      x += c.w;
    });
    y += rowH;
    p.line(L, y, R, y);
  });

  // keterangan & tanda tangan
  y += 22;
  p.text(L, y, 'Akurasi = jawaban benar dibagi seluruh jawaban. Poin dihitung dari jawaban benar, combo, dan urutan finis.', { size: 8, color: soft, max: R - L });
  y += 48;
  const sx = R - 170;
  p.text(sx, y, `${info.kota ? `${info.kota}, ` : ''}${info.tanggal}`, { size: 10, max: 170 });
  p.text(sx, y + 15, 'Guru,', { size: 10 });
  p.line(sx, y + 78, R, y + 78, ink, 0.6);
  p.text(sx, y + 92, info.guru || '', { size: 10, bold: true, max: 170 });

  p.text(L, H - 30, info.lisensi ? `Dibuat dengan Pacu Perahu Pro · Lisensi: ${info.lisensi}` : 'Dibuat dengan Pacu Perahu', { size: 8, color: soft, max: R - L });
  return assemble(p.ops.join('\n'));
}
