import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Ribuan penonton dari satu model sederhana (InstancedMesh). Lompatan dan lambaian tangan
// dihitung di vertex shader sehingga CPU hampir tidak terbebani.

const SHIRTS = ['#e5484d', '#f2c14e', '#3aa3ff', '#ffffff', '#3fbf7f', '#f07c2b', '#b55bd6', '#1e2a3a', '#e85d9b', '#9ad0ff', '#c7d36b', '#ffe3b3'];

function personGeometry() {
  const tag = (g, part) => {
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
    return g;
  };
  const body = new THREE.CylinderGeometry(0.2, 0.17, 1.25, 6, 1);
  body.translate(0, 0.62, 0);
  const head = new THREE.SphereGeometry(0.14, 7, 5);
  head.translate(0, 1.42, 0);
  const armL = new THREE.BoxGeometry(0.08, 0.55, 0.08);
  armL.translate(-0.25, 1.0, 0);
  const armR = new THREE.BoxGeometry(0.08, 0.55, 0.08);
  armR.translate(0.25, 1.0, 0);
  [body, head, armL, armR].forEach((g) => g.deleteAttribute('uv'));
  return mergeGeometries([tag(body, 0), tag(head, 3), tag(armL, 1), tag(armR, 2)]);
}

export function createCrowd({ spots, color }) {
  const geo = personGeometry();
  const count = spots.length;
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) phase[i] = Math.random();
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));

  const mat = new THREE.MeshLambertMaterial({ color: color || '#ffffff' });
  const uniforms = { uTime: { value: 0 }, uFocusX: { value: 0 }, uExcite: { value: 0.2 } };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aPart;
        attribute float aPhase;
        uniform float uTime;
        uniform float uFocusX;
        uniform float uExcite;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ix = instanceMatrix[3].x;
        float near = 1.0 - smoothstep(10.0, 70.0, abs(ix - uFocusX));
        float ex = clamp(uExcite * 0.35 + near * uExcite, 0.0, 1.0);
        float beat = sin(uTime * (6.0 + aPhase * 4.0) + aPhase * 6.2831);
        if (aPart > 0.5 && aPart < 2.5) {
          float side = aPart < 1.5 ? -1.0 : 1.0;
          float up = ex * (0.6 + 0.4 * beat) * 2.6 * step(0.35, fract(aPhase * 7.0));
          vec2 pivot = vec2(0.25 * side, 1.27);
          vec2 p = transformed.xy - pivot;
          float a = -side * up;
          transformed.xy = pivot + vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
        }
        transformed.y += max(0.0, beat) * ex * 0.28 * step(0.5, fract(aPhase * 3.0));`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          if (aPart > 2.5) vColor.xyz = mix(vec3(0.33, 0.19, 0.1), vec3(0.55, 0.36, 0.22), aPhase);
        #endif`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const d = new THREE.Object3D();
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    d.position.set(s.x, s.y, s.z);
    d.rotation.set(0, s.ry ?? 0, 0);
    d.scale.setScalar(s.scale ?? 0.9 + Math.random() * 0.2);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    mesh.setColorAt(i, c.set(SHIRTS[(Math.random() * SHIRTS.length) | 0]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return {
    mesh,
    update(t, focusX, excite) {
      uniforms.uTime.value = t;
      uniforms.uFocusX.value = focusX;
      uniforms.uExcite.value += (excite - uniforms.uExcite.value) * 0.05;
    },
  };
}
