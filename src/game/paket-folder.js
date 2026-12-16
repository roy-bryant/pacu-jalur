// Memuat paket soal dari folder paket/gratis dan paket/pro saat build.
// File yang salah dilewati dengan peringatan di konsol; periksa dulu dengan `npm run cek-paket`.
import { packFromFile, registerExtraPacks } from './questions.js';

const files = import.meta.glob('/paket/*/*.json', { eager: true, query: '?raw', import: 'default' });

const packs = [];
Object.keys(files).sort((a, b) => a.localeCompare(b, 'id')).forEach((path) => {
  const p = packFromFile(path, files[path]);
  if (p.error) console.warn(`[paket] ${path} dilewati: ${p.error}`);
  else packs.push(p);
});
registerExtraPacks(packs);
