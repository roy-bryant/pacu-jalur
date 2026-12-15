import * as THREE from 'three';

// Air sungai prosedural: gelombang di vertex, riak + pantulan langit + kilau matahari di fragment.
// Tanpa tekstur sehingga ringan dan tidak perlu mengunduh aset.

const vertex = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  #include <fog_pars_vertex>

  float wave(vec2 p, vec2 dir, float freq, float speed, float amp) {
    return sin(dot(p, dir) * freq + uTime * speed) * amp;
  }

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec2 p = world.xz;
    float h = wave(p, normalize(vec2(1.0, 0.3)), 0.21, 1.3, 0.09)
            + wave(p, normalize(vec2(-0.4, 1.0)), 0.37, 1.7, 0.05)
            + wave(p, normalize(vec2(0.8, -0.6)), 0.9, 2.6, 0.02);
    world.y += h;
    float e = 0.5;
    float hx = wave(p + vec2(e, 0.0), normalize(vec2(1.0, 0.3)), 0.21, 1.3, 0.09)
             + wave(p + vec2(e, 0.0), normalize(vec2(-0.4, 1.0)), 0.37, 1.7, 0.05);
    float hz = wave(p + vec2(0.0, e), normalize(vec2(1.0, 0.3)), 0.21, 1.3, 0.09)
             + wave(p + vec2(0.0, e), normalize(vec2(-0.4, 1.0)), 0.37, 1.7, 0.05);
    vNormalW = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uRiverHalf;
  uniform vec4 uBoats[MAX_BOATS]; // x, z, aktif, kemiringan (yaw diabaikan: perahu selalu lurus)
  uniform float uBoatHalfLen;
  uniform float uBoatHalfW;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  #include <fog_pars_fragment>

  // air tidak digambar di dalam tapak lambung, agar gelombang tidak terlihat menembus perahu
  bool insideHull(vec2 p) {
    for (int i = 0; i < MAX_BOATS; i++) {
      vec4 b = uBoats[i];
      if (b.z < 0.5) continue;
      vec2 l = p - b.xy;
      float t = l.x / (uBoatHalfLen * 2.0) + 0.5;
      if (t <= 0.015 || t >= 0.985) continue;
      float w = pow(sin(3.14159265 * t), 0.55) * uBoatHalfW * 0.94;
      if (abs(l.y) < w) return true;
    }
    return false;
  }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  void main() {
    if (insideHull(vWorld.xz)) discard;
    // riak kecil untuk detail permukaan
    vec2 p = vWorld.xz;
    float n1 = noise(p * 0.55 + vec2(uTime * 0.35, uTime * 0.12));
    float n2 = noise(p * 1.4 - vec2(uTime * 0.25, -uTime * 0.4));
    vec3 n = normalize(vNormalW + vec3(n1 - 0.5, 0.0, n2 - 0.5) * 0.16);

    vec3 viewDir = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);
    fres = clamp(0.04 + fres * 0.6, 0.0, 1.0);

    // air lebih keruh di tengah, sedikit lebih terang dekat tepian
    float edge = smoothstep(uRiverHalf - 14.0, uRiverHalf, abs(vWorld.z));
    vec3 body = mix(uDeep, uShallow, edge * 0.7 + n1 * 0.15);

    vec3 refl = mix(uHorizon, uSky, clamp(reflect(-viewDir, n).y * 2.5, 0.0, 1.0));
    vec3 col = mix(body, refl, fres * 0.55);

    vec3 h = normalize(uSunDir + viewDir);
    // kilau air bergaya anime: bercak terang bertepi tegas, bukan gradasi halus
    float spec = smoothstep(0.55, 0.62, pow(max(dot(n, h), 0.0), 220.0)) * 1.4;
    col += uSunColor * spec;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export const MAX_BOATS = 6;

export function createWater({ length, start, halfWidth, segX, segZ, sunDir, boatHalfLen = 13, boatHalfW = 0.95 }) {
  const geo = new THREE.PlaneGeometry(length, halfWidth * 2 + 30, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    fog: true,
    defines: { MAX_BOATS },
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#1f4f4a') },
        uShallow: { value: new THREE.Color('#477a66') },
        uSky: { value: new THREE.Color('#5d93bd') },
        uHorizon: { value: new THREE.Color('#a9c2bd') },
        uSunDir: { value: sunDir.clone() },
        uSunColor: { value: new THREE.Color('#fff1cf') },
        uRiverHalf: { value: halfWidth },
        uBoats: { value: Array.from({ length: MAX_BOATS }, () => new THREE.Vector4()) },
        uBoatHalfLen: { value: boatHalfLen },
        uBoatHalfW: { value: boatHalfW },
      },
    ]),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(start + length / 2, 0, 0);
  mesh.renderOrder = 0;
  return {
    mesh,
    update(t) { mat.uniforms.uTime.value = t; },
    /** posisi tengah tiap perahu: [{ x, z }] */
    setBoats(list) {
      const u = mat.uniforms.uBoats.value;
      for (let i = 0; i < MAX_BOATS; i++) {
        const b = list[i];
        if (b) u[i].set(b.x, b.z, 1, 0); else u[i].set(0, 0, 0, 0);
      }
    },
  };
}

/** Tinggi gelombang di titik (x, z), sama dengan shader, untuk mengapungkan perahu. */
export function waveHeight(x, z, t) {
  const w = (dx, dz, f, s, a) => {
    const l = Math.hypot(dx, dz);
    return Math.sin(((x * dx + z * dz) / l) * f + t * s) * a;
  };
  return w(1, 0.3, 0.21, 1.3, 0.09) + w(-0.4, 1, 0.37, 1.7, 0.05) + w(0.8, -0.6, 0.9, 2.6, 0.02);
}

// Jejak buih di belakang perahu.
const wakeVertex = /* glsl */ `
  varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const wakeFragment = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  void main() {
    // vUv.x: 0 = buritan, 1 = jauh di belakang; vUv.y: lebar
    float along = vUv.x;
    float across = abs(vUv.y - 0.5) * 2.0;
    float spread = 0.12 + along * 0.85;
    float arms = 1.0 - smoothstep(0.0, 0.16, abs(across - spread));
    float center = (1.0 - smoothstep(0.0, 0.18 + along * 0.2, across)) * (1.0 - along) * 0.9;
    float foam = max(arms * 0.85, center);
    float grain = noise(vec2(along * 40.0 + uTime * 6.0, vUv.y * 18.0));
    foam *= 0.55 + grain * 0.6;
    foam *= (1.0 - along) * smoothstep(0.0, 0.04, along + 0.02);
    float a = foam * clamp(uSpeed, 0.0, 1.0);
    gl_FragColor = vec4(vec3(0.93, 0.95, 0.92), a * 0.85);
    #include <fog_fragment>
  }
`;

export function createWake() {
  const geo = new THREE.PlaneGeometry(34, 14, 1, 1);
  geo.rotateX(-Math.PI / 2);
  // geser agar titik awal (u=0) berada di buritan, membentang ke belakang (-x)
  geo.translate(-17, 0, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  const mat = new THREE.ShaderMaterial({
    vertexShader: wakeVertex,
    fragmentShader: wakeFragment,
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uSpeed: { value: 0 } }]),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return { mesh, mat };
}
