import './styles.css';
import { World, QUALITY } from './world/scene.js';
import { Race, createRacer, PLAYER_STYLE, GHOST_STYLE } from './game/race.js';
import { Panel } from './game/panels.js';
import * as sound from './game/audio.js';
import { getPacks, prepareQuestions } from './game/questions.js';
import { Editor } from './ui/editor.js';

const $ = (s) => document.querySelector(s);
const app = $('#app');
const LS_SET = 'pacuPerahu.setelan';

/* ---------------- setelan ---------------- */
const defaults = { count: 4, names: ['Pemain 1', 'Pemain 2', 'Pemain 3', 'Pemain 4'], pack: 'campuran', length: 500, quality: 'auto', sound: true, style: 'auto' };
let settings = { ...defaults };
try { settings = { ...defaults, ...JSON.parse(localStorage.getItem(LS_SET) || '{}') }; } catch { /* abaikan */ }
if (settings.pack === 'saya') settings.pack = 'u:saya'; // paket lama "Soal Saya"
const saveSettings = () => { try { localStorage.setItem(LS_SET, JSON.stringify(settings)); } catch { /* abaikan */ } };

function guessQuality() {
  if (settings.quality !== 'auto') return settings.quality;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  return cores <= 4 || mem <= 2 ? 'low' : 'medium';
}

/* ---------------- dunia 3D ---------------- */
const canvas = $('#scene');
let qualityName = guessQuality();
// gaya cat air menyala bawaan, kecuali grafis Ringan (papan interaktif lama)
const paintWanted = () => (settings.style === 'auto' ? qualityName !== 'low' : settings.style === 'paint');
const world = new World(canvas, qualityName, { paint: paintWanted() });

function laneSetup() {
  const n = settings.count;
  const styles = PLAYER_STYLE.slice(0, n);
  if (n === 1) styles.push(GHOST_STYLE);
  return styles;
}

let rebuildTimer = 0;
function rebuildWorld(now = false) {
  clearTimeout(rebuildTimer);
  const run = () => {
    world.setPaint(paintWanted());
    const styles = laneSetup();
    world.build(QUALITY[qualityName], settings.length, styles.length, styles.map((s) => s.color));
    idleRacers = styles.map(() => ({ x: 0, speed: 0, excite: 0.1 }));
  };
  if (now) run(); else rebuildTimer = setTimeout(run, 220);
}
let idleRacers = [];
rebuildWorld(true);

/* ---------------- status permainan ---------------- */
let phase = 'gate'; // gate | trailer | menu | intro | race | ending | podium
let paused = false;
let race = null;
let panels = [];
let phaseT = 0;
let hudT = 0;

const hud = $('#hud');
const hudTrack = $('#hudTrack');
const hudDist = $('#hudDist');
const panelsEl = $('#panels');
const endTimer = $('#endTimer');
const countdownEl = $('#countdown');
let marks = [];

function setPhase(p) {
  phase = p;
  phaseT = 0;
  app.className = `is-${p}`;
}

function toast(msg, actLabel, actFn) {
  const t = $('#toast');
  const act = $('#toastAct');
  $('#toastMsg').textContent = msg;
  act.hidden = !actLabel;
  act.textContent = actLabel || '';
  act.onclick = actLabel ? () => { t.classList.remove('on'); actFn(); } : null;
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), actLabel ? 5000 : 2200);
}

/* ---------------- menu ---------------- */
const segCount = $('#segCount');
const namesEl = $('#names');
const selPack = $('#selPack');
const selLength = $('#selLength');
const selQuality = $('#selQuality');

function renderCount() {
  segCount.innerHTML = '';
  [1, 2, 3, 4].forEach((n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(settings.count === n));
    b.textContent = n;
    b.addEventListener('click', () => {
      settings.count = n;
      saveSettings();
      renderCount();
      renderNames();
      rebuildWorld();
    });
    segCount.appendChild(b);
  });
}

function renderNames() {
  namesEl.innerHTML = '';
  PLAYER_STYLE.forEach((st, i) => {
    const row = document.createElement('label');
    row.className = 'name-row' + (i >= settings.count ? ' off' : '');
    row.style.setProperty('--c', st.color);
    row.innerHTML = `<span class="chip" aria-hidden="true">${st.symbol}</span><input type="text" maxlength="16" aria-label="Nama pemain ${i + 1} (${st.label})">`;
    const input = row.querySelector('input');
    input.value = settings.names[i] || `Pemain ${i + 1}`;
    input.disabled = i >= settings.count;
    input.addEventListener('input', () => { settings.names[i] = input.value.trim() || `Pemain ${i + 1}`; saveSettings(); });
    namesEl.appendChild(row);
  });
}

let packs = getPacks();
function renderPacks() {
  packs = getPacks();
  selPack.innerHTML = '';
  Object.entries(packs).forEach(([key, p]) => {
    const o = document.createElement('option');
    o.value = key;
    o.textContent = `${p.name} · ${p.list.length} soal`;
    selPack.appendChild(o);
  });
  if (!packs[settings.pack]) settings.pack = 'campuran';
  if (!packs[settings.pack].list.length) settings.pack = 'campuran';
  selPack.value = settings.pack;
}
selPack.addEventListener('change', () => { settings.pack = selPack.value; saveSettings(); });
selLength.value = String(settings.length);
selLength.addEventListener('change', () => { settings.length = Number(selLength.value); saveSettings(); rebuildWorld(); });
selQuality.value = settings.quality;
selQuality.addEventListener('change', () => {
  settings.quality = selQuality.value;
  saveSettings();
  qualityName = guessQuality();
  rebuildWorld();
  renderStyle();
  toast(settings.quality === 'auto' ? 'Grafis menyesuaikan perangkat' : `Grafis: ${selQuality.selectedOptions[0].textContent}`);
});

renderCount();
renderNames();
renderPacks();

/* ---------------- layar penuh ---------------- */
function toggleFullscreen() {
  const d = document;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else {
    const el = d.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) req.call(el).catch?.(() => toast('Layar penuh tidak didukung di sini'));
    else toast('Layar penuh tidak didukung di sini');
  }
}
$('#btnFull').addEventListener('click', toggleFullscreen);
$('#btnFull2').addEventListener('click', toggleFullscreen);

/* ---------------- mulai balapan ---------------- */
$('#btnStart').addEventListener('click', startRace);

function startRace() {
  sound.unlock();
  sound.setEnabled(settings.sound);
  sound.startCrowd();
  const questions = prepareQuestions(packs[settings.pack].list);
  if (questions.length < 4) { toast('Paket ini belum cukup soal (minimal 4). Tambahkan lewat Kelola soal.'); return; }

  const styles = laneSetup();
  rebuildWorld(true);
  const racers = styles.map((st, i) => createRacer(st === GHOST_STYLE ? 'Perahu Bayangan' : settings.names[i] || `Pemain ${i + 1}`, st, st === GHOST_STYLE));
  race = new Race(racers, settings.length);

  panels.forEach((p) => p.destroy());
  panelsEl.innerHTML = '';
  const humans = racers.filter((r) => !r.isGhost);
  panelsEl.dataset.n = String(humans.length);
  panelsEl.style.setProperty('--n', humans.length);
  panels = humans.map((r, i) => new Panel(panelsEl, i, r, questions, {
    sound,
    now: () => race.t,
    onAnswer: (idx, ok) => {
      const r2 = race.racers[idx];
      race.answer(idx, ok);
      if (ok) sound.correct(r2.combo); else sound.wrong();
      if (ok && r2.combo >= 3 && r2.combo % 3 === 0) sound.cheer(0.9, 0.2);
    },
  }));

  // penanda di bilah progres
  hudTrack.querySelectorAll('.hud-mark').forEach((m) => m.remove());
  marks = racers.map((r) => {
    const m = document.createElement('span');
    m.className = 'hud-mark';
    m.style.setProperty('--c', r.style.color);
    m.textContent = r.style.symbol;
    m.title = r.name;
    hudTrack.appendChild(m);
    return m;
  });

  $('#menu').hidden = true;
  $('#podium').hidden = true;
  hud.hidden = false;
  panelsEl.hidden = false;
  endTimer.hidden = true;
  paused = false;
  world.setShot('intro');
  setPhase('intro');
}

let countStep = -1;
function runCountdown() {
  // 3,2 detik kamera menyapu ke garis start, lalu 3-2-1-Dayung
  const t = phaseT - 2.2;
  const step = t < 0 ? -1 : Math.floor(t);
  if (step === countStep) return;
  countStep = step;
  if (step < 0) return;
  countdownEl.hidden = false;
  if (step <= 2) {
    countdownEl.innerHTML = `<span>${3 - step}</span>`;
    sound.kentongan(false);
  } else if (step === 3) {
    countdownEl.innerHTML = '<span class="go">Dayung!</span>';
    sound.kentongan(true);
    sound.cheer(1.4, 0.3);
    race.start();
    panels.forEach((p) => p.start());
    world.setShot('race');
    setPhase('race');
    countStep = -1;
    setTimeout(() => { countdownEl.hidden = true; }, 900);
  }
}

function updateHud() {
  const L = race.length;
  const ranks = race.liveRanks();
  const leadX = race.leaderX;
  race.racers.forEach((r, i) => {
    marks[i].style.left = `${Math.min(100, (r.x / L) * 100)}%`;
    marks[i].classList.toggle('lead', ranks[i] === 1);
  });
  hudDist.textContent = leadX >= L ? 'Finis!' : `Sisa ${Math.max(0, Math.ceil(L - leadX))} m`;
  const total = race.racers.length;
  panels.forEach((p) => p.update(ranks[race.racers.indexOf(p.racer)], total));
  const g = race.graceLeft();
  if (g != null && !race.isOver() && race.racers.some((r) => !r.finished && !r.isGhost)) {
    endTimer.hidden = false;
    endTimer.textContent = `Balapan berakhir dalam ${Math.ceil(g)} detik`;
  } else endTimer.hidden = true;
}

function endRace() {
  if (phase !== 'race') return;
  panels.forEach((p) => {
    p.stop();
    if (!p.racer.finished) p.setCover('Waktu habis', `${Math.round(p.racer.x)} m ditempuh`);
  });
  endTimer.hidden = true;
  sound.cheer(2, 0.35);
  setPhase('ending');
}

function showPodium() {
  setPhase('podium');
  world.setShot('podium');
  hud.hidden = true;
  panelsEl.hidden = true;
  const order = race.standings();
  const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('#podiumCards').innerHTML = order.slice(0, 4).map((r, i) => `
    <div class="pcard p${i + 1}" style="--c:${r.style.color}">
      <div class="pos">${i + 1}</div>
      <div class="who">${esc(r.name)}</div>
      <div class="pts">${r.isGhost ? 'Lawan latihan' : `${r.points} poin`}</div>
    </div>`).join('');
  recapRows = order.map((r, i) => {
    const total = r.correct + r.wrong;
    return {
      pos: i + 1, name: r.name, ghost: r.isGhost,
      time: r.finished ? fmt(r.finishTime) : `– (${Math.round(r.x)} m)`,
      correct: r.correct, wrong: r.wrong,
      acc: total ? `${Math.round((r.correct / total) * 100)}%` : '–',
      combo: r.maxCombo, points: r.points, color: r.style.color, symbol: r.style.symbol,
    };
  });
  $('#recapBody').innerHTML = recapRows.map((r) => `
    <tr><td>${r.pos}</td><td><span class="chip" style="--c:${r.color};display:inline-grid;width:24px;height:24px;font-size:12px;vertical-align:middle;margin-right:8px">${r.symbol}</span>${esc(r.name)}</td>
    <td>${r.time}</td><td>${r.ghost ? '–' : r.correct}</td><td>${r.ghost ? '–' : r.wrong}</td><td>${r.ghost ? '–' : r.acc}</td><td>${r.ghost ? '–' : r.combo}</td><td>${r.ghost ? '–' : r.points}</td></tr>`).join('');
  $('#podium').hidden = false;
  const winner = order[0];
  if (winner && !winner.isGhost) sound.finish(1);
}
let recapRows = [];

function recapTable(sep) {
  const head = ['Peringkat', 'Nama', 'Waktu', 'Benar', 'Salah', 'Akurasi', 'Combo terbaik', 'Poin'];
  const rows = recapRows.filter((r) => !r.ghost).map((r) => [r.pos, r.name, r.time, r.correct, r.wrong, r.acc, r.combo, r.points]);
  const cell = (v) => (sep === ',' && /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [head, ...rows].map((row) => row.map(cell).join(sep)).join('\n');
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

$('#btnCopyRecap').addEventListener('click', async () => {
  toast((await copyText(recapTable('\t'))) ? 'Rekap disalin. Tempel di Excel atau Google Sheets.' : 'Gagal menyalin rekap');
});
$('#btnCsv').addEventListener('click', () => {
  const blob = new Blob(['﻿' + recapTable(',')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const d = new Date();
  a.download = `rekap-pacu-perahu-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('#btnAgain').addEventListener('click', startRace);
$('#btnToMenu').addEventListener('click', toMenu);

function toMenu(rebuild = true) {
  panels.forEach((p) => p.destroy());
  panels = [];
  race = null;
  paused = false;
  $('#sheet').hidden = true;
  $('#podium').hidden = true;
  hud.hidden = true;
  panelsEl.hidden = true;
  endTimer.hidden = true;
  countdownEl.hidden = true;
  $('#menu').hidden = false;
  if (rebuild !== false) rebuildWorld(true);
  world.setShot('menu');
  setPhase('menu');
  sound.crowdLevel(0.25);
}

/* ---------------- menu saat balapan ---------------- */
function setPaused(v) {
  paused = v;
  $('#sheet').hidden = !v;
  $('#btnSound').textContent = `Suara: ${settings.sound ? 'nyala' : 'mati'}`;
}
$('#btnMenu').addEventListener('click', () => setPaused(true));
$('#btnResume').addEventListener('click', () => setPaused(false));
$('#btnSound').addEventListener('click', () => {
  settings.sound = !settings.sound;
  saveSettings();
  sound.setEnabled(settings.sound);
  $('#btnSound').textContent = `Suara: ${settings.sound ? 'nyala' : 'mati'}`;
});
$('#btnEnd').addEventListener('click', () => {
  setPaused(false);
  if (phase === 'race') endRace();
  else if (phase === 'intro') toMenu();
});
$('#btnExit').addEventListener('click', toMenu);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (phase === 'race' || phase === 'intro')) setPaused(!paused);
});

/* ---------------- pengaturan ---------------- */
const settingsEl = $('#settings');
const segStyle = $('#segStyle');
const chkSound = $('#chkSound');
function renderStyle() {
  const cur = paintWanted() ? 'paint' : 'plain';
  segStyle.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.style === cur)));
}
segStyle.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  settings.style = b.dataset.style;
  saveSettings();
  renderStyle();
  rebuildWorld();
});
chkSound.checked = settings.sound;
chkSound.addEventListener('change', () => {
  settings.sound = chkSound.checked;
  saveSettings();
  sound.setEnabled(settings.sound);
});
$('#btnSettings').addEventListener('click', () => { chkSound.checked = settings.sound; renderStyle(); settingsEl.hidden = false; });
$('#btnSettingsDone').addEventListener('click', () => { settingsEl.hidden = true; });
settingsEl.addEventListener('pointerdown', (e) => { if (e.target === settingsEl) settingsEl.hidden = true; });
renderStyle();

/* ---------------- kelola soal ---------------- */
const editor = new Editor($('#editor'), {
  toast,
  onChange: (key) => {
    renderPacks();
    if (key && packs[key] && packs[key].list.length >= 4) {
      settings.pack = key;
      saveSettings();
      selPack.value = key;
    }
  },
});
$('#btnEditor').addEventListener('click', () => editor.open(settings.pack));

/* ---------------- gerbang & trailer ---------------- */
const TRAILER_LEN = 14.6;
const TRAILER_CARDS = [
  [0.5, 3.2, 'Batang Kuantan, Riau'],
  [4.0, 6.4, 'Ribuan penonton bersorak'],
  [7.2, 9.6, 'Empat jalur. Satu juara.'],
];
const trailerEl = $('#trailer');
const trailerCard = $('#trailerCard');
const trailerTitle = $('#trailerTitle');
let trailerT = 0;
let trailerRacers = [];
let trailerCue = 0;

function playTrailer() {
  $('#gate').hidden = true;
  $('#menu').hidden = true;
  settingsEl.hidden = true;
  rebuildWorld(true);
  trailerRacers = laneSetup().map(() => ({ x: -42, speed: 5, excite: 0.7 }));
  trailerT = 0;
  trailerCue = 0;
  trailerCard.classList.remove('on');
  trailerTitle.classList.remove('on');
  trailerEl.hidden = false;
  requestAnimationFrame(() => trailerEl.classList.add('on'));
  world.setShot('trailer');
  setPhase('trailer');
  sound.crowdLevel(0.35);
}

function updateTrailer(dt) {
  trailerT += dt;
  const k = Math.min(1, trailerT / TRAILER_LEN);
  // perahu meluncur pelan ke garis start lalu berhenti tepat saat trailer usai
  trailerRacers.forEach((r, i) => {
    r.x = -42 + 42 * (1 - (1 - k) * (1 - k)) - i * 0.8 * (1 - k);
    r.speed = (84 * (1 - k)) / TRAILER_LEN;
  });
  const card = TRAILER_CARDS.find(([a, b]) => trailerT >= a && trailerT < b);
  if (card && trailerCard.textContent !== card[2]) trailerCard.textContent = card[2];
  trailerCard.classList.toggle('on', !!card);
  // isyarat suara per adegan
  if (trailerCue === 0 && trailerT > 3.6) { trailerCue = 1; sound.cheer(1.4, 0.25); sound.crowdLevel(0.7); }
  if (trailerCue === 1 && trailerT > 6.8) { trailerCue = 2; sound.kentongan(false); }
  if (trailerCue === 2 && trailerT > 10.2) { trailerCue = 3; sound.kentongan(true); sound.cheer(1.8, 0.35); trailerTitle.classList.add('on'); }
  if (trailerT >= TRAILER_LEN) endTrailer();
}

function endTrailer() {
  if (phase !== 'trailer') return;
  trailerEl.classList.remove('on');
  trailerTitle.classList.remove('on');
  trailerCard.classList.remove('on');
  setTimeout(() => { if (phase !== 'trailer') trailerEl.hidden = true; }, 700);
  sound.crowdLevel(0.25);
  idleRacers = trailerRacers.map((r) => ({ x: r.x, speed: 0, excite: 0.1 }));
  toMenu(false);
}

$('#btnGate').addEventListener('click', () => {
  sound.unlock();
  sound.setEnabled(settings.sound);
  sound.startCrowd();
  playTrailer();
});
$('#btnSkip').addEventListener('click', endTrailer);
$('#btnTrailer').addEventListener('click', playTrailer);
/* ---------------- loop utama ---------------- */
let last = performance.now();
let fpsAcc = 0;
let fpsFrames = 0;
let autoChecked = settings.quality !== 'auto';
let first = true;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (document.hidden) return;

  if (!paused) phaseT += dt;
  const viewTop = phase === 'race' || phase === 'intro' || phase === 'ending' ? panelsEl.offsetHeight / window.innerHeight : 0;

  if (phase === 'intro' && !paused) runCountdown();
  if (phase === 'trailer') updateTrailer(dt);

  if (race && (phase === 'race' || phase === 'ending') && !paused) {
    const done = race.step(dt);
    done.forEach((i) => {
      const r = race.racers[i];
      const panel = panels.find((p) => p.racer === r);
      if (panel) panel.finish(r.place);
      if (!r.isGhost) { sound.finish(r.place); toast(`${r.name} finis ke-${r.place}!`); }
    });
    if (phase === 'race') {
      hudT -= dt;
      if (hudT <= 0) { updateHud(); hudT = 0.2; }
      if (race.leaderX > race.length - 45) world.setShot('finish');
      sound.crowdLevel(Math.min(1, 0.3 + race.leaderX / race.length * 0.7));
      if (race.isOver()) endRace();
    } else if (phaseT > 3) showPodium();
  }

  const racers = race ? race.racers : phase === 'trailer' ? trailerRacers : idleRacers;
  world.update(paused ? 0 : dt, racers, { viewTop });

  if (first) { first = false; $('#loading').classList.add('done'); }

  // grafis otomatis: turunkan bila perangkat berat di menu
  if (!autoChecked && (phase === 'menu' || phase === 'gate') && phaseT > 1) {
    fpsAcc += dt;
    fpsFrames++;
    if (fpsAcc > 4) {
      autoChecked = true;
      const fps = fpsFrames / fpsAcc;
      if (fps < 38 && qualityName !== 'low') { qualityName = 'low'; rebuildWorld(true); toast('Grafis diringankan agar lancar'); }
    }
  }
}
requestAnimationFrame(frame);

/* ---------------- offline ---------------- */
if (!__SINGLE__ && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// cegah menu klik kanan / tekan lama di papan sentuh
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('textarea, input')) e.preventDefault(); });
