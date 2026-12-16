// Memeriksa semua file di paket/gratis dan paket/pro sebelum diunggah.
// Jalankan: npm run cek-paket   (keluar dengan kode 1 jika ada file yang salah)
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packFromFile } from '../src/game/questions.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, bad = 0;
const ids = new Map();
for (const tier of ['gratis', 'pro']) {
  const dir = join(ROOT, 'paket', tier);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).sort()) {
    if (f.startsWith('.') || f.toLowerCase() === 'readme.md') continue;
    const rel = `paket/${tier}/${f}`;
    if (!f.toLowerCase().endsWith('.json')) { console.log(`SALAH  ${rel}: bukan file .json, tidak akan dimuat.`); bad++; continue; }
    const p = packFromFile(rel, readFileSync(join(dir, f), 'utf8'));
    if (p.error) { console.log(`SALAH  ${rel}: ${p.error}`); bad++; continue; }
    if (ids.has(p.id)) { console.log(`SALAH  ${rel}: namanya sama dengan ${ids.get(p.id)}. Ganti nama salah satu file.`); bad++; continue; }
    ids.set(p.id, rel);
    const skip = p.skipped ? ` (${p.skipped} soal dilewati karena kunci atau opsinya tidak lengkap)` : '';
    console.log(`OK     ${rel}: ${p.list.length} soal, ${p.free ? 'gratis' : 'khusus Pro'}${skip}`);
    ok++;
  }
}
console.log(`\n${ok} paket siap${bad ? `, ${bad} file perlu diperbaiki` : ''}.`);
if (bad) process.exitCode = 1;
