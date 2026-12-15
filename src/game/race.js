// Logika balapan: kecepatan perahu, combo, hukuman salah, arus penyeimbang, poin, dan urutan finis.

export const PLAYER_STYLE = [
  { color: '#ef5a4c', symbol: '●', label: 'Merah' },
  { color: '#3aa3ff', symbol: '▲', label: 'Biru' },
  { color: '#f2b33d', symbol: '■', label: 'Kuning' },
  { color: '#3fbf7f', symbol: '◆', label: 'Hijau' },
];
export const GHOST_STYLE = { color: '#9aa7a2', symbol: '◇', label: 'Bayangan' };

const V_CRUISE = 2.2; // laju pelan saat membaca soal
const V_LOCK = 0.6; // laju saat oleng
const BOOST_TIME = 2.6;
const LOCK_TIME = 1.6;
export const END_GRACE = 20; // detik setelah juara pertama finis

export function createRacer(name, style, isGhost = false) {
  return {
    name, style, isGhost,
    x: 0, speed: 0, boostT: 0, lockT: 0, combo: 0, maxCombo: 0,
    correct: 0, wrong: 0, points: 0,
    finished: false, finishTime: 0, place: 0,
    excite: 0, wobble: 0, qShownAt: 0,
  };
}

export class Race {
  constructor(racers, length) {
    this.racers = racers;
    this.length = length;
    this.t = 0;
    this.running = false;
    this.firstFinishT = null;
    this.places = 0;
    this.ghostPace = length / (length / 5.6 + 6); // kira-kira finis dalam (L/5,6 + 6) detik
  }

  start() { this.running = true; this.t = 0; }

  answer(i, ok) {
    const r = this.racers[i];
    if (r.finished) return 0;
    let gained = 0;
    if (ok) {
      r.combo += 1;
      r.maxCombo = Math.max(r.maxCombo, r.combo);
      r.correct += 1;
      r.boostT = BOOST_TIME;
      const fast = this.t - r.qShownAt < 4 ? 30 : 0;
      gained = 100 + Math.min(r.combo - 1, 5) * 20 + fast;
      r.points += gained;
    } else {
      r.combo = 0;
      r.wrong += 1;
      r.lockT = LOCK_TIME;
      r.boostT = 0;
      r.wobble = 1;
    }
    return gained;
  }

  get leaderX() { return Math.max(...this.racers.map((r) => r.x)); }

  /** Mengembalikan daftar indeks pemain yang baru saja finis pada langkah ini. */
  step(dt) {
    if (!this.running) return [];
    this.t += dt;
    const lead = this.leaderX;
    const justFinished = [];
    this.racers.forEach((r, i) => {
      r.boostT = Math.max(0, r.boostT - dt);
      r.lockT = Math.max(0, r.lockT - dt);
      let target;
      if (r.finished) target = Math.max(0, r.speed - dt * 3);
      else if (r.isGhost) target = this.ghostPace * (0.85 + 0.3 * (0.5 + 0.5 * Math.sin(this.t * 0.4 + 1)));
      else if (r.lockT > 0) target = V_LOCK;
      else if (r.boostT > 0) target = 9 + Math.min(r.combo, 6) * 0.9;
      else target = V_CRUISE;
      // arus penyeimbang: perahu yang tertinggal jauh sedikit terbantu
      if (!r.finished && !r.isGhost) {
        const gap = lead - r.x;
        target *= 1 + Math.min(0.2, (gap / this.length) * 0.9);
      }
      r.speed += (target - r.speed) * Math.min(1, dt * (target > r.speed ? 2.2 : 3.5));
      r.x += r.speed * dt;
      r.excite = r.finished ? 1 : Math.min(1, r.combo / 4 + (r.boostT > 0 ? 0.3 : 0));
      if (!r.finished && r.x >= this.length) {
        r.finished = true;
        r.finishTime = this.t;
        r.place = ++this.places;
        r.points += [0, 300, 200, 100, 50, 25][r.place] || 0;
        if (this.firstFinishT == null) this.firstFinishT = this.t;
        justFinished.push(i);
      }
    });
    return justFinished;
  }

  /** Sisa waktu sebelum balapan diakhiri (null bila belum ada yang finis). */
  graceLeft() {
    if (this.firstFinishT == null) return null;
    return Math.max(0, END_GRACE - (this.t - this.firstFinishT));
  }

  isOver() {
    const humans = this.racers.filter((r) => !r.isGhost);
    if (humans.every((r) => r.finished)) return true;
    const g = this.graceLeft();
    return g != null && g <= 0;
  }

  /** Urutan akhir: yang finis menurut urutan finis, sisanya menurut jarak. */
  standings() {
    const done = this.racers.filter((r) => r.finished).sort((a, b) => a.place - b.place);
    const rest = this.racers.filter((r) => !r.finished).sort((a, b) => b.x - a.x);
    return [...done, ...rest];
  }

  /** Peringkat sementara (1 = terdepan). */
  liveRanks() {
    const order = this.standings();
    return this.racers.map((r) => order.indexOf(r) + 1);
  }
}
