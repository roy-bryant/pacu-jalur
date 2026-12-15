import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Lingkungan tepian sungai: tebing tanah, pohon kelapa, hutan, tribun kayu beratap warna-warni,
// tenda, payung, umbul-umbul, masjid berkubah hijau, gapura start/finis, pelampung jalur.

const ROOF_COLORS = ['#d9472b', '#2f7fd1', '#f2c14e', '#2fa36b', '#e85d9b', '#f07c2b'];
const rand = (a, b) => a + Math.random() * (b - a);
const BANK_DEPTH = 123;

/** Tinggi tanah tepian pada jarak |z| dari tengah sungai (sama dengan bentuk bankGeometry). */
export function bankY(riverHalf, absZ) {
  const u = Math.max(0, (absZ - (riverHalf - 3)) / BANK_DEPTH);
  return -0.8 + Math.min(1, u * 5) * 2.6 + u * 3;
}

export function createSky(sunDir) {
  const geo = new THREE.SphereGeometry(1800, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#2f7fd6') },
      uMid: { value: new THREE.Color('#79b8ec') },
      uHorizon: { value: new THREE.Color('#e9efe6') },
      uSun: { value: sunDir.clone().normalize() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    // langit anime: gradasi biru pekat, awan kumulus bertepi tegas dengan sisi bawah kebiruan
    fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSun; varying vec3 vDir;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += noise(p) * a; p = p * 2.03 + 1.7; a *= 0.5; } return v; }
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.18, h));
        col = mix(col, uTop, smoothstep(0.15, 0.75, h));
        float s = max(dot(vDir, uSun), 0.0);
        col += vec3(1.0, 0.93, 0.78) * (pow(s, 900.0) * 3.0 + pow(s, 10.0) * 0.22);
        // awan: proyeksi ke bidang langit, menumpuk di dekat cakrawala
        vec2 p = vDir.xz / (h + 0.12) * 1.6;
        float n = fbm(p + vec2(3.0, 1.0));
        float band = smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.35, 0.7, h));
        float cloud = smoothstep(0.52, 0.58, n) * band;
        float shade = smoothstep(0.52, 0.75, fbm(p * 1.05 + vec2(3.08, 1.1)));
        vec3 cTop = vec3(1.0, 0.99, 0.96);
        vec3 cLow = vec3(0.70, 0.76, 0.90);
        vec3 cc = mix(cLow, cTop, shade);
        col = mix(col, cc, cloud);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

function bankGeometry(x0, x1, zNear, zFar, side) {
  const segX = 60;
  const segZ = 14;
  const geo = new THREE.PlaneGeometry(x1 - x0, zFar - zNear, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const mud = new THREE.Color('#6b5534');
  const grass = new THREE.Color('#5b7a35');
  const grassDark = new THREE.Color('#3e5a28');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i); // -h/2 .. h/2
    const u = (lz + (zFar - zNear) / 2) / (zFar - zNear); // 0 di tepi air
    const y = -0.8 + Math.min(1, u * 5) * 2.6 + Math.sin(lx * 0.05) * 0.3 * u + u * 3;
    pos.setY(i, y);
    pos.setZ(i, side * (zNear + u * (zFar - zNear)));
    pos.setX(i, (x0 + x1) / 2 + lx);
    if (u < 0.06) c.copy(mud);
    else c.copy(grass).lerp(grassDark, Math.random() * 0.6);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (side < 0) {
    // balik urutan segitiga agar normal tetap menghadap ke atas
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  geo.computeVertexNormals();
  return geo;
}

function palmGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 9, 6, 8);
  trunk.translate(0, 4.5, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    tp.setX(i, tp.getX(i) + Math.pow(y / 9, 2) * 1.4);
  }
  const trunkColor = new THREE.Color('#7a6248');
  const leafColor = new THREE.Color('#3f7a2c');
  const paint = (g, col) => {
    const n = g.attributes.position.count;
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(col.r, col.g, col.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    return g;
  };
  parts.push(paint(trunk, trunkColor));
  for (let i = 0; i < 8; i++) {
    const leaf = new THREE.PlaneGeometry(4.2, 0.8, 6, 1);
    const lp = leaf.attributes.position;
    for (let k = 0; k < lp.count; k++) {
      const x = lp.getX(k) + 2.1;
      lp.setX(k, x);
      lp.setY(k, -Math.pow(x / 4.2, 2) * 1.8);
      lp.setZ(k, lp.getY(k) === 0 ? 0 : lp.getZ(k));
    }
    leaf.rotateX(Math.PI / 2);
    leaf.rotateY((i / 8) * Math.PI * 2);
    leaf.translate(1.4, 9, 0);
    parts.push(paint(leaf, leafColor));
  }
  return mergeGeometries(parts);
}

function treeGeometry() {
  const crown = new THREE.IcosahedronGeometry(3.2, 0);
  crown.scale(1, 0.85, 1);
  crown.translate(0, 5.5, 0);
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 4, 5);
  trunk.translate(0, 2, 0);
  const paint = (g, col) => {
    const n = g.attributes.position.count;
    const c = new THREE.Color(col);
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    return g;
  };
  // IcosahedronGeometry tidak berindeks, jadi batang juga dibuat tanpa indeks agar bisa digabung
  return mergeGeometries([paint(trunk.toNonIndexed(), '#5b4530'), paint(crown, '#ffffff')]);
}

function scatterInstanced(geo, mat, items, colorFn) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const d = new THREE.Object3D();
  const c = new THREE.Color();
  items.forEach((it, i) => {
    d.position.set(it.x, it.y, it.z);
    d.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    d.scale.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    if (colorFn) mesh.setColorAt(i, c.set(colorFn(it, i)));
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function bannerTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 160);
  // pinggir kotak-kotak hitam putih
  for (let x = 0; x < 1024; x += 32) {
    g.fillStyle = (x / 32) % 2 ? '#111' : '#fff';
    g.fillRect(x, 0, 32, 18);
    g.fillStyle = (x / 32) % 2 ? '#fff' : '#111';
    g.fillRect(x, 142, 32, 18);
  }
  g.fillStyle = fg;
  g.font = '800 92px "Plus Jakarta Sans", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 512, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function gate(x, halfWidth, text, bg, fg) {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: 0.6 });
  [-1, 1].forEach((s) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 13, 10), poleMat);
    pole.position.set(0, 5.5, s * (halfWidth - 1));
    group.add(pole);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.6, 10), new THREE.MeshStandardMaterial({ color: '#d9472b' }));
    cap.position.set(0, 12.8, s * (halfWidth - 1));
    group.add(cap);
  });
  // Spanduk melintang sungai; teks di sisi ±x agar terbaca dari arah datangnya perahu dan dari garis finis.
  const textMat = new THREE.MeshStandardMaterial({ map: bannerTexture(text, bg, fg) });
  const plainMat = new THREE.MeshStandardMaterial({ color: bg });
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 2.4, halfWidth * 2 - 2),
    [textMat, textMat, plainMat, plainMat, plainMat, plainMat]
  );
  banner.position.set(0, 11.2, 0);
  group.add(banner);
  group.position.x = x;
  return group;
}

function finishLine(x, halfWidth) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const g = c.getContext('2d');
  for (let y = 0; y < 512; y += 32) for (let xx = 0; xx < 64; xx += 32) {
    g.fillStyle = ((y + xx) / 32) % 2 ? '#111' : '#fff';
    g.fillRect(xx, y, 32, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, halfWidth * 2 - 4),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.75, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.18, 0);
  m.renderOrder = 3;
  return m;
}

function mosque() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.8 });
  const green = new THREE.MeshStandardMaterial({ color: '#2f9a62', roughness: 0.4, metalness: 0.2 });
  const gold = new THREE.MeshStandardMaterial({ color: '#e2b93b', roughness: 0.3, metalness: 0.6 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(22, 9, 22), white);
  base.position.y = 4.5;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 3, 24), white);
  drum.position.y = 10.5;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7.4, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), green);
  dome.scale.y = 1.15;
  dome.position.y = 12;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 8), gold);
  spire.position.y = 22;
  g.add(base, drum, dome, spire);
  [[-13, -13], [13, -13]].forEach(([x, z]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 26, 12), white);
    tower.position.set(x, 13, z);
    const tdome = new THREE.Mesh(new THREE.SphereGeometry(1.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), green);
    tdome.position.set(x, 26, z);
    g.add(tower, tdome);
  });
  return g;
}

/** Tribun kayu bertingkat beratap; mengembalikan posisi duduk penonton. */
function grandstand(x, side, riverHalf, width, out) {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: '#8a6a45' });
  const tiers = 5;
  const zBase = side * (riverHalf + 3);
  for (let t = 0; t < tiers; t++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.5, 1.6), wood);
    step.position.set(x, 1 + t * 0.9, zBase + side * t * 1.6);
    group.add(step);
    for (let s = -width / 2 + 0.7; s < width / 2 - 0.4; s += 0.75 + Math.random() * 0.25) {
      out.push({ x: x + s, y: 1.25 + t * 0.9, z: zBase + side * t * 1.6, ry: side > 0 ? Math.PI : 0 });
    }
  }
  const roofMat = new THREE.MeshLambertMaterial({ color: ROOF_COLORS[(Math.random() * ROOF_COLORS.length) | 0] });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 0.3, tiers * 1.6 + 2), roofMat);
  roof.position.set(x, 1 + tiers * 0.9 + 3.2, zBase + side * (tiers * 0.8 - 0.4));
  roof.rotation.x = side * 0.12;
  group.add(roof);
  const postMat = new THREE.MeshLambertMaterial({ color: '#5c4128' });
  [-1, 1].forEach((sx) => [0, 1].forEach((sz) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 8, 0.25), postMat);
    post.position.set(x + sx * width / 2, 4, zBase + side * sz * tiers * 1.6);
    group.add(post);
  }));
  // spanduk depan tribun
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.9, 0.9),
    new THREE.MeshLambertMaterial({ color: ROOF_COLORS[(Math.random() * ROOF_COLORS.length) | 0], side: THREE.DoubleSide })
  );
  banner.position.set(x, 0.75, zBase - side * 0.82);
  group.add(banner);
  return group;
}

export function createEnvironment({ length, riverHalf, quality, sunDir }) {
  const group = new THREE.Group();
  const crowdSpots = [];
  const x0 = -260;
  const x1 = length + 340;

  // tebing kiri dan kanan
  const bankMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  [-1, 1].forEach((side) => {
    group.add(new THREE.Mesh(bankGeometry(x0, x1, riverHalf - 3, riverHalf - 3 + BANK_DEPTH, side), bankMat));
  });

  // bukit jauh berkabut
  const hillMat = new THREE.MeshLambertMaterial({ color: '#4b6b45' });
  for (let i = 0; i < 14; i++) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rand(80, 160), rand(40, 90), 7), hillMat);
    hill.position.set(rand(x0, x1), 0, (Math.random() > 0.5 ? 1 : -1) * rand(260, 420));
    group.add(hill);
  }

  // pohon kelapa di tepi sungai
  const palms = [];
  const palmCount = quality.palms;
  for (let i = 0; i < palmCount; i++) {
    const side = i % 2 ? 1 : -1;
    const z = rand(riverHalf + 18, riverHalf + 45);
    palms.push({ x: rand(x0 + 40, x1 - 40), y: bankY(riverHalf, z) - 0.2, z: side * z, ry: rand(0, Math.PI * 2), s: rand(0.8, 1.25) });
  }
  group.add(scatterInstanced(palmGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), palms));

  // hutan di belakang
  const trees = [];
  for (let i = 0; i < quality.forest; i++) {
    const side = i % 2 ? 1 : -1;
    const z = rand(riverHalf + 45, riverHalf + 118);
    trees.push({ x: rand(x0, x1), y: bankY(riverHalf, z) - 0.3, z: side * z, ry: rand(0, 6), s: rand(0.9, 1.9) });
  }
  const greens = ['#2f5a26', '#3c6b2c', '#2a4d22', '#4a7a33', '#36602a'];
  group.add(scatterInstanced(treeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), trees, () => greens[(Math.random() * greens.length) | 0]));

  // tribun di dekat start, tengah, dan finis
  const standXs = [-20, 30, length * 0.5, length - 60, length - 10, length + 40];
  standXs.forEach((sx, i) => {
    [-1, 1].forEach((side) => {
      if (i % 2 === 0 || side > 0 || quality.name !== 'low') group.add(grandstand(sx, side, riverHalf, rand(22, 30), crowdSpots));
    });
  });

  // penonton berdiri di sepanjang tepian (lebih rapat dekat finis)
  const want = quality.crowd;
  let guard = 0;
  while (crowdSpots.length < want && guard++ < want * 4) {
    const nearFinish = Math.random() < 0.35;
    const x = nearFinish ? rand(length - 120, length + 60) : rand(-60, length + 60);
    const side = Math.random() > 0.5 ? 1 : -1;
    const depth = rand(0, 14) * (nearFinish ? 1 : 0.8);
    const z = side * (riverHalf + 1.5 + depth);
    const y = bankY(riverHalf, Math.abs(z));
    crowdSpots.push({ x, y, z, ry: (side > 0 ? Math.PI : 0) + rand(-0.4, 0.4) });
  }

  // payung dan tenda warna-warni di antara penonton
  const umbrellas = [];
  for (let i = 0; i < quality.props; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const z = riverHalf + rand(4, 16);
    umbrellas.push({ x: rand(-50, length + 60), y: bankY(riverHalf, z) + 2.6, z: side * z, s: rand(0.9, 1.3) });
  }
  const umbGeo = new THREE.ConeGeometry(1.4, 0.7, 10);
  group.add(scatterInstanced(umbGeo, new THREE.MeshLambertMaterial({ color: '#fff' }), umbrellas, () => ROOF_COLORS[(Math.random() * ROOF_COLORS.length) | 0]));
  const tents = [];
  for (let i = 0; i < quality.props / 3; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const z = riverHalf + rand(18, 28);
    tents.push({ x: rand(-80, length + 100), y: bankY(riverHalf, z) + 1.1, z: side * z, ry: Math.PI / 4, s: rand(1, 1.4) });
  }
  group.add(scatterInstanced(new THREE.ConeGeometry(4, 2.4, 4), new THREE.MeshLambertMaterial({ color: '#fff' }), tents, () => (Math.random() > 0.5 ? '#f4efe2' : ROOF_COLORS[(Math.random() * ROOF_COLORS.length) | 0])));

  // umbul-umbul di sepanjang tepian
  const poles = [];
  const flagsArr = [];
  for (let x = -40; x < length + 80; x += 18) {
    [-1, 1].forEach((side) => {
      poles.push({ x, y: 4.5, z: side * (riverHalf - 0.5) });
      flagsArr.push({ x: x + 0.5, y: 6.5, z: side * (riverHalf - 0.5), ry: side > 0 ? 0 : Math.PI });
    });
  }
  group.add(scatterInstanced(new THREE.CylinderGeometry(0.06, 0.08, 9, 5), new THREE.MeshLambertMaterial({ color: '#e8dcc2' }), poles));
  const flagGeo = new THREE.PlaneGeometry(1, 3.6);
  flagGeo.translate(0.5, 0, 0);
  group.add(scatterInstanced(flagGeo, new THREE.MeshLambertMaterial({ color: '#fff', side: THREE.DoubleSide }), flagsArr, (_, i) => ROOF_COLORS[i % ROOF_COLORS.length]));

  // perahu penonton yang ditambatkan di tepi
  const moored = [];
  for (let i = 0; i < quality.props / 2; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    moored.push({ x: rand(-60, length + 80), y: 0.1, z: side * (riverHalf - rand(1.5, 4)), ry: rand(-0.2, 0.2), s: 1 });
  }
  const sampan = new THREE.CylinderGeometry(0.7, 0.4, 7, 8, 1, true, 0, Math.PI);
  sampan.rotateZ(Math.PI / 2);
  sampan.rotateX(Math.PI);
  group.add(scatterInstanced(sampan, new THREE.MeshLambertMaterial({ color: '#fff', side: THREE.DoubleSide }), moored, () => ['#2f7fd1', '#d9472b', '#2fa36b', '#6b4a2b'][(Math.random() * 4) | 0]));

  // pelampung pembatas jalur
  const buoys = [];
  for (let lane = -2; lane <= 2; lane++) {
    for (let x = 0; x <= length; x += 10) buoys.push({ x, y: 0.12, z: lane * 10 + 0, s: 1, c: (x / 10) % 2 });
  }
  const buoyMesh = scatterInstanced(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshLambertMaterial({ color: '#fff' }), buoys, (b) => (b.c ? '#ffffff' : '#e5484d'));
  group.add(buoyMesh);

  // gapura dan garis finis
  group.add(gate(0, riverHalf, 'START', '#1f5c45', '#f2c14e'));
  group.add(gate(length, riverHalf, 'FINIS', '#b8261c', '#ffffff'));
  group.add(finishLine(length, riverHalf));
  group.add(finishLine(0, riverHalf));

  // masjid di kejauhan, lewat garis finis
  const m = mosque();
  m.position.set(length + 120, 2, -riverHalf - 70);
  m.rotation.y = 0.3;
  group.add(m);

  return { group, crowdSpots };
}
