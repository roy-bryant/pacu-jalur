import { shuffle, normalizeNum } from './questions.js';

// Panel soal per pemain. Setiap panel menerima sentuhan sendiri (multi-touch lewat pointer events),
// jadi empat siswa bisa menekan bersamaan di papan interaktif.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const FEEDBACK_MS = 650;

function onPress(el, fn) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    fn(e);
  });
  // keyboard tetap bisa (Enter/Spasi)
  el.addEventListener('click', (e) => { if (e.detail === 0) fn(e); });
}

export class Panel {
  constructor(root, index, racer, questions, { onAnswer, sound, now }) {
    this.nowFn = now;
    this.index = index;
    this.racer = racer;
    this.pool = questions;
    this.order = shuffle([...questions.keys()]);
    this.cursor = 0;
    this.onAnswer = onAnswer;
    this.sound = sound;
    this.busy = false;
    this.active = false;

    const el = document.createElement('article');
    el.className = 'panel';
    el.style.setProperty('--c', racer.style.color);
    el.setAttribute('aria-label', `Panel ${racer.name}`);
    el.innerHTML = `
      <div class="panel-head">
        <span class="chip" aria-hidden="true">${racer.style.symbol}</span>
        <span class="panel-name">${esc(racer.name)}</span>
        <span class="panel-combo" aria-live="polite"></span>
        <span class="panel-rank">–</span>
      </div>
      <p class="panel-q"></p>
      <div class="answers"></div>
      <div class="panel-cover"><div><p class="big">Bersiap</p><p class="small">Tunggu aba-aba</p></div></div>`;
    root.appendChild(el);
    this.el = el;
    this.qEl = el.querySelector('.panel-q');
    this.ansEl = el.querySelector('.answers');
    this.rankEl = el.querySelector('.panel-rank');
    this.comboEl = el.querySelector('.panel-combo');
    this.cover = el.querySelector('.panel-cover');
  }

  setCover(big, small = '') {
    if (big == null) { this.cover.hidden = true; return; }
    this.cover.hidden = false;
    this.cover.innerHTML = `<div><p class="big">${big}</p>${small ? `<p class="small">${small}</p>` : ''}</div>`;
  }

  start() {
    this.active = true;
    this.setCover(null);
    this.next();
  }

  stop() { this.active = false; }

  next() {
    if (!this.active || this.racer.finished) return;
    if (this.cursor >= this.order.length) { this.order = shuffle([...this.pool.keys()]); this.cursor = 0; }
    const q = this.pool[this.order[this.cursor++]];
    this.q = q;
    this.busy = false;
    this.racer.qShownAt = this.nowFn();
    this.el.classList.remove('locked');
    this.setCover(null);
    const tag = q.t === 'bs' ? 'Benar atau salah?' : '';
    this.qEl.innerHTML = (tag ? `<span class="panel-tag">${tag}</span>` : '') + esc(q.q);
    this.ansEl.className = 'answers';
    this.ansEl.innerHTML = '';
    if (q.t === 'pg') this.renderPg(q);
    else if (q.t === 'bs') this.renderBs(q);
    else this.renderPad(q);
  }

  renderPg(q) {
    this.ansEl.classList.add('pg');
    const idx = shuffle([0, 1, 2, 3]);
    idx.forEach((oi, pos) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ans';
      b.innerHTML = `<span class="key">${'ABCD'[pos]}</span><span>${esc(q.o[oi])}</span>`;
      b.dataset.ok = oi === q.a ? '1' : '';
      onPress(b, () => this.choose(b, oi === q.a));
      this.ansEl.appendChild(b);
    });
  }

  renderBs(q) {
    this.ansEl.classList.add('bs');
    [[true, 'Benar', CHECK], [false, 'Salah', CROSS]].forEach(([val, label, icon]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ans';
      b.innerHTML = `${icon}<span>${label}</span>`;
      b.dataset.ok = val === q.a ? '1' : '';
      onPress(b, () => this.choose(b, val === q.a));
      this.ansEl.appendChild(b);
    });
  }

  renderPad(q) {
    this.ansEl.classList.add('pad');
    this.ansEl.innerHTML = `<div class="pad-display empty" aria-live="polite"></div><div class="pad-keys"></div>`;
    const disp = this.ansEl.querySelector('.pad-display');
    const keys = this.ansEl.querySelector('.pad-keys');
    let val = '';
    let lastKey = 0;
    const show = () => { disp.textContent = val; disp.classList.toggle('empty', !val); };
    ['1', '2', '3', '4', '5', '6', '⌫', '7', '8', '9', '0', ',', '−', 'OK'].forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = k;
      if (k === 'OK') { b.className = 'ok'; b.setAttribute('aria-label', 'Kirim jawaban'); }
      if (k === '⌫') b.setAttribute('aria-label', 'Hapus satu angka');
      onPress(b, () => {
        if (this.busy) return;
        if (k === '⌫') val = val.slice(0, -1);
        else if (k === '−') val = val.startsWith('-') ? val.slice(1) : `-${val}`;
        else if (k === ',') { if (!val.includes(',')) val += val ? ',' : '0,'; }
        else if (k === 'OK') {
          // pengaman sentuhan ganda: OK yang menempel pada ketukan angka terakhir (< 0,12 detik) diabaikan
          if (!val || val === '-' || performance.now() - lastKey < 120) return;
          const n = normalizeNum(val);
          const ok = q.answers.some((a) => Math.abs(normalizeNum(a) - n) < 1e-9);
          this.choose(disp, ok, q.answers[0]);
          return;
        } else if (val.replace(/[-,]/g, '').length < 9) val += k;
        lastKey = performance.now();
        this.sound.tap();
        show();
      });
      keys.appendChild(b);
    });
  }

  choose(btn, ok, reveal) {
    if (this.busy || !this.active || this.racer.finished) return;
    this.busy = true;
    btn.classList.add(ok ? 'correct' : 'wrong');
    if (!ok) {
      this.ansEl.querySelectorAll('[data-ok="1"]').forEach((b) => b.classList.add('reveal'));
      if (reveal != null) setTimeout(() => { if (this.q && btn.isConnected) btn.textContent = `Jawaban: ${reveal}`; }, 350);
    }
    this.onAnswer(this.index, ok);
    if (ok) {
      setTimeout(() => this.next(), FEEDBACK_MS);
    } else {
      this.el.classList.add('locked');
      setTimeout(() => {
        if (!this.active || this.racer.finished) return;
        this.setCover('Perahu oleng!', 'Lihat jawaban yang benar');
      }, 500);
      setTimeout(() => this.next(), 1700);
    }
  }

  update(rank, total) {
    this.rankEl.textContent = `${rank}/${total}`;
    const c = this.racer.combo;
    this.comboEl.textContent = c >= 2 ? `Combo ×${c}` : '';
    this.comboEl.classList.toggle('on', c >= 2);
  }

  finish(place) {
    this.stop();
    this.el.classList.remove('locked');
    this.el.classList.add('finished');
    this.setCover(`Finis ke-${place}`, `${this.racer.correct} jawaban benar`);
  }

  destroy() { this.stop(); this.el.remove(); }
}
