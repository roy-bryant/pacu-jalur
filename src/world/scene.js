import * as THREE from 'three';
import { createWater, createWake, waveHeight } from './water.js';
import { Boat, RowerSystem, BOAT_LENGTH, HALF_W } from './boat.js';
import { createCrowd } from './crowd.js';
import { createEnvironment, createSky } from './environment.js';
import { PaintPass, toonify } from './painterly.js';
import { Celebration } from './celebration.js';

export const LANE_WIDTH = 10;
const RIVER_HALF = 42;

export const QUALITY = {
  low: { name: 'low', pixelRatio: 1, crowd: 1400, rowers: 8, water: [180, 24], palms: 90, forest: 280, props: 40, splash: 160 },
  medium: { name: 'medium', pixelRatio: 1.25, crowd: 3200, rowers: 10, water: [280, 36], palms: 170, forest: 650, props: 80, splash: 320 },
  high: { name: 'high', pixelRatio: 1.75, crowd: 6500, rowers: 12, water: [420, 52], palms: 260, forest: 1100, props: 130, splash: 600 },
};

const FLAG_SETS = [['#f2c14e', '#b8261c'], ['#f4efe2', '#2f7fd1'], ['#b8261c', '#f2c14e'], ['#2fa36b', '#f4efe2'], ['#d9cdb2', '#555']];

/** Percikan air dari dayung dan haluan (satu Points dengan kumpulan partikel). */
class Splashes {
  constructor(max) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#f4f6f2', size: 0.22, transparent: true, opacity: 0.85, depthWrite: false }));
    this.points.frustumCulled = false;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -50;
  }
  emit(x, y, z, n, spread = 1) {
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      this.pos[i * 3] = x + (Math.random() - 0.5) * 0.4;
      this.pos[i * 3 + 1] = y;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
      this.vel[i * 3] = (Math.random() - 0.7) * 2 * spread;
      this.vel[i * 3 + 1] = 1.5 + Math.random() * 2.5 * spread;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 2.2 * spread;
      this.life[i] = 0.5 + Math.random() * 0.4;
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9.8 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.life[i] <= 0 || this.pos[i * 3 + 1] < -0.2) { this.life[i] = 0; this.pos[i * 3 + 1] = -50; }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

export class World {
  constructor(canvas, qualityName, { paint = true } = {}) {
    this.paintOn = paint;
    this.paint = null;
    this.canvas = canvas;
    const q = QUALITY[qualityName] || QUALITY.medium;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.name !== 'low', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.5, 4000);
    this.camPos = new THREE.Vector3(-40, 22, 70);
    this.camLook = new THREE.Vector3(0, 0, 0);
    this.camTargetPos = this.camPos.clone();
    this.camTargetLook = this.camLook.clone();
    this.shot = 'menu';
    this.shotT = 0;
    this.camMode = 'cinema'; // 'cinema' (sudut siaran berganti-ganti) | 'drone' (mengikuti dari atas)
    this.raceCut = null;
    this.time = 0;
    this.trackLength = 500;
    this.lanes = 4;
    this.boats = [];
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    this.build(q, 500, 4, ['#ef5a4c', '#3aa3ff', '#f2b33d', '#3fbf7f']);
    this.resize();
  }

  /** Bangun ulang seluruh dunia (dipanggil saat ganti panjang lintasan, jumlah perahu, atau kualitas). */
  build(quality, trackLength, lanes, colors) {
    this.dispose(false);
    this.quality = quality;
    this.trackLength = trackLength;
    this.lanes = lanes;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
    // efek cat air: target render dibuat ulang bila kualitas berubah (jumlah sampel antialias)
    if (this.paint) { this.paint.dispose(); this.paint = null; }
    if (this.paintOn) this.paint = new PaintPass(this.renderer, quality.name === 'high' ? 4 : quality.name === 'medium' ? 2 : 0);

    const scene = new THREE.Scene();
    this.scene = scene;
    const horizon = new THREE.Color('#d6ddd3');
    scene.fog = new THREE.Fog(horizon, 140, 760);
    const sunDir = new THREE.Vector3(-0.45, 0.62, 0.55).normalize();

    scene.add(createSky(sunDir));
    scene.add(new THREE.HemisphereLight('#dfeaf5', '#5d5438', 1.25));
    const sun = new THREE.DirectionalLight('#fff0d6', 2.1);
    sun.position.copy(sunDir).multiplyScalar(200);
    scene.add(sun);

    this.water = createWater({ length: trackLength + 600, start: -260, halfWidth: RIVER_HALF, segX: quality.water[0], segZ: quality.water[1], sunDir, boatHalfLen: BOAT_LENGTH / 2, boatHalfW: HALF_W });
    scene.add(this.water.mesh);

    const env = createEnvironment({ length: trackLength, riverHalf: RIVER_HALF, quality, sunDir });
    scene.add(env.group);
    this.crowd = createCrowd({ spots: env.crowdSpots });
    scene.add(this.crowd.mesh);

    this.boats = [];
    this.wakes = [];
    for (let i = 0; i < lanes; i++) {
      const boat = new Boat({ color: colors[i], rowersPerSide: quality.rowers, flagColors: FLAG_SETS[i % FLAG_SETS.length] });
      boat.setLanePosition(-BOAT_LENGTH / 2 - 1, this.laneZ(i));
      scene.add(boat.group);
      this.boats.push(boat);
      const wake = createWake();
      scene.add(wake.mesh);
      this.wakes.push(wake);
    }
    this.rowers = new RowerSystem(this.boats, colors);
    this.rowers.addTo(scene);
    this.splashes = new Splashes(quality.splash);
    scene.add(this.splashes.points);
    if (this.paintOn) toonify(scene);
    // perayaan juara ditambahkan setelah toonify: kembang api & konfeti tetap cerah, tidak ikut berbayang
    const lite = quality.name === 'low';
    this.fx = new Celebration({ sparks: lite ? 700 : 1400, confetti: lite ? 120 : 260 });
    this.fx.onBoom = this.onBoom || null;
    this.champ = -1;
    scene.add(this.fx.group);
  }

  /** Mulai perayaan di perahu jalur ke-lane (atau -1 untuk berhenti). */
  celebrate(lane) {
    this.champ = lane;
    if (!this.fx) return;
    if (lane < 0) { this.fx.stop(); return; }
    const b = this.boats[lane];
    this.fx.start(b ? b.group.position.x : 0, this.laneZ(lane));
  }

  /** Panggilan balik saat kembang api meledak (untuk suara). */
  setBoomHandler(fn) { this.onBoom = fn; if (this.fx) this.fx.onBoom = fn; }

  /** Nyalakan/matikan gaya cat air. Perlu build() ulang agar bahan ikut berganti. */
  setPaint(on) { this.paintOn = !!on; }

  laneZ(i) { return (i - (this.lanes - 1) / 2) * LANE_WIDTH; }

  dispose(full = true) {
    if (this.scene) {
      this.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
    }
    if (full) {
      if (this.paint) this.paint.dispose();
      window.removeEventListener('resize', this.resize);
      this.renderer.dispose();
    }
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setShot(name) {
    if (this.shot !== name) {
      this.shot = name; this.shotT = 0; this.trailerSeg = -1; this.raceCut = null;
      if (name === 'trailer' || name === 'champion') this.forceCut = true;
    }
  }

  /** Posisi layar (px) titik di atas perahu i untuk label nama; null bila di luar pandangan. */
  boatScreen(i, out) {
    const b = this.boats[i];
    if (!b) return null;
    const v = this._tagV || (this._tagV = new THREE.Vector3());
    v.set(b.group.position.x + 2, b.group.position.y + 5.4, b.group.position.z);
    v.project(this.camera);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) return null;
    out.x = (v.x * 0.5 + 0.5) * this.canvas.clientWidth;
    out.y = (-v.y * 0.5 + 0.5) * this.canvas.clientHeight;
    out.d = this.camera.position.distanceTo(b.group.position);
    return out;
  }

  setCameraMode(mode) {
    if (this.camMode === mode) return;
    this.camMode = mode;
    this.raceCut = null;
    this.forceCut = true;
  }

  /** Jadwal sudut kamera balapan: sudut lebar bergantian dengan sudut dramatis acak. */
  nextRaceCut() {
    const prev = this.raceCut;
    const start = this.shotT;
    if (!prev) return { kind: 'wide', start, dur: 8 };
    if (prev.kind !== 'wide') return { kind: 'wide', start, dur: 5.5 + Math.random() * 2 };
    const pool = ['bow', 'side', 'chase', 'crane', 'rival', 'orbit', 'high', 'bank'].filter((k) => k !== this.lastSpecial && (k !== 'rival' || this.lanes > 1));
    const kind = pool[Math.floor(Math.random() * pool.length)];
    this.lastSpecial = kind;
    return { kind, start, dur: kind === 'crane' || kind === 'orbit' ? 6 : 4.6 };
  }

  /**
   * racers: [{ x (jarak tempuh, m), speed, excite, finished }]
   * x = 0 berarti haluan di garis start.
   */
  update(dt, racers, { viewTop = 0 } = {}) {
    this.time += dt;
    this.shotT += dt;
    const t = this.time;
    this.water.update(t);

    let lead = -Infinity;
    let last = Infinity;
    let leadIdx = 0;
    let excite = 0.15;
    const hullSpots = [];
    racers.forEach((r, i) => {
      const boat = this.boats[i];
      if (!boat) return;
      const bx = r.x - BOAT_LENGTH / 2;
      const z = this.laneZ(i);
      boat.setLanePosition(bx, z);
      const speed = r.speed;
      const strokeRate = 0.55 + Math.min(speed, 14) * 0.11;
      const hb = waveHeight(bx + BOAT_LENGTH * 0.4, z, t);
      const hs = waveHeight(bx - BOAT_LENGTH * 0.4, z, t);
      boat.update(dt, t, { speed, strokeRate, excite: r.excite, waveY: Math.max(waveHeight(bx, z, t), (hb + hs) / 2), waveSlope: Math.atan2(hb - hs, BOAT_LENGTH * 0.8) });
      hullSpots[i] = { x: bx, z };
      if (r.wobble) { boat.wobble(r.wobble); r.wobble = 0; }

      const wake = this.wakes[i];
      wake.mesh.position.set(bx - BOAT_LENGTH / 2 + 1, 0.16, z);
      wake.mat.uniforms.uTime.value = t;
      wake.mat.uniforms.uSpeed.value += (Math.min(1, speed / 9) - wake.mat.uniforms.uSpeed.value) * Math.min(1, dt * 3);

      // percikan saat bilah dayung masuk air
      const phase = (boat.stroke / (Math.PI * 2)) % 1;
      if (speed > 1.5 && phase > 0.72 && phase < 0.72 + dt * strokeRate + 0.001) {
        const n = speed > 7 ? 2 : 1;
        for (let s = 0; s < boat.seats.length; s += 3) {
          const seat = boat.seats[s];
          this.splashes.emit(bx + seat.x - 0.4, 0.1, z + seat.z + seat.side * 1.35, n, 0.6);
        }
      }
      if (speed > 6 && Math.random() < dt * speed * 2) this.splashes.emit(bx + BOAT_LENGTH / 2 - 0.5, 0.2, z + (Math.random() - 0.5) * 1.6, 2, 0.9);

      if (r.x > lead) { lead = r.x; leadIdx = i; }
      if (r.x < last) last = r.x;
      excite = Math.max(excite, r.excite * 0.6);
    });
    this.water.setBoats(hullSpots);
    this.rowers.update();
    this.splashes.update(dt);
    if (this.fx) {
      if (this.champ >= 0 && this.boats[this.champ]) this.fx.follow(this.boats[this.champ].group.position.x, this.laneZ(this.champ));
      this.fx.update(dt, t);
    }

    const nearFinish = lead > this.trackLength - 80 ? 0.6 : 0;
    this.crowd.update(t, lead - BOAT_LENGTH / 2, Math.min(1, 0.35 + excite + nearFinish));

    this.direct(dt, racers, lead, last, leadIdx, viewTop);
    if (this.paint) this.paint.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
    return { lead, last, leadIdx };
  }

  /** Sutradara kamera: memilih sudut seperti siaran langsung. */
  direct(dt, racers, lead, last, leadIdx, viewTop) {
    const L = this.trackLength;
    const laneSpan = (this.lanes - 1) * LANE_WIDTH;
    const cz = 0;
    // bagian bawah layar tertutup panel: arahkan pandangan sedikit lebih rendah agar perahu tampil di bagian atas
    const lowBias = viewTop;
    const P = this.camTargetPos;
    const T = this.camTargetLook;
    const head = (x) => x - BOAT_LENGTH / 2;

    switch (this.shot) {
      case 'menu': {
        const a = this.time * 0.05;
        const fx = 10;
        P.set(fx - 48 + Math.sin(a) * 16, 11 + Math.sin(a * 0.7) * 2, cz + 32 + Math.cos(a) * 5);
        T.set(fx + 6, 0, cz - 4);
        break;
      }
      case 'intro': {
        const k = Math.min(1, this.shotT / 3.2);
        const e = k * k * (3 - 2 * k);
        P.set(-80 + e * 54, 30 - e * 17, 34 - e * 4);
        T.set(-6, -lowBias * 12, cz - 2);
        break;
      }
      case 'race': {
        const spread = lead - last;
        const focus = spread > 70 ? head(lead) - 26 : head((lead + last) / 2);
        if (this.camMode === 'drone') {
          // drone: tinggi di atas rombongan, melayang pelan, selalu memperlihatkan semua jalur
          const a = this.time * 0.07;
          const h = 22 + Math.min(spread, 80) * 0.22 + laneSpan * 0.25;
          P.set(focus - 26 + Math.sin(a) * 8, h, cz + 16 + Math.cos(a * 0.8) * 6);
          T.set(focus + 10, -lowBias * 16, cz - 2);
          break;
        }
        if (!this.raceCut || this.shotT - this.raceCut.start > this.raceCut.dur) {
          if (this.raceCut) this.forceCut = true; // potongan pertama menyambung mulus dari intro
          this.raceCut = this.nextRaceCut();
        }
        const u = Math.min(1, (this.shotT - this.raceCut.start) / this.raceCut.dur);
        const H = head(lead);
        const lz = this.laneZ(leadIdx);
        const near = Math.min(RIVER_HALF - 6, laneSpan / 2 + 12);
        switch (this.raceCut.kind) {
          case 'bow': // dari depan haluan, rendah di atas air
            P.set(H + 26 - u * 4, 3.2, lz + 10);
            T.set(H - 12, 1.2 - lowBias * 6, lz - 2);
            break;
          case 'side': { // menyusuri sisi jalur setinggi air
            const x = H - 8 + (u - 0.5) * 10;
            P.set(x, 2.4, near);
            T.set(x - 2, 1.4 - lowBias * 6, lz);
            break;
          }
          case 'chase': // dari belakang buritan, menatap ke depan
            P.set(H - BOAT_LENGTH - 12, 4.6, lz + 4);
            T.set(H + 30, 1 - lowBias * 9, lz);
            break;
          case 'crane': // naik perlahan memperlihatkan seluruh rombongan
            P.set(focus - 14, 5 + u * 24, near + 10 - u * 6);
            T.set(focus + 14, -lowBias * 14, cz);
            break;
          case 'rival': { // dari seberang, memperlihatkan juara sementara dan pengejarnya
            let second = lead;
            racers.forEach((r) => { if (r.x < lead && (second === lead || r.x > second)) second = r.x; });
            const mid = head((lead + second) / 2);
            P.set(mid + 20, 5, -near);
            T.set(mid - 6, 1.5 - lowBias * 8, Math.min(lz, cz) + 4);
            break;
          }
          case 'orbit': { // berputar setengah lingkaran mengelilingi perahu terdepan
            const a = -0.4 + u * 1.7;
            P.set(H - 8 + Math.cos(a) * 20, 4.2 + u * 2, Math.max(-near, Math.min(near, lz + Math.sin(a) * 16)));
            T.set(H - 8, 1.5 - lowBias * 6, lz);
            break;
          }
          case 'high':
            P.set(H - 38, 12, Math.min(36, cz + laneSpan / 2 + 12));
            T.set(H + 22, -lowBias * 12, cz);
            break;
          case 'bank': // dari tepian di depan tribun
            P.set(H + 40, 7, RIVER_HALF - 4);
            T.set(H - 6, -lowBias * 10, cz - 4);
            break;
          default: { // lebar ala siaran
            const dist = Math.min(32, 20 + laneSpan * 0.45);
            P.set(focus - 16 + u * 4, 9 + Math.min(spread, 70) * 0.22 + laneSpan * 0.12, cz + dist);
            T.set(focus + 8, -lowBias * 14, cz - 2);
          }
        }
        break;
      }
      case 'finish': {
        if (this.camMode === 'drone') {
          P.set(L - 30, 34, cz + 20);
          T.set(L + 4, -lowBias * 18, cz - 2);
          break;
        }
        P.set(L + 14, 7, Math.min(32, cz + laneSpan / 2 + 16));
        T.set(L - 26, -lowBias * 9, cz - 4);
        break;
      }
      case 'trailer': {
        // empat adegan dengan potongan tegas: udara, tribun, haluan, lalu naik ke posisi menu
        const t = this.shotT;
        const seg = t < 3.6 ? 0 : t < 6.8 ? 1 : t < 10 ? 2 : 3;
        if (seg !== this.trailerSeg) { this.trailerSeg = seg; this.forceCut = true; }
        const ease = (k) => k * k * (3 - 2 * k);
        if (seg === 0) {
          const k = t / 3.6;
          P.set(L * 0.55 - k * 70, 58 - k * 14, 26 + k * 10);
          T.set(L * 0.15 - k * 50, 0, -6);
        } else if (seg === 1) {
          const k = (t - 3.6) / 3.2;
          P.set(-30 + k * 34, 3.2, RIVER_HALF - 10);
          T.set(-8 + k * 34, 5.5, RIVER_HALF + 30);
        } else if (seg === 2) {
          const k = (t - 6.8) / 3.2;
          const bow = racers[0] ? head(racers[0].x) + BOAT_LENGTH / 2 : 0;
          const z = this.laneZ(0);
          P.set(bow + 8 - k * 3, 1.6 + k * 0.6, z - 6 + k * 2);
          T.set(bow - 7, 1.7, z + 0.5);
        } else {
          const e = ease(Math.min(1, (t - 10) / 4.2));
          const a = this.time * 0.05;
          P.set(-22 + e * (-16 + Math.sin(a) * 16), 2.5 + e * (8.5 + Math.sin(a * 0.7) * 2), 6 + e * (26 + Math.cos(a) * 5));
          T.set(4 + e * 12, 1 - e, -4 * e);
        }
        break;
      }
      case 'champion': {
        // juara: mulai rendah di samping haluan, berputar pelan lalu naik memperlihatkan kembang api
        const i = Math.max(0, this.champ);
        const r = racers[i];
        const x = r ? head(r.x) : L;
        const z = this.laneZ(i);
        const k = Math.min(1, this.shotT / 7);
        const e = k * k * (3 - 2 * k);
        const a = 0.35 + e * 0.95;
        const d = 17 - e * 2;
        P.set(x + Math.cos(a) * d, 2.2 + e * 7, z + Math.sin(a) * d * 0.9);
        T.set(x - 1, 2.6 + e * 9, z);
        break;
      }
      case 'podium': {
        const a = this.shotT * 0.08;
        const i = Math.max(0, this.champ);
        const x = (racers[i] ? head(racers[i].x) : Math.min(lead, L + 40) - BOAT_LENGTH / 2);
        P.set(x - 30 + Math.sin(a) * 12, 7, 30 + Math.cos(a) * 4);
        T.set(x + 18, 19, -34);
        break;
      }
      default: break;
    }
    const cut = this.forceCut;
    this.forceCut = false;
    const k = cut || this.shot === 'trailer' ? 1 : 1 - Math.exp(-dt * (this.shot === 'intro' ? 6 : this.shot === 'champion' ? 5 : this.camMode === 'drone' && (this.shot === 'race' || this.shot === 'finish') ? 1.3 : this.raceCut && this.raceCut.kind !== 'wide' ? 4 : 2.4));
    this.camPos.lerp(P, k);
    this.camLook.lerp(T, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
}
