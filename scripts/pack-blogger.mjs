// Membungkus dist-single/index.html menjadi potongan HTML yang bisa ditempel di postingan Blogger.
// Isi game dikompres gzip lalu base64, dan dibuka di peramban dengan DecompressionStream
// ke dalam iframe srcdoc, jadi tidak bentrok dengan CSS/JS tema Blogger.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(resolve(root, 'dist-single/index.html'));
const b64 = gzipSync(html, { level: 9 }).toString('base64');

// pecah per 120 karakter agar editor HTML Blogger tidak berat
const lines = b64.match(/.{1,120}/g).join('\n');

const snippet = `<!-- Pacu Perahu: kuis balap papan interaktif. Tempel di mode HTML postingan Blogger. -->
<div id="pacu-perahu-wrap" style="position:relative;width:100%;aspect-ratio:16/9;min-height:420px;background:#0e1513;border-radius:14px;overflow:hidden">
  <p id="pacu-perahu-load" style="position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#f4efe2;font:600 16px system-ui,sans-serif">Memuat Pacu Perahu…</p>
</div>
<script type="text/plain" id="pacu-perahu-data">
${lines}
</script>
<script>
(function () {
  var wrap = document.getElementById('pacu-perahu-wrap');
  var msg = document.getElementById('pacu-perahu-load');
  if (!('DecompressionStream' in window)) {
    msg.textContent = 'Peramban ini terlalu lama. Buka dengan Chrome, Edge, atau Safari terbaru.';
    return;
  }
  var b64 = document.getElementById('pacu-perahu-data').textContent.replace(/\\s+/g, '');
  var bin = atob(b64);
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  new Response(stream).text().then(function (doc) {
    var f = document.createElement('iframe');
    f.title = 'Pacu Perahu';
    f.setAttribute('allow', 'fullscreen; autoplay');
    f.setAttribute('allowfullscreen', '');
    f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0';
    f.srcdoc = doc;
    wrap.appendChild(f);
    msg.remove();
  }).catch(function () { msg.textContent = 'Game gagal dimuat. Muat ulang halaman.'; });
})();
</script>
`;

mkdirSync(resolve(root, 'dist-blogger'), { recursive: true });
const out = resolve(root, 'dist-blogger/pacu-perahu-blogger.html');
writeFileSync(out, snippet);
console.log(`Blogger: ${out} (${(snippet.length / 1024).toFixed(0)} KB, asli ${(html.length / 1024).toFixed(0)} KB)`);
