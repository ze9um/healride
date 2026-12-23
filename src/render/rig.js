// 따로 움직이는 부품들을 관절 행렬(부품마다 하나)로 묶어 드로콜 하나로 그린다. 부품의 위치와 보임 여부는 원래 메쉬에서 매 프레임 읽는다.
import * as THREE from 'three';
import { uber } from './merge.js';
import { bikeShadeMat } from './shade.js';
/* 폰: 모양 오차 한도 안에서 삼각형을 줄이는 도구(meshoptimizer). 불러오지 못하면 거리별 단순화 단계를 그대로 쓴다 */
let simp = null; export const loadSimp = () => import('meshoptimizer/simplifier').then(async ({ MeshoptSimplifier: M }) => { if (!M.supported) return; await M.ready; simp = M; }).catch(() => {});
const slim = (g, s, c, col, err) => { const n = g.attributes.position.count, a = new Float32Array(n * 6), N = g.attributes.normal; for (let i = 0; i < n; i++) { a[i * 6] = N.getX(i); a[i * 6 + 1] = N.getY(i); a[i * 6 + 2] = N.getZ(i); if (col) { a[i * 6 + 3] = col.getX(i); a[i * 6 + 4] = col.getY(i); a[i * 6 + 5] = col.getZ(i); } } return simp.simplifyWithAttributes(new Uint32Array(g.index.array.subarray(s, s + c)), g.attributes.position.array, 3, a, 6, [.015, .015, .015, .1, .1, .1], null, 0, err, ['ErrorAbsolute', 'Sparse'])[0]; };
const patch = (sh, uB, n) => { sh.uniforms.uB = uB; sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aB; uniform mat4 uB[${n}];`).replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = (uB[int(aB + .5)]*vec4(transformed, 1.)).xyz;'); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = mat3(uB[int(aB + .5)])*objectNormal;'); };
/** list의 메쉬를 lv 단계 모델로 묶는다. err(m)가 있고 도구가 준비됐으면 3인칭 모델(1단계)에서 그 오차까지 줄여 쓴다. shadow면 BikeShade가 태양 쪽에서 그릴 메쉬가 된다 */
export function rig(root, list, lv, shadow, err = 0) {
  const P = [], N = [], C = [], R = [], B = [], I = []; root.updateMatrixWorld(true);
  list.forEach((o, b) => { const g = o.geometry, m = o.material, L = g.userData.lv, few = err && simp && g.index && g.attributes.normal, [s, c] = L ? L[Math.min(L.length - 1, few ? 1 : lv)] : [0, g.index ? g.index.count : g.attributes.position.count], p = g.attributes.position, q = g.attributes.normal, col = m.vertexColors && g.attributes.color, rm = g.attributes.aRM, e = m.userData.env ? m.envMapIntensity / .7 : 0, flip = o.matrixWorld.determinant() < 0, map = new Map();
    const cut = few && c > 300 ? slim(g, s, c, !shadow && col, err) : null, v = (k) => { const i = cut ? cut[k] : g.index ? g.index.array[s + k] : k; let j = map.get(i); if (j === undefined) { map.set(i, j = B.length); B.push(b); P.push(p.getX(i), p.getY(i), p.getZ(i)); if (!shadow) { N.push(q.getX(i), q.getY(i), q.getZ(i)); C.push(m.color.r * (col ? col.getX(i) : 1), m.color.g * (col ? col.getY(i) : 1), m.color.b * (col ? col.getZ(i) : 1)); if (rm) R.push(rm.getX(i), rm.getY(i), rm.getZ(i)); else R.push(m.roughness, m.metalness, e); } } return j; };
    for (let k = 0, e = cut ? cut.length : c; k < e; k += 3) { const x = v(k), y = v(k + 1), z = v(k + 2); if (flip) I.push(x, z, y); else I.push(x, y, z); } });
  const g = new THREE.BufferGeometry(), F = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); F('position', P, 3); F('aB', B, 1); if (!shadow) { F('normal', N, 3); F('color', C, 3); F('aRM', R, 3); } g.setIndex(B.length > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  const n = list.length, uB = { value: list.map(() => new THREE.Matrix4()) }; let mat;
  if (shadow) mat = bikeShadeMat(uB, n); else { mat = uber((sh) => patch(sh, uB, n), 'rig' + n); mat.side = THREE.DoubleSide; }
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -6; m.receiveShadow = !shadow; m.userData.th = 1; m.userData.rig = 1;
  if (shadow) m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
  const inv = new THREE.Matrix4(), seen = (o) => { for (let q = o; q && q !== root; q = q.parent) if (!q.visible) return false; return true; };
  m.userData.pose = () => { inv.copy(root.matrixWorld).invert(); for (let i = 0; i < n; i++) { const M = uB.value[i]; if (seen(list[i])) M.multiplyMatrices(inv, list[i].matrixWorld); else M.makeScale(0, 0, 0); } };
  return m;
}
