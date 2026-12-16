// Pembuat kode lisensi Pacu Perahu Pro. Dijalankan di komputer admin, bukan di situs.
//
//   buat-lisensi.bat (ketuk dua kali)                         tanya-jawab, link tersalin otomatis
//   npm run lisensi -- kunci                                  sekali saja: membuat pasangan kunci
//   npm run lisensi -- buat --nama "Bu Rina" --sekolah "SDN 1 Taluk"
//   npm run lisensi -- buat --sekolah "SDN 1 Taluk" --jenis sekolah
//   npm run lisensi -- cek <kode>
//
// Lisensi guru: nama guru + sekolah, keduanya terkunci di rekap. Link pribadi.
// Lisensi sekolah: nama sekolah saja, terkunci di rekap. Link dibagikan ke semua guru sekolah itu.
//
// Kunci rahasia disimpan di .lisensi/kunci-rahasia.pem (tidak ikut Git). Simpan cadangannya.
// Jika hilang, kode baru tidak bisa dibuat dengan kunci yang sama.
import { generateKeyPairSync, createPrivateKey, createPublicKey, sign, verify, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, '.lisensi');
const PRIV = join(DIR, 'kunci-rahasia.pem');
const LOG = join(DIR, 'daftar-lisensi.csv');
const PUB_JS = join(ROOT, 'src', 'pro', 'kunci-publik.js');
const SITE = process.env.SITUS || 'https://perahu.kelasbaru.my.id/';

const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function args(list) {
  const out = {};
  for (let i = 0; i < list.length; i++) {
    if (list[i].startsWith('--')) { out[list[i].slice(2)] = list[i + 1] ?? ''; i++; } else (out._ ||= []).push(list[i]);
  }
  return out;
}

function makeKeys() {
  if (existsSync(PRIV)) {
    console.error(`Kunci sudah ada di ${PRIV}. Tidak ditimpa, karena semua kode lama akan tidak berlaku.`);
    process.exit(1);
  }
  mkdirSync(DIR, { recursive: true });
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  writeFileSync(PRIV, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  writePublic(publicKey);
  console.log(`Kunci rahasia: ${PRIV}`);
  console.log('Simpan cadangannya di tempat aman (flashdisk atau Google Drive pribadi). Jangan dibagikan.');
}

function writePublic(publicKey) {
  mkdirSync(dirname(PUB_JS), { recursive: true });
  const spki = b64u(publicKey.export({ type: 'spki', format: 'der' }));
  writeFileSync(PUB_JS, `// Dibuat oleh scripts/lisensi.mjs. Kunci publik boleh ikut situs; kunci rahasia tidak.\nexport const PUBLIC_KEY = '${spki}';\n`);
  console.log(`Kunci publik ditulis ke ${PUB_JS}`);
}

function loadPrivate() {
  if (!existsSync(PRIV)) {
    console.error('Kunci rahasia belum ada. Jalankan dulu: npm run lisensi -- kunci');
    process.exit(1);
  }
  return createPrivateKey(readFileSync(PRIV));
}

function makeCode(a) {
  const jenis = a.jenis === 'sekolah' ? 's' : 'g';
  const sekolah = String(a.sekolah || '').trim().slice(0, 70);
  const nama = jenis === 's' ? sekolah : String(a.nama || '').trim().slice(0, 60);
  if (!sekolah) { console.error('Isi --sekolah, misalnya --sekolah "SDN 1 Taluk"'); process.exit(1); }
  if (!nama) { console.error('Isi --nama, misalnya --nama "Bu Rina"'); process.exit(1); }
  const now = new Date();
  const tgl = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // n = nama pemegang lisensi (guru, atau nama sekolah untuk lisensi sekolah), s = sekolah
  const payload = { v: 1, n: nama, s: sekolah, t: jenis, d: tgl, id: randomBytes(4).toString('hex').toUpperCase() };
  const body = b64u(JSON.stringify(payload));
  const sig = sign('sha256', Buffer.from(body), { key: loadPrivate(), dsaEncoding: 'ieee-p1363' });
  const code = `PP1.${body}.${b64u(sig)}`;
  const link = `${SITE.replace(/\/?$/, '/')}#pro=${code}`;
  if (!existsSync(LOG)) writeFileSync(LOG, 'tanggal,id,jenis,nama,sekolah,catatan\n');
  const csv = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
  appendFileSync(LOG, [tgl, payload.id, jenis === 's' ? 'sekolah' : 'guru', nama, sekolah, a.catatan].map(csv).join(',') + '\n');
  const pesan = jenis === 's'
    ? `Terima kasih, lisensi Pacu Perahu Pro untuk ${sekolah} sudah aktif.\n\nBagikan link ini ke grup guru ${sekolah}. Setiap guru cukup membukanya sekali di perangkatnya, lalu mengisi namanya sendiri di Identitas rekap:\n${link}\n\nNama sekolah tercetak di setiap rekap. Mohon link ini hanya dibagikan di lingkungan ${sekolah}.`
    : `Terima kasih, lisensi Pacu Perahu Pro untuk ${nama} (${sekolah}) sudah aktif.\n\nBuka link ini sekali di setiap perangkat Anda (laptop, papan interaktif, HP):\n${link}\n\nNama dan sekolah Anda tercetak di setiap rekap, jadi mohon link ini tidak dibagikan.`;
  console.log(`\nLisensi ${jenis === 's' ? 'SEKOLAH' : 'GURU'} ${payload.id}: ${jenis === 's' ? sekolah : `${nama} (${sekolah})`}\n`);
  console.log(pesan);
  return pesan;
}

/** Salin teks ke papan klip Windows (lewat berkas UTF-8 agar huruf tidak rusak). */
function copyToClipboard(text) {
  if (process.platform !== 'win32') return false;
  const f = join(tmpdir(), `pacu-lisensi-${process.pid}.txt`);
  try {
    writeFileSync(f, text, 'utf8');
    execFileSync('powershell', ['-NoProfile', '-Command', `Get-Content -Raw -Encoding UTF8 -LiteralPath '${f}' | Set-Clipboard`], { stdio: 'ignore' });
    return true;
  } catch { return false; } finally { try { unlinkSync(f); } catch { /* abaikan */ } }
}

async function interactive() {
  loadPrivate();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const queue = [];
  const waiting = [];
  rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : queue.push(l)));
  rl.on('close', () => { while (waiting.length) waiting.shift()(null); });
  rl.question = (q) => {
    process.stdout.write(q);
    return new Promise((res) => (queue.length ? res(queue.shift()) : waiting.push(res))).then((l) => {
      if (l === null) { console.log('\nDibatalkan.'); process.exit(1); }
      return l;
    });
  };
  console.log('=== Buat lisensi Pacu Perahu Pro ===\n');
  let j = '';
  while (j !== '1' && j !== '2') j = (await rl.question('Jenis lisensi? 1 = Guru mandiri, 2 = Akun sekolah: ')).trim();
  const a = { jenis: j === '2' ? 'sekolah' : 'guru' };
  if (j === '1') while (!a.nama) a.nama = (await rl.question('Nama guru (contoh: Bu Rina): ')).trim();
  while (!a.sekolah) a.sekolah = (await rl.question('Nama sekolah (contoh: SDN 1 Taluk): ')).trim();
  a.catatan = (await rl.question('Catatan, misalnya no. WA atau no. pesanan lynk.id (boleh kosong): ')).trim();
  rl.close();
  const pesan = makeCode(a);
  console.log(copyToClipboard(pesan) ? '\n>> Pesan dan link sudah tersalin. Tempel (Ctrl+V) di WhatsApp pembeli.' : '\n>> Salin pesan di atas ke WhatsApp pembeli.');
}

function checkCode(code) {
  const [pre, body, sig] = String(code || '').trim().split('.');
  if (pre !== 'PP1' || !body || !sig) { console.log('Format kode salah.'); return; }
  const ok = verify('sha256', Buffer.from(body), { key: createPublicKey(loadPrivate()), dsaEncoding: 'ieee-p1363' }, fromB64u(sig));
  console.log(ok ? 'Kode sah:' : 'Kode TIDAK sah.');
  if (ok) console.log(JSON.parse(fromB64u(body).toString('utf8')));
}

const [cmd, ...rest] = process.argv.slice(2);
const a = args(rest);
if (!cmd) await interactive();
else if (cmd === 'kunci') makeKeys();
else if (cmd === 'buat') makeCode(a);
else if (cmd === 'cek') checkCode(a._?.[0]);
else if (cmd === 'tulis-publik') writePublic(createPublicKey(loadPrivate()));
else console.log('Perintah: (kosong = tanya-jawab) | kunci | buat --nama "..." --sekolah "..." [--jenis sekolah] [--catatan "..."] | cek <kode>');
