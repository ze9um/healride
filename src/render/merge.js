// 같은 부모에 붙은 단색 부품을 메쉬 하나로 합친다. 색·거칠기·금속성·환경광은 정점에 담아 드로콜만 줄고 모양은 그대로다.
import * as THREE from 'three';
import { hook } from './atmosphere.js';
import { addLevel, useLods } from './lod.js';
export const uber = (mod, key = '') => hook(new THREE.MeshStandardMaterial({ envMapIntensity: .7, vertexColors: true }), (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRM; varying vec3 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRM = aRM;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRM;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;').replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', 'irradiance += vRM.z*getIBLIrradiance( geometryNormal );').replace('radiance += iblRadiance;', 'radiance += vRM.z*iblRadiance;')); mod?.(sh);
}, 'bkMerged' + key, true);
const plain = (o, keep) => { const m = o.material; return o.isMesh && !o.isInstancedMesh && !o.children.length && !o.name && o.visible && !keep.has(o) && m.userData?.plain && !m.map && !m.transparent && !m.emissive.getHex(); };
/** mats: { [THREE.FrontSide], [THREE.DoubleSide] } 합친 메쉬가 쓸 재질. near(): 원래 정밀도로 그릴지 */
export function mergeParts(root, mats, keep, near) {
  const parents = []; root.traverse((o) => { if (o.children.length > 1) parents.push(o); });
  for (const par of parents) for (const side of [THREE.FrontSide, THREE.DoubleSide]) {
    const list = par.children.filter((o) => plain(o, keep) && o.material.side === side); if (list.length < 2) continue;
    const parts = []; let nv = 0; const seg = [0, 0, 0, 0];
    for (const o of list) { const g = o.geometry, n = g.attributes.position.count; if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i)); if (!g.userData.lv && g.index.count >= 2400) { addLevel(g, .0065); addLevel(g, .024, false); addLevel(g, .015); } g.computeBoundingSphere(); o.updateMatrix();
      const lv = g.userData.lv || [[0, g.index.count]], small = !(o.userData.cs ?? o.castShadow) || g.boundingSphere.radius < .03, r = [lv[0], lv[1] || lv[0], small ? [0, 0] : lv[2] || lv[0], lv[3] || lv[1] || lv[0]]; /* 화면용 원본·3인칭, 그림자용, 폰 3인칭 */ r.forEach((x, k) => { seg[k] += x[1]; }); parts.push({ o, g, n, r, v0: nv }); nv += n; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), R = new Float32Array(nv * 3), I = new Uint32Array(seg[0] + seg[1] + seg[2] + seg[3]), at = [0, seg[0], seg[0] + seg[1], seg[0] + seg[1] + seg[2]], v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const { o, g, n, r, v0 } of parts) { const m = o.material, p = g.attributes.position, q = g.attributes.normal, c = m.vertexColors && g.attributes.color, flip = o.matrix.determinant() < 0, e = m.userData.env ? m.envMapIntensity / .7 : 0; nm.getNormalMatrix(o.matrix);
      for (let i = 0; i < n; i++) { const k = (v0 + i) * 3; v.fromBufferAttribute(p, i).applyMatrix4(o.matrix).toArray(P, k); v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, k); C[k] = m.color.r * (c ? c.getX(i) : 1); C[k + 1] = m.color.g * (c ? c.getY(i) : 1); C[k + 2] = m.color.b * (c ? c.getZ(i) : 1); R[k] = m.roughness; R[k + 1] = m.metalness; R[k + 2] = e; }
      r.forEach(([s, len], l) => { const src = g.index.array; for (let i = 0; i < len; i += 3) { const a = src[s + i], b = src[s + i + 1], d = src[s + i + 2], k = at[l]; I[k] = v0 + a; I[k + 1] = v0 + (flip ? d : b); I[k + 2] = v0 + (flip ? b : d); at[l] += 3; } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aRM', new THREE.BufferAttribute(R, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.userData.lv = [[0, seg[0]], [seg[0], seg[1]], [seg[0] + seg[1], seg[2]], [seg[0] + seg[1] + seg[2], seg[3]]]; g.setDrawRange(0, seg[0]);
    const o = new THREE.Mesh(g, mats[side]); o.castShadow = seg[2] > 0; o.receiveShadow = true; o.userData.th = 1; useLods(o, near, 2);
    const used = new Set(); root.traverse((x) => { if (x.isMesh && !list.includes(x)) used.add(x.geometry); }); for (const { o: x, g: y } of parts) { par.remove(x); if (!used.has(y)) y.dispose(); } par.add(o);
  }
}
