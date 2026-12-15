import * as THREE from 'three';

// Gaya gambar "cat air + anime":
// 1. toonify() mengganti bahan Standard/Lambert menjadi MeshToonMaterial (bayangan berundak ala anime).
// 2. PaintPass merender adegan ke tekstur, lalu satu shader layar penuh menambahkan garis tinta
//    dari kedalaman, warna yang merembes, pigmen menumpuk di tepi, dan tekstur kertas.

let gradientMap = null;
function toonGradient() {
  if (gradientMap) return gradientMap;
  gradientMap = new THREE.DataTexture(new Uint8Array([96, 170, 235, 255]), 4, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

/** Ganti semua bahan Standard/Lambert di adegan menjadi bahan toon. Shader khusus (air, langit) tidak disentuh. */
export function toonify(root) {
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const swap = (m) => {
      if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return m;
      if (cache.has(m)) return cache.get(m);
      const t = new THREE.MeshToonMaterial({
        color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side,
        transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, alphaTest: m.alphaTest,
        gradientMap: toonGradient(),
      });
      if (m.onBeforeCompile) {
        t.onBeforeCompile = m.onBeforeCompile;
        t.customProgramCacheKey = () => `toon-${m.uuid}`;
      }
      cache.set(m, t);
      m.map = null; // peta tekstur dipakai bahan baru, jangan ikut dibuang
      m.dispose();
      return t;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
}

const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const frag = `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uNear;
uniform float uFar;
uniform float uScale;
varying vec2 vUv;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){ return noise(p) * 0.55 + noise(p * 2.1 + 3.1) * 0.3 + noise(p * 4.3 + 7.7) * 0.15; }
float lin(vec2 uv){
  float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}

void main(){
  vec2 px = 1.0 / uRes;
  vec2 sc = gl_FragCoord.xy / uScale; // koordinat CSS-piksel agar tekstur sama di layar padat
  // warna merembes: geser sampel sedikit mengikuti noise yang diam
  vec2 w = vec2(fbm(sc * 0.045), fbm(sc * 0.045 + 19.3)) - 0.5;
  vec2 uv = vUv + w * px * 5.0 * uScale;
  vec3 col = texture2D(tColor, uv).rgb;
  vec2 o = px * 2.5 * uScale;
  vec3 avg = (texture2D(tColor, uv + vec2(o.x, 0.0)).rgb + texture2D(tColor, uv - vec2(o.x, 0.0)).rgb
            + texture2D(tColor, uv + vec2(0.0, o.y)).rgb + texture2D(tColor, uv - vec2(0.0, o.y)).rgb) * 0.25;
  col = mix(col, avg, 0.3);

  #ifdef TONE_MAPPING
    col = toneMapping(col);
    avg = toneMapping(avg);
  #endif
  col = linearToOutputTexel(vec4(col, 1.0)).rgb;
  avg = linearToOutputTexel(vec4(avg, 1.0)).rgb;

  // pigmen menumpuk di batas warna (tepi basah cat air)
  float edgeC = clamp(length(col - avg) * 2.2, 0.0, 1.0);
  col *= 1.0 - edgeC * 0.22;

  // sedikit lebih jenuh dan cerah, khas latar anime
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = clamp(mix(vec3(lum), col, 1.14), 0.0, 1.0);

  // garis tinta dari selisih kedalaman
  float d = lin(vUv);
  vec2 q = px * uScale;
  float dx = lin(vUv + vec2(q.x, 0.0)) - lin(vUv - vec2(q.x, 0.0));
  float dy = lin(vUv + vec2(0.0, q.y)) - lin(vUv - vec2(0.0, q.y));
  float e = (abs(dx) + abs(dy)) / max(d, 0.5);
  float ink = smoothstep(0.035, 0.11, e) * (1.0 - smoothstep(140.0, 420.0, d));
  ink *= 0.75 + 0.25 * noise(sc * 0.7); // garis tangan, tidak rata
  col = mix(col, vec3(0.16, 0.13, 0.12), ink * 0.82);

  // tekstur kertas: butir dan serat
  float grain = fbm(sc * 0.55);
  float fiber = noise(sc * vec2(0.9, 0.07));
  col *= 0.94 + grain * 0.07 + fiber * 0.02;
  // granulasi pigmen di nada gelap-menengah
  col *= 1.0 - (1.0 - grain) * (1.0 - lum) * 0.07;
  // sorotan memudar ke warna kertas
  col = mix(col, vec3(0.985, 0.955, 0.89), smoothstep(0.82, 1.0, lum) * 0.35);
  // vinyet lembut seperti tepi lukisan
  vec2 v = vUv - 0.5;
  col *= 1.0 - dot(v, v) * 0.32;

  gl_FragColor = vec4(col, 1.0);
}`;

export class PaintPass {
  constructor(renderer, samples) {
    this.renderer = renderer;
    this.size = new THREE.Vector2();
    const depth = new THREE.DepthTexture(1, 1);
    depth.type = THREE.UnsignedIntType;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples,
      depthTexture: depth,
      depthBuffer: true,
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: depth },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.5 },
        uFar: { value: 4000 },
        uScale: { value: 1 },
      },
      vertexShader: vert,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  render(scene, camera) {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) {
      this.target.setSize(this.size.x, this.size.y);
      this.material.uniforms.uRes.value.copy(this.size);
    }
    this.material.uniforms.uScale.value = r.getPixelRatio();
    this.material.uniforms.uNear.value = camera.near;
    this.material.uniforms.uFar.value = camera.far;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }

  dispose() {
    this.target.depthTexture.dispose();
    this.target.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
