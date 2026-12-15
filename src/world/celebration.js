import * as THREE from 'three';

const FIRE_COLORS = ['#ffd45c', '#ff6b4a', '#5fd3ff', '#9dff7a', '#ff8ad8', '#fff3c4'];
const CONFETTI_COLORS = ['#f2c14e', '#d8432f', '#2f7fd1', '#2fa36b', '#f4efe2', '#e86fb0'];

/**
 * Kembang api dan hujan konfeti untuk merayakan juara.
 * Semua partikel dibuat sekali (kolam tetap), jadi tidak menambah beban saat perayaan.
 */
export class Celebration {
  constructor({ sparks = 1400, confetti = 260 } = {}) {
    this.group = new THREE.Group();

    // kembang api: titik bulat berwarna padat bergaris tinta (gaya anime) agar tetap terbaca di langit siang
    this.max = sparks;
    this.pos = new Float32Array(sparks * 3);
    this.vel = new Float32Array(sparks * 3);
    this.col = new Float32Array(sparks * 3);
    this.alpha = new Float32Array(sparks);
    this.life = new Float32Array(sparks);
    this.life0 = new Float32Array(sparks);
    this.next = 0;
    for (let i = 0; i < sparks; i++) this.pos[i * 3 + 1] = -500;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 900 } },
      vertexShader: /* glsl */`
        attribute vec3 aColor;
        attribute float aAlpha;
        uniform float uScale;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(2.2 * (0.45 + 0.55 * aAlpha) * uScale / -mv.z, 2.0, 40.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0 || vAlpha <= 0.0) discard;
          vec3 c = mix(vColor, vec3(0.17, 0.14, 0.13), smoothstep(0.8, 0.94, d));
          gl_FragColor = vec4(c, vAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);
    this.rockets = [];

    // konfeti: kertas kecil berputar, satu InstancedMesh
    this.nConf = confetti;
    this.cPos = new Float32Array(confetti * 3);
    this.cVel = new Float32Array(confetti * 3);
    this.cRot = new Float32Array(confetti * 3);
    this.cSpin = new Float32Array(confetti * 3);
    this.cAlive = new Uint8Array(confetti);
    const paper = new THREE.PlaneGeometry(0.42, 0.26);
    this.conf = new THREE.InstancedMesh(paper, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), confetti);
    this.conf.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const c = new THREE.Color();
    for (let i = 0; i < confetti; i++) this.conf.setColorAt(i, c.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]));
    this.conf.frustumCulled = false;
    this.group.add(this.conf);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.v = new THREE.Vector3();
    this.s = new THREE.Vector3(1, 1, 1);
    this.hideConfetti();

    this.active = false;
    this.center = new THREE.Vector3();
    this.fireT = 0;
    this.onBoom = null;
  }

  /** Mulai perayaan di sekitar titik (perahu juara). */
  start(x, z) {
    this.active = true;
    this.center.set(x, 0, z);
    this.fireT = 0.2;
    this.confettiT = 0;
    this.cannon(x, z);
  }

  stop() { this.active = false; }

  /** Pindahkan pusat perayaan (perahu juara masih meluncur pelan). */
  follow(x, z) { this.center.set(x, 0, z); }

  launch(x, z, color) {
    this.rockets.push({ x, y: 2, z, vy: 30 + Math.random() * 6, t: 1.05 + Math.random() * 0.35, color });
  }

  burst(x, y, z, color, n = 140) {
    const base = new THREE.Color(color).convertSRGBToLinear();
    const ring = Math.random() < 0.35;
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      // arah acak merata di bola; pola cincin sesekali
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const sp = ring ? 22 : 13 + Math.random() * 11;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = r * Math.cos(th) * sp;
      this.vel[i * 3 + 1] = (ring ? 0.25 * u : u) * sp;
      this.vel[i * 3 + 2] = r * Math.sin(th) * sp;
      this.col[i * 3] = base.r; this.col[i * 3 + 1] = base.g; this.col[i * 3 + 2] = base.b;
      this.life[i] = this.life0[i] = 1.4 + Math.random() * 0.9;
    }
    if (this.onBoom) this.onBoom();
  }

  /** Semburan konfeti dari perahu juara. */
  cannon(x, z) {
    for (let i = 0; i < this.nConf; i++) this.spawnConfetti(i, x, z, true);
  }

  spawnConfetti(i, x, z, pop) {
    this.cAlive[i] = 1;
    if (pop) {
      this.cPos[i * 3] = x + (Math.random() - 0.5) * 6;
      this.cPos[i * 3 + 1] = 2 + Math.random() * 2;
      this.cPos[i * 3 + 2] = z + (Math.random() - 0.5) * 3;
      this.cVel[i * 3] = (Math.random() - 0.5) * 9;
      this.cVel[i * 3 + 1] = 9 + Math.random() * 9;
      this.cVel[i * 3 + 2] = (Math.random() - 0.5) * 9;
    } else {
      this.cPos[i * 3] = x + (Math.random() - 0.5) * 30;
      this.cPos[i * 3 + 1] = 16 + Math.random() * 8;
      this.cPos[i * 3 + 2] = z + (Math.random() - 0.5) * 22;
      this.cVel[i * 3] = (Math.random() - 0.5) * 1.5;
      this.cVel[i * 3 + 1] = -2 - Math.random() * 1.5;
      this.cVel[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
    }
    for (let a = 0; a < 3; a++) {
      this.cRot[i * 3 + a] = Math.random() * Math.PI * 2;
      this.cSpin[i * 3 + a] = (Math.random() - 0.5) * 9;
    }
  }

  hideConfetti() {
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < this.nConf; i++) { this.cAlive[i] = 0; this.conf.setMatrixAt(i, this.m); }
    this.conf.instanceMatrix.needsUpdate = true;
  }

  update(dt, t) {
    if (this.active) {
      // jadwal kembang api: satu roket tiap ~0,45 detik di langit belakang pusat perayaan
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = 0.3 + Math.random() * 0.45;
        const x = this.center.x + (Math.random() - 0.25) * 90;
        const z = -55 - Math.random() * 45;
        this.launch(x, z, FIRE_COLORS[(Math.random() * FIRE_COLORS.length) | 0]);
      }
    }

    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const r = this.rockets[k];
      r.t -= dt;
      r.y += r.vy * dt;
      r.vy -= 9 * dt;
      // jejak roket: satu percik kecil tiap bingkai
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      this.pos[i * 3] = r.x; this.pos[i * 3 + 1] = r.y; this.pos[i * 3 + 2] = r.z;
      this.vel[i * 3] = (Math.random() - 0.5); this.vel[i * 3 + 1] = -2; this.vel[i * 3 + 2] = (Math.random() - 0.5);
      this.col[i * 3] = 1; this.col[i * 3 + 1] = 0.85; this.col[i * 3 + 2] = 0.45;
      this.life[i] = this.life0[i] = 0.45;
      if (r.t <= 0) {
        this.burst(r.x, r.y, r.z, r.color);
        this.rockets.splice(k, 1);
      }
    }

    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const drag = Math.exp(-dt * 1.6);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag - 5.5 * dt;
      this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const k = Math.max(0, this.life[i] / this.life0[i]);
      // berkelip menjelang padam
      this.alpha[i] = k < 0.35 ? (k / 0.35) * (0.55 + 0.45 * Math.sin(t * 40 + i)) : 1;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -500; this.alpha[i] = 0; }
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    this.sparks.geometry.attributes.aColor.needsUpdate = true;
    this.sparks.geometry.attributes.aAlpha.needsUpdate = true;

    let any = false;
    for (let i = 0; i < this.nConf; i++) {
      if (!this.cAlive[i]) {
        if (this.active && Math.random() < dt * 0.9) this.spawnConfetti(i, this.center.x, this.center.z, false);
        else continue;
      }
      any = true;
      const vy = this.cVel[i * 3 + 1];
      // kertas melambat cepat lalu melayang turun sambil bergoyang
      this.cVel[i * 3 + 1] = vy > -2.4 ? vy - 14 * dt : -2.4;
      this.cVel[i * 3] *= Math.exp(-dt * 1.2);
      this.cVel[i * 3 + 2] *= Math.exp(-dt * 1.2);
      this.cPos[i * 3] += (this.cVel[i * 3] + Math.sin(t * 2 + i) * 0.8) * dt;
      this.cPos[i * 3 + 1] += this.cVel[i * 3 + 1] * dt;
      this.cPos[i * 3 + 2] += (this.cVel[i * 3 + 2] + Math.cos(t * 1.7 + i) * 0.8) * dt;
      for (let a = 0; a < 3; a++) this.cRot[i * 3 + a] += this.cSpin[i * 3 + a] * dt;
      if (this.cPos[i * 3 + 1] < 0.1) {
        this.cAlive[i] = 0;
        this.m.makeScale(0, 0, 0);
      } else {
        this.e.set(this.cRot[i * 3], this.cRot[i * 3 + 1], this.cRot[i * 3 + 2]);
        this.q.setFromEuler(this.e);
        this.v.set(this.cPos[i * 3], this.cPos[i * 3 + 1], this.cPos[i * 3 + 2]);
        this.m.compose(this.v, this.q, this.s);
      }
      this.conf.setMatrixAt(i, this.m);
    }
    if (any) this.conf.instanceMatrix.needsUpdate = true;
  }
}
