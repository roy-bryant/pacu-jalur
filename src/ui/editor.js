import { builtinPacks, loadLibrary, saveLibrary, isValidQ, parseTxt, parseJson, toJson, buildPrompt } from '../game/questions.js';

// Pengelola paket soal: daftar paket di kiri, kartu soal yang bisa diketik langsung di kanan,
// dan tab Impor untuk menempel JSON/teks (termasuk hasil AI) dengan pratinjau sebelum disimpan.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ICON = {
  up: '<path d="M12 5l-6 6M12 5l6 6M12 5v14"/>',
  down: '<path d="M12 19l-6-6M12 19l6-6M12 19V5"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>',
  trash: '<path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;
const TYPES = [['pg', 'Pilihan ganda'], ['bs', 'Benar / Salah'], ['is', 'Isian']];

const SAMPLE_JSON = `[
  {"tipe": "pg", "soal": "7 × 8 = …", "opsi": ["54", "56", "58", "64"], "kunci": "B"},
  {"tipe": "bs", "soal": "Pacu Jalur berasal dari Kuantan Singingi.", "kunci": "benar"},
  {"tipe": "is", "soal": "125 + 75 = …", "kunci": "200"}
]`;
const SAMPLE_TXT = `PG | 7 × 8 = … | 54 | 56 | 58 | 64 | B
BS | Pacu Jalur berasal dari Kuantan Singingi. | B
IS | 125 + 75 = … | 200`;

function blankQ(t = 'pg') {
  if (t === 'pg') return { t, q: '', o: ['', '', '', ''], a: -1 };
  if (t === 'bs') return { t, q: '', a: null };
  return { t: 'is', q: '', a: '' };
}

function issues(x) {
  const out = [];
  if (!String(x.q || '').trim()) out.push('Pertanyaan masih kosong');
  if (x.t === 'pg') {
    if (!x.o.every((o) => String(o).trim())) out.push('Isi keempat pilihan');
    if (!(x.a >= 0 && x.a <= 3)) out.push('Pilih kunci jawaban');
  } else if (x.t === 'bs') {
    if (typeof x.a !== 'boolean') out.push('Pilih Benar atau Salah');
  } else if (!String(x.a || '').trim()) out.push('Isi jawaban');
  return out;
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export class Editor {
  constructor(root, { onChange, toast, isPro = () => true, holder = () => '', request = null, onTemp = () => {}, onPro = () => {} }) {
    this.root = root;
    this.onChange = onChange;
    this.toast = toast;
    this.holder = holder;
    this.request = request;
    this.isPro = isPro;
    this.onTemp = onTemp;
    this.onPro = onPro;
    this.builtins = builtinPacks();
    this.lib = [];
    this.current = null; // { id, builtin }
    this.tab = 'soal';
    this.saveTimer = 0;
    this.root.innerHTML = this.shell();
    this.$ = (s) => this.root.querySelector(s);
    this.bind();
  }

  shell() {
    return `
    <div class="editor paper" role="dialog" aria-modal="true" aria-labelledby="edTitle">
      <header class="ed-head">
        <h2 id="edTitle" class="brush">Kelola soal</h2>
        <span class="ed-saved" id="edSaved" role="status"></span>
        <button class="icon-btn" type="button" data-act="close" aria-label="Tutup">${svg('close')}</button>
      </header>
      <div class="ed-body">
        <aside class="ed-side" aria-label="Daftar paket soal">
          <p class="ed-side-label">Paket saya</p>
          <div class="ed-list" id="edMine"></div>
          <button class="btn ghost ed-new" type="button" data-act="new-pack">${svg('plus')} Paket baru</button>
          <p class="ed-side-label">Paket bawaan</p>
          <div class="ed-list" id="edBuiltin"></div>
        </aside>
        <section class="ed-main">
          <p class="ed-free-note">Versi gratis: soal impor hanya dipakai untuk satu balapan dan tidak disimpan.
            <button class="btn primary small" type="button" data-act="go-pro">Simpan dan ubah soal dengan Pro</button></p>
          <div class="ed-pack-head">
            <label class="ed-name-wrap">
              <span class="sr-only">Nama paket</span>
              <input class="ed-name" id="edName" type="text" maxlength="60" />
            </label>
            <div class="ed-pack-actions">
              <button class="btn ghost small" type="button" data-act="dup-pack">Gandakan</button>
              <button class="btn ghost small" type="button" data-act="export-pack">Ekspor JSON</button>
              <button class="btn ghost small danger" type="button" data-act="del-pack">Hapus paket</button>
            </div>
          </div>
          <div class="ed-ro" id="edRo" hidden>
            <span>Paket bawaan tidak bisa diubah langsung.</span>
            <button class="btn primary small" type="button" data-act="dup-pack">Salin ke Paket saya</button>
          </div>
          <div class="tabs" role="tablist">
            <button role="tab" type="button" data-tab="soal" aria-selected="true">Soal <span id="edCount"></span></button>
            <button role="tab" type="button" data-tab="impor" aria-selected="false">Impor</button>
          </div>
          <div class="ed-pane" data-pane="soal">
            <div class="ed-cards" id="edCards"></div>
            <div class="ed-add" id="edAdd">
              <span>Tambah soal:</span>
              <button class="btn ghost small" type="button" data-add="pg">${svg('plus')} Pilihan ganda</button>
              <button class="btn ghost small" type="button" data-add="bs">${svg('plus')} Benar / Salah</button>
              <button class="btn ghost small" type="button" data-add="is">${svg('plus')} Isian</button>
            </div>
          </div>
          <div class="ed-pane ed-import" data-pane="impor" hidden>
            <ol class="steps">
              <li>
                <h3>Siapkan soal</h3>
                <div class="step-grid">
                  <div class="step-box">
                    <h4>Buat dengan AI</h4>
                    <div class="field-row">
                      <label class="field"><span class="field-label">Topik</span><input id="aiTopic" type="text" value="Pecahan" /></label>
                      <label class="field"><span class="field-label">Jenjang</span>
                        <select id="aiGrade"><option>SD kelas 1–3</option><option selected>SD kelas 4–6</option><option>SMP</option><option>SMA/SMK</option></select></label>
                      <label class="field"><span class="field-label">Jumlah</span>
                        <select id="aiCount"><option>10</option><option selected>20</option><option>30</option></select></label>
                      <label class="field"><span class="field-label">Kesulitan</span>
                        <select id="aiDiff"><option>Mudah</option><option selected>Sedang</option><option>Sulit</option></select></label>
                    </div>
                    <button class="btn ghost small" type="button" data-act="copy-prompt">Salin prompt</button>
                    <p class="hint">Tempel prompt ke ChatGPT, Gemini, atau Claude. Salin seluruh jawaban AI, lalu tempel di langkah 2.</p>
                  </div>
                  <div class="step-box">
                    <h4>Dari file</h4>
                    <label class="btn ghost small file-btn">Pilih file .json atau .txt<input type="file" id="edFile" accept=".json,.txt,application/json,text/plain" /></label>
                    <div class="row-gap">
                      <button class="btn ghost small" type="button" data-act="sample-json">Unduh contoh JSON</button>
                      <button class="btn ghost small" type="button" data-act="sample-txt">Unduh contoh teks</button>
                    </div>
                    <p class="hint">Contoh bisa dibuka dan diubah dengan Notepad, lalu dipilih kembali di sini.</p>
                  </div>
                  <div class="step-box ed-request" id="edRequest" hidden>
                    <h4>Minta ke admin</h4>
                    <p class="hint">Butuh soal untuk materi tertentu? Admin membuatkannya gratis untuk pengguna Pro. Isi topik, jenjang, jumlah, dan kesulitan di kotak <b>Buat dengan AI</b>, lalu tekan tombol di bawah.</p>
                    <button class="btn ghost small" type="button" data-act="request">Kirim permintaan lewat Instagram</button>
                    <p class="hint">Pesan permintaan tersalin. Tempel di DM <span id="edReqHandle"></span>, tambahkan catatan, lalu kirim. Admin membalas dengan file JSON untuk dibuka di <b>Dari file</b>.</p>
                  </div>
                </div>
              </li>
              <li>
                <h3>Tempel di sini</h3>
                <textarea id="edPaste" spellcheck="false" placeholder="Tempel JSON atau teks soal di sini…" aria-label="Teks soal yang akan diimpor"></textarea>
              </li>
              <li>
                <h3>Periksa lalu tambahkan</h3>
                <p class="ed-preview-sum" id="edSum">Belum ada soal yang terbaca.</p>
                <ol class="ed-preview" id="edPreview"></ol>
                <div class="row-gap">
                  <button class="btn primary small" type="button" data-act="import-here" id="btnImportHere" disabled>Tambahkan ke paket ini</button>
                  <button class="btn ghost small" type="button" data-act="import-new" id="btnImportNew" disabled>Jadikan paket baru</button>
                </div>
              </li>
            </ol>
            <aside class="guide" aria-labelledby="guideTitle">
              <h3 id="guideTitle">Panduan format JSON</h3>
              <p>File JSON berisi daftar soal di antara <code>[</code> dan <code>]</code>. Setiap soal ditulis di antara <code>{</code> <code>}</code> dan dipisah koma.</p>
              <table class="guide-table">
                <thead><tr><th>Kolom</th><th>Isi</th></tr></thead>
                <tbody>
                  <tr><td><code>tipe</code></td><td><code>pg</code> pilihan ganda, <code>bs</code> benar/salah, <code>is</code> isian</td></tr>
                  <tr><td><code>soal</code></td><td>Teks pertanyaan</td></tr>
                  <tr><td><code>opsi</code></td><td>Khusus <code>pg</code>: tepat 4 pilihan</td></tr>
                  <tr><td><code>kunci</code></td><td><code>pg</code>: huruf A–D. <code>bs</code>: <code>benar</code> atau <code>salah</code>. <code>is</code>: jawabannya</td></tr>
                </tbody>
              </table>
              <pre><code>${esc(SAMPLE_JSON)}</code></pre>
              <ul>
                <li>Isian dengan jawaban angka dijawab siswa lewat papan angka.</li>
                <li>Isian dengan jawaban kata otomatis diubah menjadi pilihan ganda.</li>
                <li>Jika ada beberapa jawaban benar, pisahkan dengan <code>/</code>, misalnya <code>0,5/0.5</code>.</li>
                <li>Teks sebelum <code>[</code> atau sesudah <code>]</code>, misalnya kalimat pembuka dari AI, otomatis diabaikan.</li>
                <li>Format teks juga diterima: <code>PG | soal | A | B | C | D | kunci</code>, satu soal per baris. Bisa disalin dari Excel.</li>
              </ul>
            </aside>
          </div>
        </section>
      </div>
    </div>`;
  }

  /* ---------- buka / tutup ---------- */
  open(packKey) {
    const free = !this.isPro();
    this.root.querySelector('.editor').classList.toggle('free', free);
    this.$('#edTitle').textContent = free ? 'Impor soal' : 'Kelola soal';
    this.$('#btnImportNew').textContent = free ? 'Pakai untuk balapan' : 'Jadikan paket baru';
    this.$('#btnImportNew').classList.toggle('primary', free);
    this.$('#btnImportNew').classList.toggle('ghost', !free);
    this.$('#edRequest').hidden = free || !this.request;
    if (this.request) this.$('#edReqHandle').textContent = this.request.handle;
    this.lib = loadLibrary();
    let sel = null;
    if (packKey && packKey.startsWith('u:')) sel = { id: packKey.slice(2), builtin: false };
    else if (packKey) sel = { id: packKey, builtin: true };
    if (!sel || (!sel.builtin && !this.lib.some((p) => p.id === sel.id))) {
      sel = this.lib.length ? { id: this.lib[0].id, builtin: false } : { id: this.builtins[0].id, builtin: true };
    }
    this.current = sel;
    this.setTab(free ? 'impor' : 'soal');
    this.renderAll();
    this.root.hidden = false;
    this.$('#edSaved').textContent = '';
  }

  close() {
    this.flush();
    this.root.hidden = true;
    this.onChange(this.current && !this.current.builtin ? `u:${this.current.id}` : null);
  }

  pack() {
    if (!this.current) return null;
    return this.current.builtin
      ? this.builtins.find((p) => p.id === this.current.id)
      : this.lib.find((p) => p.id === this.current.id);
  }

  /* ---------- simpan otomatis ---------- */
  dirty() {
    clearTimeout(this.saveTimer);
    this.$('#edSaved').textContent = 'Menyimpan…';
    this.saveTimer = setTimeout(() => this.flush(), 400);
    this.updateCount();
  }
  flush() {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    const ok = saveLibrary(this.lib);
    this.$('#edSaved').textContent = ok ? 'Tersimpan di perangkat ini' : 'Gagal menyimpan: penyimpanan peramban penuh atau diblokir';
  }

  /* ---------- render ---------- */
  renderAll() {
    this.renderSide();
    this.renderHead();
    this.renderCards();
    this.renderPreview();
  }

  renderSide() {
    const item = (p, builtin) => {
      const active = this.current && this.current.builtin === builtin && this.current.id === p.id;
      const n = p.list.filter(isValidQ).length;
      return `<button type="button" class="ed-item${active ? ' on' : ''}" data-pack="${esc(p.id)}" data-builtin="${builtin ? 1 : 0}" aria-current="${active}">
        <span class="ed-item-name">${esc(p.name || 'Tanpa nama')}</span><span class="ed-item-n">${n}</span></button>`;
    };
    this.$('#edMine').innerHTML = this.lib.length ? this.lib.map((p) => item(p, false)).join('') : '<p class="ed-empty">Belum ada. Buat paket baru atau salin paket bawaan.</p>';
    this.$('#edBuiltin').innerHTML = this.builtins.map((p) => item(p, true)).join('');
  }

  renderHead() {
    const p = this.pack();
    const ro = this.current.builtin;
    const name = this.$('#edName');
    name.value = p.name;
    name.readOnly = ro;
    this.$('#edRo').hidden = !ro;
    this.root.querySelectorAll('[data-act="del-pack"]').forEach((b) => { b.hidden = ro; });
    this.root.querySelector('.ed-pack-actions [data-act="dup-pack"]').hidden = ro;
    this.$('#edAdd').hidden = ro;
    this.$('#btnImportHere').hidden = ro;
    this.updateCount();
  }

  updateCount() {
    const p = this.pack();
    const ok = p.list.filter(isValidQ).length;
    const bad = p.list.length - ok;
    this.$('#edCount').textContent = bad ? `(${ok} siap · ${bad} belum lengkap)` : `(${ok})`;
    const side = this.root.querySelector('.ed-item.on .ed-item-n');
    if (side) side.textContent = ok;
  }

  renderCards() {
    const p = this.pack();
    const ro = this.current.builtin;
    const box = this.$('#edCards');
    if (!p.list.length) {
      box.innerHTML = '<div class="ed-blank"><p>Paket ini belum berisi soal.</p><p class="hint">Tambah soal satu per satu dengan tombol di bawah, atau buka tab Impor untuk menempel banyak soal sekaligus.</p></div>';
      return;
    }
    box.innerHTML = p.list.map((x, i) => this.cardHtml(x, i, ro)).join('');
  }

  cardHtml(x, i, ro) {
    const dis = ro ? 'disabled' : '';
    const iss = issues(x);
    const typeSeg = TYPES.map(([t, label]) => `<button type="button" role="radio" aria-checked="${x.t === t}" data-type="${t}" ${dis}>${label}</button>`).join('');
    let body = '';
    if (x.t === 'pg') {
      body = `<div class="qopts" role="radiogroup" aria-label="Kunci jawaban soal ${i + 1}">${x.o.map((o, k) => `
        <div class="qopt${x.a === k ? ' key' : ''}">
          <button type="button" class="qkey" role="radio" aria-checked="${x.a === k}" aria-label="Jadikan ${'ABCD'[k]} kunci jawaban" data-key="${k}" ${dis}>${'ABCD'[k]}</button>
          <input type="text" data-opt="${k}" value="${esc(o)}" placeholder="Pilihan ${'ABCD'[k]}" ${dis} />
        </div>`).join('')}</div>
        <p class="qhelp">Klik huruf untuk menandai kunci jawaban.</p>`;
    } else if (x.t === 'bs') {
      body = `<div class="qbs" role="radiogroup" aria-label="Kunci jawaban soal ${i + 1}">
        <button type="button" role="radio" aria-checked="${x.a === true}" data-bs="1" ${dis}>Benar</button>
        <button type="button" role="radio" aria-checked="${x.a === false}" data-bs="0" ${dis}>Salah</button></div>`;
    } else {
      body = `<input class="qans" type="text" data-ans value="${esc(x.a)}" placeholder="Jawaban, misalnya 200" ${dis} />
        <p class="qhelp">Jawaban angka diketik siswa di papan angka. Jawaban kata diubah menjadi pilihan ganda. Pisahkan jawaban lain yang juga benar dengan /.</p>`;
    }
    return `<article class="qcard${iss.length ? ' warn' : ''}" data-i="${i}">
      <div class="qcard-head">
        <span class="qnum">${i + 1}</span>
        <div class="seg-mini" role="radiogroup" aria-label="Jenis soal ${i + 1}">${typeSeg}</div>
        ${ro ? '' : `<div class="qtools">
          <button type="button" class="icon-btn sm" data-q="up" aria-label="Naikkan soal ${i + 1}" ${i === 0 ? 'disabled' : ''}>${svg('up')}</button>
          <button type="button" class="icon-btn sm" data-q="down" aria-label="Turunkan soal ${i + 1}">${svg('down')}</button>
          <button type="button" class="icon-btn sm" data-q="dup" aria-label="Gandakan soal ${i + 1}">${svg('copy')}</button>
          <button type="button" class="icon-btn sm danger" data-q="del" aria-label="Hapus soal ${i + 1}">${svg('trash')}</button>
        </div>`}
      </div>
      <textarea class="qtext" rows="2" data-qtext placeholder="Tulis pertanyaan…" aria-label="Pertanyaan ${i + 1}" ${dis}>${esc(x.q)}</textarea>
      ${body}
      <p class="qwarn" role="status">${iss.length ? esc(iss.join(' · ')) : ''}</p>
    </article>`;
  }

  refreshCard(i) {
    const p = this.pack();
    const el = this.root.querySelector(`.qcard[data-i="${i}"]`);
    if (!el) return;
    const iss = issues(p.list[i]);
    el.classList.toggle('warn', iss.length > 0);
    el.querySelector('.qwarn').textContent = iss.join(' · ');
  }

  replaceCard(i) {
    const el = this.root.querySelector(`.qcard[data-i="${i}"]`);
    if (!el) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = this.cardHtml(this.pack().list[i], i, this.current.builtin);
    el.replaceWith(tmp.firstElementChild);
  }

  setTab(name) {
    this.tab = name;
    this.root.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    this.root.querySelectorAll('.ed-pane').forEach((p) => { p.hidden = p.dataset.pane !== name; });
  }

  /* ---------- impor ---------- */
  parsePaste() {
    const txt = this.$('#edPaste').value.trim();
    if (!txt) return { list: [], err: '' };
    if (txt.includes('[') && txt.includes('{')) {
      try { return { list: parseJson(txt), err: '' }; } catch (e) { return { list: [], err: `JSON belum benar: ${e.message}` }; }
    }
    const list = parseTxt(txt);
    const lines = txt.split(/\r?\n/).filter((l) => l.trim()).length;
    return { list, err: '', skipped: Math.max(0, lines - list.length) };
  }

  renderPreview() {
    const { list, err, skipped } = this.parsePaste();
    const sum = this.$('#edSum');
    const prev = this.$('#edPreview');
    const n = (t) => list.filter((x) => x.t === t).length;
    if (err) { sum.textContent = err; sum.className = 'ed-preview-sum bad'; }
    else if (!list.length) { sum.textContent = this.$('#edPaste').value.trim() ? 'Belum ada soal yang terbaca. Periksa formatnya dengan panduan di samping.' : 'Belum ada soal yang terbaca.'; sum.className = 'ed-preview-sum'; }
    else {
      sum.textContent = `${list.length} soal terbaca: ${n('pg')} pilihan ganda, ${n('bs')} benar/salah, ${n('is')} isian.${skipped ? ` ${skipped} baris dilewati karena formatnya tidak dikenali.` : ''}`;
      sum.className = 'ed-preview-sum ok';
    }
    prev.innerHTML = list.slice(0, 6).map((x) => {
      const key = x.t === 'pg' ? `${'ABCD'[x.a]}. ${x.o[x.a]}` : x.t === 'bs' ? (x.a ? 'Benar' : 'Salah') : x.a;
      return `<li><span class="tag">${x.t === 'pg' ? 'PG' : x.t === 'bs' ? 'B/S' : 'Isian'}</span> ${esc(x.q)} <b>→ ${esc(key)}</b></li>`;
    }).join('') + (list.length > 6 ? `<li class="more">dan ${list.length - 6} soal lainnya</li>` : '');
    this.$('#btnImportHere').disabled = !list.length;
    this.$('#btnImportNew').disabled = !list.length;
    this.parsed = list;
  }

  newPack(name, list = []) {
    const id = `p${Date.now().toString(36)}`;
    let nm = name;
    let k = 2;
    while (this.lib.some((p) => p.name === nm)) nm = `${name} (${k++})`;
    this.lib.unshift({ id, name: nm, list });
    this.current = { id, builtin: false };
    this.dirty();
    return id;
  }

  /* ---------- event ---------- */
  bind() {
    const r = this.root;
    r.addEventListener('pointerdown', (e) => { if (e.target === r) this.close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !r.hidden) this.close(); });

    r.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const p = this.pack();
      const card = b.closest('.qcard');
      const i = card ? Number(card.dataset.i) : -1;

      if (b.dataset.pack) {
        this.flush();
        this.current = { id: b.dataset.pack, builtin: b.dataset.builtin === '1' };
        this.renderAll();
        return;
      }
      if (b.dataset.tab) { this.setTab(b.dataset.tab); return; }
      if (b.dataset.add) {
        p.list.push(blankQ(b.dataset.add));
        this.renderCards();
        this.dirty();
        const last = r.querySelector('.qcard:last-child');
        last?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        last?.querySelector('.qtext')?.focus({ preventScroll: true });
        return;
      }
      if (card && b.dataset.type) {
        const x = p.list[i];
        if (x.t === b.dataset.type) return;
        const nx = blankQ(b.dataset.type);
        nx.q = x.q;
        p.list[i] = nx;
        this.replaceCard(i);
        this.dirty();
        return;
      }
      if (card && b.dataset.key != null) {
        p.list[i].a = Number(b.dataset.key);
        this.replaceCard(i);
        this.dirty();
        return;
      }
      if (card && b.dataset.bs != null) {
        p.list[i].a = b.dataset.bs === '1';
        this.replaceCard(i);
        this.dirty();
        return;
      }
      if (card && b.dataset.q) {
        const L = p.list;
        if (b.dataset.q === 'del') {
          const removed = L.splice(i, 1)[0];
          this.renderCards();
          this.dirty();
          this.toast('Soal dihapus', 'Batalkan', () => { L.splice(i, 0, removed); this.renderCards(); this.dirty(); });
          return;
        }
        if (b.dataset.q === 'dup') L.splice(i + 1, 0, JSON.parse(JSON.stringify(L[i])));
        if (b.dataset.q === 'up' && i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]];
        if (b.dataset.q === 'down' && i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]];
        this.renderCards();
        this.dirty();
        return;
      }

      switch (b.dataset.act) {
        case 'close': this.close(); break;
        case 'new-pack':
          this.flush();
          this.newPack('Paket baru');
          this.renderAll();
          this.$('#edName').select();
          break;
        case 'dup-pack':
          this.flush();
          this.newPack(this.current.builtin ? p.name : `${p.name} (salinan)`, JSON.parse(JSON.stringify(p.list)));
          this.renderAll();
          this.toast('Paket disalin ke Paket saya');
          break;
        case 'del-pack': {
          if (this.current.builtin) break;
          const idx = this.lib.findIndex((x) => x.id === this.current.id);
          const removed = this.lib.splice(idx, 1)[0];
          this.current = this.lib.length ? { id: this.lib[0].id, builtin: false } : { id: this.builtins[0].id, builtin: true };
          this.dirty();
          this.renderAll();
          this.toast(`Paket "${removed.name}" dihapus`, 'Batalkan', () => {
            this.lib.splice(idx, 0, removed);
            this.current = { id: removed.id, builtin: false };
            this.dirty();
            this.renderAll();
          });
          break;
        }
        case 'export-pack':
          download(`${(p.name || 'paket-soal').replace(/[^\w\- ]+/g, '').trim() || 'paket-soal'}.json`, toJson(p.list.filter(isValidQ)), 'application/json');
          break;
        case 'copy-prompt': {
          const text = buildPrompt({ topic: this.$('#aiTopic').value || 'Matematika', grade: this.$('#aiGrade').value, count: this.$('#aiCount').value, diff: this.$('#aiDiff').value });
          navigator.clipboard?.writeText(text).then(() => this.toast('Prompt disalin. Tempel di ChatGPT, Gemini, atau Claude.'), () => this.toast('Gagal menyalin prompt'));
          break;
        }
        case 'sample-json': download('contoh-soal.json', SAMPLE_JSON, 'application/json'); break;
        case 'sample-txt': download('contoh-soal.txt', SAMPLE_TXT, 'text/plain'); break;
        case 'import-here':
          if (this.current.builtin || !this.parsed?.length) break;
          p.list.push(...this.parsed);
          this.afterImport(this.parsed.length);
          break;
        case 'request': {
          if (!this.request) break;
          const text = [
            'Halo admin Pacu Perahu, saya pengguna Pro' + (this.holder() ? ` (${this.holder()})` : '') + '. Mohon dibuatkan soal:',
            `Topik: ${this.$('#aiTopic').value || '-'}`,
            `Jenjang: ${this.$('#aiGrade').value}`,
            `Jumlah: ${this.$('#aiCount').value} soal`,
            `Kesulitan: ${this.$('#aiDiff').value}`,
            'Jenis soal: pilihan ganda / benar-salah / isian',
            'Catatan: ',
          ].join('\n');
          const go = () => window.open(this.request.url, '_blank', 'noopener');
          navigator.clipboard?.writeText(text).then(() => { this.toast(`Pesan tersalin. Tempel di DM ${this.request.handle}.`); go(); }, () => { this.toast('Gagal menyalin pesan'); go(); });
          break;
        }
        case 'go-pro': this.close(); this.onPro('Simpan paket soal dan ubah soal satu per satu dengan Pro.'); break;
        case 'import-new':
          if (!this.parsed?.length) break;
          if (!this.isPro()) {
            const list = [...this.parsed];
            this.$('#edPaste').value = '';
            this.renderPreview();
            this.root.hidden = true;
            this.onTemp(list);
            break;
          }
          this.flush();
          this.newPack('Paket impor', [...this.parsed]);
          this.afterImport(this.parsed.length);
          break;
        default: break;
      }
    });

    r.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'edPaste') { this.renderPreview(); return; }
      if (t.id === 'edName') {
        const p = this.pack();
        if (this.current.builtin) return;
        p.name = t.value;
        const side = r.querySelector('.ed-item.on .ed-item-name');
        if (side) side.textContent = t.value || 'Tanpa nama';
        this.dirty();
        return;
      }
      const card = t.closest('.qcard');
      if (!card || this.current.builtin) return;
      const i = Number(card.dataset.i);
      const x = this.pack().list[i];
      if (t.dataset.qtext != null) x.q = t.value;
      else if (t.dataset.opt != null) x.o[Number(t.dataset.opt)] = t.value;
      else if (t.dataset.ans != null) x.a = t.value;
      this.refreshCard(i);
      this.dirty();
    });

    this.$('#edFile').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => { this.$('#edPaste').value = String(reader.result || ''); this.renderPreview(); };
      reader.readAsText(f);
      e.target.value = '';
    });
  }

  afterImport(n) {
    this.$('#edPaste').value = '';
    this.dirty();
    this.renderAll();
    this.setTab('soal');
    this.toast(`${n} soal ditambahkan`);
  }
}

