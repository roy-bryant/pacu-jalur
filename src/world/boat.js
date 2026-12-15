import * as THREE from 'three';

// Perahu jalur: lambung panjang ramping dari satu batang kayu, haluan melengkung tinggi,
// motif pucuk rebung warna tim, pendayung dua baris, penari di haluan, pemberi irama di buritan.

export const BOAT_LENGTH = 26;
export const HALF_W = 0.95;

function widthAt(t) { return Math.pow(Math.sin(Math.PI * Math.min(Math.max(t, 0), 1)), 0.55); }
function sheerAt(t) {
  const bow = Math.max(0, (t - 0.86) / 0.14);
  const stern = Math.max(0, (0.1 - t) / 0.1);
  return 0.38 + 1.9 * bow * bow + 0.7 * stern * stern;
}

function hullGeometry() {
  const N = 72;
  const M = 14;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = Math.max(widthAt(t), 0.04) * HALF_W;
    const top = sheerAt(t);
    const depth = 0.62 * Math.pow(widthAt(t), 0.45) + 0.02;
    const x = (t - 0.5) * BOAT_LENGTH;
    for (let j = 0; j <= M; j++) {
      const s = j / M;
      const th = Math.PI * s;
      const z = -Math.cos(th) * w;
      const y = top - Math.sin(th) * (top + depth) * Math.min(1, 0.55 + 0.45 * Math.pow(widthAt(t), 0.3));
      pos.push(x, y, z);
      uv.push(t, s);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j;
      const b = a + M + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry() {
  const N = 40;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const t = 0.05 + (i / N) * 0.88;
    const w = widthAt(t) * HALF_W * 0.86;
    const x = (t - 0.5) * BOAT_LENGTH;
    pos.push(x, 0.12, -w, x, 0.12, w);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Tekstur motif lambung: kayu gelap, pita warna tim, segitiga pucuk rebung emas, garis merah putih. */
function hullTexture(teamColor) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  // kayu
  const wood = g.createLinearGradient(0, 0, 0, 256);
  wood.addColorStop(0, '#3b2414');
  wood.addColorStop(0.5, '#24160c');
  wood.addColorStop(1, '#3b2414');
  g.fillStyle = wood;
  g.fillRect(0, 0, 1024, 256);
  g.globalAlpha = 0.18;
  for (let i = 0; i < 60; i++) {
    g.fillStyle = i % 2 ? '#5a3a20' : '#1a0f07';
    g.fillRect(0, Math.random() * 256, 1024, 1 + Math.random() * 2);
  }
  g.globalAlpha = 1;
  // pita motif di dekat bibir perahu (v 0..0.3 dan 0.7..1)
  const band = (y0, h, flip) => {
    g.fillStyle = teamColor;
    g.fillRect(0, y0, 1024, h);
    g.fillStyle = '#f1c34a';
    const step = 32;
    for (let x = 0; x < 1024; x += step) {
      g.beginPath();
      if (!flip) { g.moveTo(x, y0 + h); g.lineTo(x + step / 2, y0 + 6); g.lineTo(x + step, y0 + h); }
      else { g.moveTo(x, y0); g.lineTo(x + step / 2, y0 + h - 6); g.lineTo(x + step, y0); }
      g.fill();
    }
    g.fillStyle = '#b8261c';
    for (let x = 0; x < 1024; x += step) {
      g.beginPath();
      const cy = flip ? y0 + 7 : y0 + h - 7;
      g.arc(x + step / 2, cy, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f6efe0';
    g.fillRect(0, flip ? y0 + h : y0 - 6, 1024, 6);
    g.fillStyle = '#b8261c';
    g.fillRect(0, flip ? y0 + h + 6 : y0 - 12, 1024, 5);
  };
  band(6, 50, false);
  band(200, 50, true);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 4;
  return tex;
}

function prowOrnament(color) {
  // leher haluan yang melengkung ke atas-depan, ujungnya berhias jumbai
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(BOAT_LENGTH / 2 - 0.4, 2.0, 0),
    new THREE.Vector3(BOAT_LENGTH / 2 + 0.3, 2.9, 0),
    new THREE.Vector3(BOAT_LENGTH / 2 + 0.2, 3.6, 0),
    new THREE.Vector3(BOAT_LENGTH / 2 - 0.4, 3.9, 0),
  ]);
  const group = new THREE.Group();
  const neck = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 20, 0.13, 8, false),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55 })
  );
  group.add(neck);
  const tassel = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.9, 10),
    new THREE.MeshStandardMaterial({ color: '#f1c34a', roughness: 0.6 })
  );
  tassel.position.set(BOAT_LENGTH / 2 - 0.45, 3.45, 0);
  group.add(tassel);
  return group;
}

function flagPole(colors) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.2, 6), new THREE.MeshStandardMaterial({ color: '#d9cdb2' }));
  pole.position.y = 2.1;
  group.add(pole);
  const flags = [];
  colors.forEach((col, i) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(-1.4, -0.28);
    shape.lineTo(0, -0.56);
    shape.closePath();
    const flag = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.8 })
    );
    flag.position.y = 4.1 - i * 0.62;
    group.add(flag);
    flags.push(flag);
  });
  return { group, flags };
}

function personGroup(shirt, skin, scale = 1) {
  const g = new THREE.Group();
  const mShirt = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.8 });
  const mSkin = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 });
  const mDark = new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.9 });
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.8, 8), mDark);
  legs.position.y = 0.4;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 10), mShirt);
  body.position.y = 1.1;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), mSkin);
  head.position.y = 1.58;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.07, 12), new THREE.MeshStandardMaterial({ color: '#f1c34a' }));
  band.position.y = 1.64;
  const armGeo = new THREE.BoxGeometry(0.09, 0.6, 0.09);
  armGeo.translate(0, -0.3, 0);
  const armL = new THREE.Mesh(armGeo, mShirt);
  armL.position.set(0, 1.36, -0.26);
  const armR = new THREE.Mesh(armGeo, mShirt);
  armR.position.set(0, 1.36, 0.26);
  g.add(legs, body, head, band, armL, armR);
  g.scale.setScalar(scale);
  return { group: g, armL, armR, body };
}

export class Boat {
  constructor({ color, rowersPerSide, flagColors }) {
    this.group = new THREE.Group();
    this.color = color;
    this.inner = new THREE.Group(); // dimiringkan saat oleng / angguk
    this.group.add(this.inner);

    const hullMat = new THREE.MeshStandardMaterial({ map: hullTexture(color), roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide });
    this.hull = new THREE.Mesh(hullGeometry(), hullMat);
    this.inner.add(this.hull);
    const deck = new THREE.Mesh(deckGeometry(), new THREE.MeshStandardMaterial({ color: '#2a1a0e', roughness: 0.9 }));
    this.inner.add(deck);
    this.inner.add(prowOrnament(color));

    const pole = flagPole(flagColors);
    pole.group.position.set(-BOAT_LENGTH / 2 + 1.4, 0.2, 0);
    this.flags = pole.flags;
    this.inner.add(pole.group);

    // penari di haluan
    this.dancer = personGroup(color, '#8d5a36', 0.85);
    this.dancer.group.position.set(BOAT_LENGTH / 2 - 2.2, 0.15, 0);
    this.inner.add(this.dancer.group);
    // pemberi irama di buritan
    this.caller = personGroup('#f6efe0', '#7a4a2a', 0.9);
    this.caller.group.position.set(-BOAT_LENGTH / 2 + 2.6, 0.15, 0);
    this.inner.add(this.caller.group);

    // pendayung: tempat duduk lokal (posisi dipakai oleh RowerSystem)
    this.seats = [];
    for (let i = 0; i < rowersPerSide; i++) {
      const t = 0.2 + (i / Math.max(1, rowersPerSide - 1)) * 0.58;
      const x = (t - 0.5) * BOAT_LENGTH;
      const w = widthAt(t) * HALF_W * 0.5;
      this.seats.push({ x, z: -w, side: -1, row: i }, { x, z: w, side: 1, row: i });
    }

    this.stroke = Math.random() * Math.PI * 2;
    this.roll = 0;
    this.rollV = 0;
    this.pitch = 0;
    this.dance = 0;
  }

  setLanePosition(x, z) {
    this.group.position.x = x;
    this.group.position.z = z;
  }

  /**
   * speed: m/s, strokeRate: kayuhan per detik, wobble: hentakan oleng sekali waktu.
   */
  update(dt, t, { speed, strokeRate, excite, waveY, waveSlope = 0 }) {
    this.stroke += dt * strokeRate * Math.PI * 2;
    // apung + angguk sesuai kayuhan
    const surge = Math.sin(this.stroke) * 0.04 * Math.min(1, speed / 6);
    this.group.position.y = waveY + 0.06 + surge;
    // angguk mengikuti kemiringan gelombang antara haluan dan buritan, ditambah hentakan kayuhan
    const target = waveSlope + Math.sin(this.stroke) * 0.006 * Math.min(1, speed / 6);
    this.pitch += (target - this.pitch) * Math.min(1, dt * 4);
    // oleng: pegas teredam
    this.rollV += (-this.roll * 28 - this.rollV * 3.2) * dt;
    this.roll += this.rollV * dt;
    this.inner.rotation.set(this.roll, 0, this.pitch);

    // bendera berkibar
    this.flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 6 + i) * 0.35 - 0.1; f.rotation.x = Math.sin(t * 9 + i * 2) * 0.12; });

    // penari: makin bersemangat saat combo
    this.dance += (excite - this.dance) * Math.min(1, dt * 3);
    const d = this.dance;
    const beat = Math.sin(t * (3 + d * 5));
    this.dancer.armL.rotation.x = -0.3 - (0.6 + d * 1.9) * (0.5 + 0.5 * beat);
    this.dancer.armR.rotation.x = 0.3 + (0.6 + d * 1.9) * (0.5 + 0.5 * Math.sin(t * (3 + d * 5) + 1.4));
    this.dancer.group.rotation.x = Math.sin(t * (2 + d * 4)) * (0.05 + d * 0.12);
    this.dancer.group.position.y = 0.15 + Math.max(0, beat) * d * 0.18;
    // pemberi irama mengayun badan sesuai kayuhan
    this.caller.group.rotation.z = Math.sin(this.stroke) * 0.25;
    this.caller.armL.rotation.x = -0.4 - 0.5 * (0.5 + 0.5 * Math.sin(this.stroke));
    this.caller.armR.rotation.x = 0.4 + 0.5 * (0.5 + 0.5 * Math.sin(this.stroke));
  }

  wobble(strength = 1) { this.rollV += (Math.random() > 0.5 ? 1 : -1) * 2.6 * strength; }
}

/** Semua pendayung di semua perahu digambar dengan InstancedMesh agar ringan. */
export class RowerSystem {
  constructor(boats, teamColors) {
    this.boats = boats;
    const count = boats.reduce((n, b) => n + b.seats.length, 0);
    const torsoGeo = new THREE.CylinderGeometry(0.17, 0.2, 0.62, 8);
    torsoGeo.translate(0, 0.31, 0);
    const headGeo = new THREE.SphereGeometry(0.13, 10, 8);
    const capGeo = new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const paddleGeo = new THREE.BoxGeometry(0.06, 1.9, 0.06);
    paddleGeo.translate(0, -0.95, 0);
    const bladeGeo = new THREE.BoxGeometry(0.05, 0.55, 0.22);
    bladeGeo.translate(0, -1.75, 0);

    const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
    this.torso = new THREE.InstancedMesh(torsoGeo, lam('#ffffff'), count);
    this.head = new THREE.InstancedMesh(headGeo, lam('#8a5a38'), count);
    this.cap = new THREE.InstancedMesh(capGeo, lam('#ffffff'), count);
    this.paddle = new THREE.InstancedMesh(paddleGeo, lam('#d8b25a'), count);
    this.blade = new THREE.InstancedMesh(bladeGeo, lam('#e9c34c'), count);
    const tmp = new THREE.Color();
    let k = 0;
    boats.forEach((b, bi) => {
      b.seats.forEach((s) => {
        this.torso.setColorAt(k, tmp.set(teamColors[bi]));
        this.cap.setColorAt(k, tmp.set(s.row % 2 ? '#f1c34a' : teamColors[bi]));
        this.head.setColorAt(k, tmp.setHSL(0.07, 0.45, 0.28 + Math.random() * 0.1));
        k++;
      });
    });
    this.meshes = [this.torso, this.head, this.cap, this.paddle, this.blade];
    this.meshes.forEach((m) => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; });
    this.dummy = new THREE.Object3D();
    this.m = new THREE.Matrix4();
    this.local = new THREE.Matrix4();
  }

  addTo(scene) { this.meshes.forEach((m) => scene.add(m)); }
  dispose() { this.meshes.forEach((m) => { m.geometry.dispose(); m.material.dispose(); m.dispose(); }); }

  update() {
    const d = this.dummy;
    let k = 0;
    for (const b of this.boats) {
      b.inner.updateMatrixWorld(true);
      const world = b.inner.matrixWorld;
      for (const s of b.seats) {
        const ph = b.stroke + s.row * 0.05;
        const lean = Math.sin(ph) * 0.38;
        // badan
        d.position.set(s.x, 0.12, s.z);
        d.rotation.set(0, 0, -lean * 0.8);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.torso.setMatrixAt(k, this.m.multiplyMatrices(world, d.matrix));
        // kepala ikut condong
        const hx = s.x + Math.sin(lean * 0.8) * 0.75;
        const hy = 0.12 + Math.cos(lean * 0.8) * 0.75;
        d.position.set(hx, hy, s.z);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        this.head.setMatrixAt(k, this.m.multiplyMatrices(world, d.matrix));
        d.position.y = hy + 0.02;
        d.updateMatrix();
        this.cap.setMatrixAt(k, this.m.multiplyMatrices(world, d.matrix));
        // dayung: pangkal di bahu, menyapu depan-belakang, condong keluar ke air
        const sweep = Math.sin(ph) * 0.75;
        const lift = Math.max(0, Math.cos(ph)) * 0.25;
        d.position.set(hx - 0.1, 0.62 + lift, s.z + s.side * 0.22);
        d.rotation.set(-s.side * 0.62, 0, -sweep);
        d.updateMatrix();
        this.m.multiplyMatrices(world, d.matrix);
        this.paddle.setMatrixAt(k, this.m);
        this.blade.setMatrixAt(k, this.m);
        k++;
      }
    }
    this.meshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }
}
