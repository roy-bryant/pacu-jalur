import './styles.css';
import { World, QUALITY } from './world/scene.js';
import { Race, createRacer, PLAYER_STYLE, GHOST_STYLE } from './game/race.js';
import { Panel } from './game/panels.js';
import * as sound from './game/audio.js';
import * as music from './game/music.js';
import './game/paket-folder.js';
import { getPacks, prepareQuestions } from './game/questions.js';
import { Editor } from './ui/editor.js';
import { recapPdf } from './export/pdf.js';
import { recapXlsx } from './export/xlsx.js';
import * as pro from './pro/license.js';

const $ = (s) => document.querySelector(s);
const app = $('#app');
const LS_SET = 'pacuPerahu.setelan';

/* ---------------- setelan ---------------- */
const defaults = { count: 4, names: ['Pemain 1', 'Pemain 2', 'Pemain 3', 'Pemain 4'], pack: 'campuran', length: 500, quality: 'auto', sound: true, style: 'auto', panel: 'sedang', cam: 'cinema', crowd: 'meriah', musicVol: 0.6, identity: { guru: '', sekolah: '', kelas: '', mapel: '' } };
let settings = { ...defaults };
try { settings = { ...defaults, ...JSON.parse(localStorage.getItem(LS_SET) || '{}') }; } catch { /* abaikan */ }
settings.identity = { ...defaults.identity, ...(settings.identity || {}) };
if (settings.pack === 'saya') settings.pack = 'u:saya'; // paket lama "Soal Saya"
const savedPack = settings.pack; // dipulihkan setelah lisensi Pro terbaca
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
world.setBoomHandler(() => sound.firework());
world.setCameraMode(settings.cam);
sound.setCrowdStyle(settings.crowd);
music.setVolume(settings.musicVol);
function applySound() {
  sound.setEnabled(settings.sound);
  music.setEnabled(settings.sound);
}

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
let phase = 'gate'; // gate | trailer | menu | intro | race | ending | champion | podium
let paused = false;
let race = null;
let panels = [];
let phaseT = 0;
let hudT = 0;

const hud = $('#hud');
const hudTrack = $('#hudTrack');
const hudDist = $('#hudDist');
const panelsEl = $('#panels');
panelsEl.dataset.size = settings.panel;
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
    const locked = !pro.isPro() && n > pro.FREE_MAX_PLAYERS;
    b.classList.toggle('pro-lock', locked);
    if (locked) b.setAttribute('aria-label', `${n} pemain, khusus Pro`);
    b.addEventListener('click', () => {
      if (!pro.isPro() && n > pro.FREE_MAX_PLAYERS) { openPro(`Versi gratis untuk 1–${pro.FREE_MAX_PLAYERS} pemain. Balapan 3–4 pemain ada di Pro.`); return; }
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

// Versi gratis: soal hasil impor hanya untuk satu balapan, tidak pernah disimpan.
const TEMP_KEY = 'tmp';
let tempPack = null; // { name, list, used }
let packs = getPacks();
const packAllowed = (key) => pro.isPro() || key === TEMP_KEY || pro.FREE_PACKS.includes(key) || !!packs[key]?.free;
function renderPacks() {
  packs = getPacks();
  if (tempPack) packs = { [TEMP_KEY]: tempPack, ...packs };
  selPack.innerHTML = '';
  Object.entries(packs).forEach(([key, p]) => {
    const o = document.createElement('option');
    o.value = key;
    const locked = !packAllowed(key);
    o.disabled = locked;
    o.textContent = `${p.name} · ${p.list.length} soal${locked ? ' · Pro' : ''}`;
    selPack.appendChild(o);
  });
  if (!packs[settings.pack] || !packAllowed(settings.pack) || !packs[settings.pack].list.length) settings.pack = 'campuran';
  selPack.value = settings.pack;
  $('#btnEditor').textContent = pro.isPro() ? 'Kelola soal' : 'Impor soal';
}
selPack.addEventListener('change', () => { settings.pack = selPack.value; if (selPack.value !== TEMP_KEY) saveSettings(); });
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
  applySound();
  sound.startCrowd();
  if (!packAllowed(settings.pack)) { openPro('Paket soal ini khusus Pro.'); return; }
  const questions = prepareQuestions(packs[settings.pack].list);
  if (questions.length < 4) { toast(`Paket ini belum cukup soal (minimal 4). Tambahkan lewat ${pro.isPro() ? 'Kelola soal' : 'Impor soal'}.`); return; }
  if (!pro.isPro() && settings.count > pro.FREE_MAX_PLAYERS) { settings.count = pro.FREE_MAX_PLAYERS; renderCount(); renderNames(); }
  if (settings.pack === TEMP_KEY) tempPack.used = true;

  const styles = laneSetup();
  rebuildWorld(true);
  const racers = styles.map((st, i) => createRacer(st === GHOST_STYLE ? 'Perahu Bayangan' : settings.names[i] || `Pemain ${i + 1}`, st, st === GHOST_STYLE));
  race = new Race(racers, settings.length);
  raceInfo = { paket: packs[settings.pack].name, lintasan: `${settings.length} m` };

  buildTags(racers);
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
  podiumTimers.forEach(clearTimeout);
  champEl.hidden = true;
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
  tagRanks = ranks;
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

const fmtTime = (sec) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`;
const escHtml = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let raceInfo = { paket: '', lintasan: '' };

/* ---------------- pengumuman juara ---------------- */
const champEl = $('#champion');
let champStep = 0;

function showChampion() {
  const winner = race.standings()[0];
  // perahu bayangan menang: langsung ke hasil, tanpa pesta
  if (!winner || winner.isGhost) { showPodium(); return; }
  setPhase('champion');
  hud.hidden = true;
  panelsEl.hidden = true;
  world.celebrate(race.racers.indexOf(winner));
  world.setShot('champion');
  $('#champName').textContent = winner.name;
  $('#champStats').textContent = `${winner.finished ? fmtTime(winner.finishTime) : `${Math.round(winner.x)} m`} · ${winner.correct} benar · ${winner.points} poin`;
  champEl.className = 'champion';
  champEl.hidden = false;
  champStep = 0;
  requestAnimationFrame(() => champEl.classList.add('on'));
  sound.crowdLevel(0.5);
}

function updateChampion() {
  if (champStep === 0 && phaseT > 0.5) { champStep = 1; champEl.classList.add('s1'); sound.drumroll(1.6); }
  if (champStep === 1 && phaseT > 2.15) { champStep = 2; champEl.classList.add('s2'); sound.fanfare(); sound.crowdLevel(1); }
  if (champStep === 2 && phaseT > 8) showPodium();
}

function hideChampion() {
  champEl.classList.remove('on');
  setTimeout(() => { if (phase !== 'champion') { champEl.hidden = true; champEl.className = 'champion'; } }, 600);
}
$('#btnChampSkip').addEventListener('click', () => { if (phase === 'champion') showPodium(); });

/* ---------------- podium ---------------- */
const CROWN = '<svg class="crown" viewBox="0 0 70 50" aria-hidden="true"><path d="M5 44 2 12l17 14L35 3l16 23 17-14-3 32z" fill="#f2c14e" stroke="#2b2420" stroke-width="3" stroke-linejoin="round"/><circle cx="35" cy="30" r="5" fill="#e2553f" stroke="#2b2420" stroke-width="2.5"/></svg>';
let podiumTimers = [];

function showPodium() {
  const fromChampion = phase === 'champion';
  if (fromChampion) hideChampion();
  setPhase('podium');
  world.setShot('podium');
  hud.hidden = true;
  panelsEl.hidden = true;
  const order = race.standings();
  const winner = order[0];
  if (winner && !winner.isGhost && world.champ < 0) world.celebrate(race.racers.indexOf(winner));
  const medal = ['Juara 1', 'Juara 2', 'Juara 3', 'Juara 4'];
  $('#podiumTitle').textContent = winner && !winner.isGhost ? 'Para juara' : 'Hasil balapan';
  $('#podiumCards').innerHTML = order.slice(0, 4).map((r, i) => `
    <div class="pcard p${i + 1}" style="--c:${r.style.color}">
      ${i === 0 && !r.isGhost ? CROWN : ''}
      <div class="pos">${i + 1}</div>
      <div class="who">${escHtml(r.name)}</div>
      <div class="pts">${r.isGhost ? 'Lawan latihan' : `${r.points} poin`}</div>
      ${r.isGhost ? '' : `<span class="medal">${medal[i]}</span>`}
    </div>`).join('');
  recapRows = order.map((r, i) => {
    const total = r.correct + r.wrong;
    const accNum = total ? Math.round((r.correct / total) * 100) : 0;
    return {
      pos: i + 1, name: r.name, ghost: r.isGhost, finished: r.finished,
      time: r.finished ? fmtTime(r.finishTime) : `– (${Math.round(r.x)} m)`,
      correct: r.correct, wrong: r.wrong,
      acc: total ? `${accNum}%` : '–', accNum: total ? accNum : '–',
      combo: r.maxCombo, points: r.points, color: r.style.color, symbol: r.style.symbol,
    };
  });
  $('#recapBody').innerHTML = recapRows.map((r) => `
    <tr><td>${r.pos}</td><td><span class="chip" style="--c:${r.color};display:inline-grid;width:24px;height:24px;font-size:12px;vertical-align:middle;margin-right:8px">${r.symbol}</span>${escHtml(r.name)}</td>
    <td>${r.time}</td><td>${r.ghost ? '–' : r.correct}</td><td>${r.ghost ? '–' : r.wrong}</td><td>${r.ghost ? '–' : r.acc}</td><td>${r.ghost ? '–' : r.combo}</td><td>${r.ghost ? '–' : r.points}</td></tr>`).join('');
  const mark = $('#proMark');
  mark.hidden = !pro.isPro();
  mark.textContent = pro.isPro() ? `Pacu Perahu Pro · Lisensi: ${pro.holderText()}` : '';
  const podium = $('#podium');
  podium.classList.remove('done');
  podium.hidden = false;

  // kartu muncul dari urutan terakhir, juara 1 paling akhir
  podiumTimers.forEach(clearTimeout);
  podiumTimers = [];
  const cards = [...podium.querySelectorAll('.pcard')];
  const reveal = cards.slice(1).reverse();
  reveal.forEach((c, k) => podiumTimers.push(setTimeout(() => { c.classList.add('show'); sound.reveal(k); }, 350 + k * 450)));
  const tFirst = 350 + reveal.length * 450 + 350;
  podiumTimers.push(setTimeout(() => {
    if (cards[0]) cards[0].classList.add('show');
    if (winner && !winner.isGhost) { sound.reveal(4); sound.cheer(2.5, 0.4); if (!fromChampion) sound.fanfare(); }
  }, tFirst));
  podiumTimers.push(setTimeout(() => podium.classList.add('done'), tFirst + 700));
}
let recapRows = [];

function recapTable(sep) {
  const head = ['Peringkat', 'Nama', 'Waktu', 'Benar', 'Salah', 'Akurasi', 'Combo terbaik', 'Poin'];
  const rows = recapRows.filter((r) => !r.ghost).map((r) => [r.pos, r.name, r.time, r.correct, r.wrong, r.acc, r.combo, r.points]);
  return [head, ...rows].map((row) => row.join(sep)).join('\n');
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

/* ---------------- identitas & ekspor rekap ---------------- */
const identityEl = $('#identity');
const idFields = { guru: $('#idGuru'), sekolah: $('#idSekolah'), kelas: $('#idKelas'), mapel: $('#idMapel') };
let pendingExport = null;

// Identitas yang dipakai rekap: kolom yang dikunci lisensi Pro menimpa isian guru.
const identity = () => ({ ...settings.identity, ...pro.lockedIdentity() });
const identityComplete = () => Object.values(identity()).every((v) => String(v).trim());
function renderIdentity() {
  const id = identity();
  const parts = [id.kelas, id.mapel, id.sekolah].filter((v) => v.trim());
  $('#identitySum').textContent = parts.length ? parts.join(' · ') : 'Belum diisi';
  $('#btnIdentity').classList.toggle('empty', !parts.length);
}
function openIdentity(exportKind = null) {
  pendingExport = exportKind;
  const locked = pro.lockedIdentity();
  Object.entries(idFields).forEach(([k, el]) => {
    el.value = locked[k] ?? settings.identity[k];
    el.readOnly = k in locked;
    el.title = k in locked ? 'Sesuai lisensi Pro, tidak bisa diubah' : '';
  });
  $('#idLockNote').hidden = !Object.keys(locked).length;
  $('#btnIdentitySave').textContent = exportKind ? `Simpan & unduh ${exportKind === 'pdf' ? 'PDF' : 'Excel'}` : 'Simpan';
  $('#btnIdentitySkip').hidden = !exportKind;
  identityEl.hidden = false;
  const empty = Object.values(idFields).find((el) => !el.readOnly && !el.value.trim());
  (empty || idFields.guru).focus();
}
function closeIdentity() { identityEl.hidden = true; pendingExport = null; }
$('#identityForm').addEventListener('submit', (e) => {
  e.preventDefault();
  Object.entries(idFields).forEach(([k, el]) => { if (!el.readOnly) settings.identity[k] = el.value.trim(); });
  saveSettings();
  renderIdentity();
  const kind = pendingExport;
  closeIdentity();
  if (kind) downloadRecap(kind);
  else toast('Identitas rekap disimpan');
});
$('#btnIdentitySkip').addEventListener('click', () => { const kind = pendingExport; closeIdentity(); downloadRecap(kind); });
identityEl.addEventListener('pointerdown', (e) => { if (e.target === identityEl) closeIdentity(); });
$('#btnIdentity').addEventListener('click', () => openIdentity());
renderIdentity();

function downloadRecap(kind) {
  const rows = recapRows.filter((r) => !r.ghost);
  const d = new Date();
  const info = {
    ...identity(),
    tanggal: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
    paket: raceInfo.paket,
    lintasan: raceInfo.lintasan,
    jumlahSoal: rows.reduce((n, r) => n + r.correct + r.wrong, 0),
    lisensi: pro.holderText(),
  };
  const bytes = kind === 'pdf' ? recapPdf(info, rows) : recapXlsx(info, rows);
  const type = kind === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const slug = [info.kelas, info.mapel].filter(Boolean).join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = `rekap-pacu-perahu${slug ? `-${slug}` : ''}-${stamp}.${kind === 'pdf' ? 'pdf' : 'xlsx'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(kind === 'pdf' ? 'Rekap PDF diunduh' : 'Rekap Excel diunduh');
}
const exportRecap = (kind) => {
  if (!pro.isPro()) { openPro('Rekap PDF dan Excel ada di Pro. Di versi gratis, pakai Salin rekap lalu tempel di Excel atau Google Sheets.'); return; }
  if (identityComplete()) downloadRecap(kind); else openIdentity(kind);
};
$('#btnPdf').addEventListener('click', () => exportRecap('pdf'));
$('#btnXlsx').addEventListener('click', () => exportRecap('xlsx'));
$('#btnAgain').addEventListener('click', startRace);
$('#btnToMenu').addEventListener('click', toMenu);

function toMenu(rebuild = true) {
  buildTags([]);
  panels.forEach((p) => p.destroy());
  panels = [];
  race = null;
  paused = false;
  $('#sheet').hidden = true;
  $('#podium').hidden = true;
  podiumTimers.forEach(clearTimeout);
  champEl.hidden = true;
  hud.hidden = true;
  panelsEl.hidden = true;
  endTimer.hidden = true;
  countdownEl.hidden = true;
  $('#menu').hidden = false;
  if (tempPack?.used) {
    tempPack = null;
    settings.pack = 'campuran';
    renderPacks();
    toast('Soal impor sudah dipakai dan dihapus. Simpan soal dengan Pro.', 'Lihat Pro', () => openPro());
  }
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
  applySound();
  $('#btnSound').textContent = `Suara: ${settings.sound ? 'nyala' : 'mati'}`;
});
$('#btnEnd').addEventListener('click', () => {
  setPaused(false);
  if (phase === 'race') endRace();
  else if (phase === 'intro') toMenu();
});
$('#btnExit').addEventListener('click', toMenu);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#howto').hidden) { $('#howto').hidden = true; return; }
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
  applySound();
});
const CAM_LABEL = { cinema: 'sinematik', drone: 'drone' };
function setCam(v) {
  settings.cam = v;
  saveSettings();
  world.setCameraMode(v);
  renderSegs();
}
function setPanelSize(v) {
  settings.panel = v;
  saveSettings();
  panelsEl.dataset.size = v;
  renderSegs();
}
function renderSegs() {
  const mark = (seg, cur) => $(seg).querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === cur)));
  mark('#segPanel', settings.panel);
  mark('#segCam', settings.cam);
  mark('#segCrowd', settings.crowd);
  $('#btnCam2').textContent = `Kamera: ${CAM_LABEL[settings.cam]}`;
  $('#btnPanelSize').textContent = `Panel siswa: ${settings.panel}`;
}
const segPick = (sel, fn) => $(sel).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) fn(b.dataset.v); });
segPick('#segPanel', setPanelSize);
segPick('#segCam', setCam);
segPick('#segCrowd', (v) => { settings.crowd = v; saveSettings(); sound.setCrowdStyle(v); renderSegs(); sound.cheer(0.9, 0.2); });
$('#btnCam').addEventListener('click', () => { setCam(settings.cam === 'drone' ? 'cinema' : 'drone'); toast(`Kamera ${CAM_LABEL[settings.cam]}`); });
$('#btnCam2').addEventListener('click', () => setCam(settings.cam === 'drone' ? 'cinema' : 'drone'));
const PANEL_ORDER = ['kecil', 'sedang', 'besar'];
$('#btnPanelSize').addEventListener('click', () => setPanelSize(PANEL_ORDER[(PANEL_ORDER.indexOf(settings.panel) + 1) % 3]));
renderSegs();

// lagu latar
const musicFile = $('#musicFile');
const musicVol = $('#musicVol');
let musicSlot = 'menu';
function renderMusic() {
  const names = music.trackNames();
  document.querySelectorAll('.music-row').forEach((row) => {
    const n = names[row.dataset.slot];
    row.classList.toggle('has', !!n);
    row.querySelector('.music-name').textContent = n || 'Tanpa lagu';
    row.querySelector('.music-name').title = n || '';
    row.querySelector('.music-pick').textContent = n ? 'Ganti' : 'Pilih';
    row.querySelector('.music-clear').hidden = !n;
  });
}
document.querySelectorAll('.music-row').forEach((row) => {
  row.querySelector('.music-pick').addEventListener('click', () => {
    if (!pro.isPro()) { openPro('Lagu latar dari perangkat ada di Pro.'); return; }
    musicSlot = row.dataset.slot; musicFile.value = ''; musicFile.click();
  });
  row.querySelector('.music-clear').addEventListener('click', async () => { await music.clearTrack(row.dataset.slot); music.retry(); renderMusic(); });
});
musicFile.addEventListener('change', async () => {
  const f = musicFile.files[0];
  if (!f) return;
  try {
    const saved = await music.setTrack(musicSlot, f);
    music.retry();
    toast(saved ? `Lagu ${musicSlot === 'menu' ? 'menu' : 'balapan'}: ${f.name}` : 'Lagu diputar, tetapi tidak bisa disimpan di peramban ini');
  } catch (err) { toast(err.message); }
  renderMusic();
});
musicVol.value = String(Math.round(settings.musicVol * 100));
musicVol.addEventListener('input', () => { settings.musicVol = Number(musicVol.value) / 100; music.setVolume(settings.musicVol); });
musicVol.addEventListener('change', saveSettings);
music.loadTracks().then(renderMusic);

// cara bermain
const howtoEl = $('#howto');
$('#btnHelp').addEventListener('click', () => { howtoEl.hidden = false; $('#btnHowtoDone').focus(); });
$('#btnHowtoDone').addEventListener('click', () => { howtoEl.hidden = true; });
howtoEl.addEventListener('pointerdown', (e) => { if (e.target === howtoEl) howtoEl.hidden = true; });

$('#btnSettings').addEventListener('click', () => { chkSound.checked = settings.sound; renderStyle(); renderSegs(); settingsEl.hidden = false; });
$('#btnSettingsDone').addEventListener('click', () => { settingsEl.hidden = true; });
settingsEl.addEventListener('pointerdown', (e) => { if (e.target === settingsEl) settingsEl.hidden = true; });
renderStyle();

/* ---------------- Pacu Perahu Pro ---------------- */
const proEl = $('#pro');
const proMsg = $('#proMsg');
function renderPro() {
  const on = pro.isPro();
  const chip = $('#btnPro');
  chip.classList.toggle('on', on);
  $('#proSum').textContent = on ? `Aktif · ${pro.holderText()}` : 'Versi gratis · buka semua fitur';
  $('#proFree').hidden = on;
  $('#proOn').hidden = !on;
  $('#proHolder').textContent = pro.holderText();
  $('#proKind').textContent = pro.isSchool() ? 'Lisensi sekolah atas nama' : 'Lisensi guru atas nama';
  $('#proOnNote').textContent = pro.isSchool()
    ? 'Semua fitur Pro terbuka di perangkat ini. Nama sekolah tercetak di setiap rekap. Isi nama guru sendiri di Identitas rekap.'
    : 'Semua fitur Pro terbuka di perangkat ini. Nama guru dan sekolah tercetak di setiap rekap.';
  [['#btnBuyGuru', pro.BUY_GURU], ['#btnBuySekolah', pro.BUY_SEKOLAH]].forEach(([sel, url]) => {
    $(sel).hidden = !url;
    if (url) $(sel).href = url;
  });
  document.querySelectorAll('.music-pick').forEach((b) => b.classList.toggle('pro-lock', !on));
  $('#btnPdf').classList.toggle('pro-lock', !on);
  $('#btnXlsx').classList.toggle('pro-lock', !on);
}
function openPro(reason = '') {
  const r = $('#proReason');
  r.hidden = !reason;
  r.textContent = reason;
  proMsg.textContent = '';
  proMsg.className = 'pro-msg';
  settingsEl.hidden = true;
  renderPro();
  proEl.hidden = false;
}
const closePro = () => { proEl.hidden = true; };
$('#btnPro').addEventListener('click', () => openPro());
$('#btnProClose').addEventListener('click', closePro);
proEl.addEventListener('pointerdown', (e) => { if (e.target === proEl) closePro(); });
$('#proForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#btnProActivate');
  btn.disabled = true;
  try {
    const lic = await pro.activate($('#proCode').value);
    $('#proCode').value = '';
    toast(`Pro aktif atas nama ${lic.n}`);
  } catch (err) {
    proMsg.textContent = err.message;
  }
  btn.disabled = false;
});
$('#btnProOff').addEventListener('click', () => {
  pro.deactivate();
  toast('Lisensi dilepas dari perangkat ini');
});
function clampFree() {
  if (!pro.isPro() && settings.count > pro.FREE_MAX_PLAYERS) { settings.count = pro.FREE_MAX_PLAYERS; saveSettings(); rebuildWorld(); }
}
pro.onChange(() => {
  clampFree();
  if (pro.isPro() && settings.pack === 'campuran' && getPacks()[savedPack]) settings.pack = savedPack;
  renderCount();
  renderNames();
  renderPacks();
  renderPro();
  renderIdentity();
  music.retry();
});
renderPro();
pro.init().then((res) => {
  clampFree();
  renderCount();
  renderNames();
  if (res.via === 'link') toast(`Pro aktif atas nama ${pro.license().n}`);
  else if (res.error) openPro(res.error);
});

/* ---------------- kelola soal ---------------- */
const editor = new Editor($('#editor'), {
  toast,
  isPro: pro.isPro,
  holder: pro.holderText,
  request: { url: pro.REQUEST_URL, handle: pro.REQUEST_HANDLE },
  onPro: (reason) => openPro(reason),
  onTemp: (list) => {
    tempPack = { name: 'Soal impor (sekali pakai)', list, used: false };
    renderPacks();
    settings.pack = TEMP_KEY;
    selPack.value = TEMP_KEY;
    const n = prepareQuestions(list).length;
    toast(n >= 4 ? `${n} soal siap untuk balapan berikutnya` : 'Soal kurang dari 4. Tambahkan soal lalu impor lagi.');
  },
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
  applySound();
  sound.startCrowd();
  playTrailer();
});
$('#btnSkip').addEventListener('click', endTrailer);
$('#btnTrailer').addEventListener('click', playTrailer);
/* ---------------- label nama di atas perahu ---------------- */
const tagsEl = $('#boatTags');
let tags = [];
let tagRanks = [];
const tagPos = { x: 0, y: 0, d: 0 };
function buildTags(racers) {
  tagsEl.innerHTML = '';
  tagRanks = [];
  tags = racers.map((r) => {
    const el = document.createElement('div');
    el.className = 'boat-tag' + (r.isGhost ? ' ghost' : '');
    el.style.setProperty('--c', r.style.color);
    const chip = document.createElement('span');
    chip.className = 'tag-chip';
    chip.textContent = r.style.symbol;
    const name = document.createElement('span');
    name.textContent = r.isGhost ? 'Bayangan' : r.name;
    const rank = document.createElement('span');
    rank.className = 'tag-rank';
    el.append(chip, name, rank);
    tagsEl.append(el);
    return { el, rank, lastRank: 0 };
  });
  tagsEl.hidden = !tags.length;
}
function placeTags() {
  const show = tags.length && race && (phase === 'intro' || phase === 'race' || phase === 'ending');
  tagsEl.hidden = !show;
  if (!show) return;
  const bottom = window.innerHeight - panelsEl.offsetHeight - 8;
  const top = hud.getBoundingClientRect().bottom + 34;
  tags.forEach((t, i) => {
    const p = world.boatScreen(i, tagPos);
    if (!p || p.y > bottom || p.y < top) { t.el.classList.add('off'); return; }
    t.el.classList.remove('off');
    const sc = Math.max(0.78, Math.min(1.1, 34 / p.d));
    t.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%) scale(${sc.toFixed(3)})`;
    t.el.style.zIndex = String(1000 - Math.round(p.d));
    const rk = tagRanks[i] || 0;
    if (rk !== t.lastRank) {
      t.lastRank = rk;
      t.rank.textContent = rk ? `#${rk}` : '';
      t.el.classList.toggle('lead', rk === 1 && race.racers.length > 1);
    }
  });
}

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
  if (phase === 'champion') updateChampion();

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
    } else if (phaseT > 3) showChampion();
  }

  const racers = race ? race.racers : phase === 'trailer' ? trailerRacers : idleRacers;
  world.update(paused ? 0 : dt, racers, { viewTop });

  placeTags();
  music.play(phase === 'gate' || !pro.isPro() ? null : ['intro', 'race', 'ending', 'champion'].includes(phase) ? 'race' : 'menu');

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
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// cegah menu klik kanan / tekan lama di papan sentuh
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('textarea, input')) e.preventDefault(); });
