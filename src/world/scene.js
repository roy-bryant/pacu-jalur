import * as THREE from 'three';
import { createWater, createWake, waveHeight } from './water.js';
import { Boat, RowerSystem, BOAT_LENGTH } from './boat.js';
import { createCrowd } from './crowd.js';
import { createEnvironment, createSky } from './environment.js';
import { PaintPass, toonify } from './painterly.js';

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

    this.water = createWater({ length: trackLength + 600, start: -260, halfWidth: RIVER_HALF, segX: quality.water[0], segZ: quality.water[1], sunDir });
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
  }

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
    if (this.shot !== name) { this.shot = name; this.shotT = 0; this.trailerSeg = -1; if (name === 'trailer') this.forceCut = true; }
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
    racers.forEach((r, i) => {
      const boat = this.boats[i];
      if (!boat) return;
      const bx = r.x - BOAT_LENGTH / 2;
      const z = this.laneZ(i);
      boat.setLanePosition(bx, z);
      const speed = r.speed;
      const strokeRate = 0.55 + Math.min(speed, 14) * 0.11;
      boat.update(dt, t, { speed, strokeRate, excite: r.excite, waveY: waveHeight(bx, z, t) });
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
    this.rowers.update();
    this.splashes.update(dt);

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
        // kamera tetap di atas air (|z| < tepian) agar tidak terhalang tribun; makin renggang, makin tinggi
        const dist = Math.min(32, 20 + laneSpan * 0.45);
        P.set(focus - 16, 9 + Math.min(spread, 70) * 0.22 + laneSpan * 0.12, cz + dist);
        T.set(focus + 8, -lowBias * 14, cz - 2);
        // sesekali sudut dramatis
        const cycle = this.shotT % 22;
        if (cycle > 14 && cycle < 18.5) {
          const z = this.laneZ(leadIdx);
          P.set(head(lead) + 26, 3.2, z + 10);
          T.set(head(lead) - 12, 1.2 - lowBias * 6, z - 2);
        } else if (cycle > 18.5) {
          P.set(head(lead) - 38, 12, Math.min(36, cz + laneSpan / 2 + 12));
          T.set(head(lead) + 22, -lowBias * 12, cz);
        }
        break;
      }
      case 'finish': {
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
      case 'podium': {
        const a = this.shotT * 0.12;
        const x = Math.min(lead, L + 40) - BOAT_LENGTH / 2;
        P.set(x + Math.cos(a) * 34, 16, Math.sin(a) * 30);
        T.set(x, 0, 0);
        break;
      }
      default: break;
    }
    const cut = this.forceCut || this.shot === 'race' && (this.shotT % 22 < dt * 2 || Math.abs((this.shotT % 22) - 14) < dt || Math.abs((this.shotT % 22) - 18.5) < dt);
    this.forceCut = false;
    const k = cut || this.shot === 'trailer' ? 1 : 1 - Math.exp(-dt * (this.shot === 'intro' ? 6 : 2.4));
    this.camPos.lerp(P, k);
    this.camLook.lerp(T, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
}
