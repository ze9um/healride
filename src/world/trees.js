// 절차적 나무: 근거리 메시(2단계) + 원거리 임포스터(알베도/노멀 아틀라스)
import * as THREE from 'three';
import { PHONE } from '../core/phone.js';
import { height, mask, ground, WORLD, LENGTH, point, halfAt, branches, nearMain, sectionWeights, onBridge, nearRoad, nearRiver, AVENUES } from './route.js';
import { fogged, hook, U, SKY_GLSL, WIND_GLSL } from '../render/atmosphere.js';
import { T } from '../core/assets.js';
import { addIndex, addLevel, useLods } from '../render/lod.js';
import { SEASONS, treeTone, makeSeasonLeaves } from './season.js';
import { rng, hash2, clamp, smooth, snoise, lerp } from '../core/noise.js';

/* 종 정의. leaf 크기/개수는 근거리 기준 */
const SP = [ // cl: 잎 덩어리 반지름(가지 길이 대비), fy: 덩어리 높이 비율, per: 덩어리마다 카드 수
  // 소나무: 굽은 붉은 줄기 위쪽에 납작한 구름 같은 덩어리가 층진다
  { n: 'redpine', H: 12.5, r: .2, start: .5, n1: 12, len: (t) => 3.7 * (1 - .62 * t) * (.8 + .45 * Math.sin(t * 5 + .6)), up: .16, n2: 4, bark: 'pine', leaf: 'pine', size: 1.35, per: 8, cl: .46, cm: .95, fy: .42, wob: .95, tint: [.74, .76, .60], barkTint: [1.12, .86, .70], flat: .5 },
  // 참나무: 덩어리가 고르지 않은 둥근 수관
  { n: 'oak', H: 13.5, r: .22, start: .27, n1: 15, len: (t) => 4.5 * Math.sin(Math.PI * (.2 + .70 * t)) * (.86 + .22 * Math.sin(t * 17)) + .3, up: .5, n2: 5, bark: 'oak', leaf: 'oak', size: 1.7, per: 6, cl: .34, cm: 1.1, fy: .8, wob: .28, tint: [.86, .80, .68], barkTint: [.8, .8, .76] },
  // 느티나무: 낮게 갈라져 부채꼴로 퍼지는 넓고 둥근 수관
  { n: 'zelkova', H: 11, r: .25, start: .2, n1: 16, len: (t) => 5.6 * Math.sin(Math.PI * (.24 + .58 * t)) * (.92 + .12 * Math.sin(t * 21)) + .2, up: .82, n2: 5, bark: 'oak', leaf: 'ash', size: 1.65, per: 6, cl: .31, cm: 1.15, fy: .74, wob: .2, tint: [.94, .84, .66], barkTint: [.85, .82, .78] },
  { n: 'sapling', H: 6, r: .085, start: .3, n1: 9, len: (t) => 2.0 * Math.sin(Math.PI * (.25 + .62 * t)) + .2, up: .6, n2: 3, bark: 'oak', leaf: 'oak', size: 1.05, per: 5, cl: .40, cm: .6, fy: .85, wob: .2, tint: [.98, .90, .68], barkTint: [.8, .78, .7] },
  // 단풍·벚나무: 낮고 넓게, 옆으로 층진 가지
  { n: 'maple', H: 6.8, r: .14, start: .32, n1: 12, len: (t) => 3.9 * Math.sin(Math.PI * (.3 + .56 * t)) + .15, up: .42, n2: 5, bark: 'oak', leaf: 'aspen', size: 1.2, per: 6, cl: .34, cm: .82, fy: .58, wob: .3, tint: [.86, .33, .22], barkTint: [.75, .72, .7] },
  // 은행나무: 가지가 위로 뻗은 갸름한 원뿔
  { n: 'ginkgo', H: 11.5, r: .17, start: .24, n1: 18, len: (t) => 2.7 * Math.pow(1 - t, .75) + .45, up: .78, n2: 4, bark: 'oak', leaf: 'aspen', size: 1.15, per: 5, cl: .38, cm: .7, fy: 1.0, wob: .1, tint: [1.0, .92, .42], barkTint: [.9, .86, .8] },
  // 메타세쿼이아·낙엽송: 곧은 줄기에 좁고 뾰족한 원뿔
  { n: 'larch', H: 16.5, r: .2, start: .13, n1: 34, len: (t) => 2.7 * Math.pow(1 - t, .85) + .18, up: .12, n2: 4, bark: 'pine', leaf: 'pine', size: 1.05, per: 4, cl: .42, cm: .5, fy: .62, wob: .05, tint: [.68, .72, .56], barkTint: [.9, .8, .7] },
  { n: 'shrub', H: 1.7, r: .03, start: .05, n1: 7, len: (t) => .95, up: .8, n2: 2, bark: 'oak', leaf: 'ash', size: .85, per: 5, cl: .62, cm: .5, fy: .85, wob: .3, tint: [.86, .88, .6], barkTint: [.7, .65, .6] },
];
export const SPECIES = Object.fromEntries(SP.map((s, i) => [s.n, i]));

function generate(sp, seed, lod) {
  const r = rng(seed), V = (x, y, z) => new THREE.Vector3(x, y, z), B = { p: [], n: [], u: [], i: [] }, L = { p: [], n: [], u: [], i: [], a: [], o: [], g: [] };
  const tube = (pts, rad, seg, draw) => { // 정점 재사용 튜브
    if (!draw) return; if (lod && pts.length > 4) { const k = (_, i) => i === 0 || i === pts.length - 1 || (pts.length > 6 ? i % 2 : i % 2 === 0); rad = rad.filter(k); pts = pts.filter(k); } /* 한 걸음 떨어지면 마디를 반으로 합쳐도 휜 모양은 같다 */ const b0 = B.p.length / 3; let vlen = 0; const up = V(.13, .2, .97).normalize();
    pts.forEach((p, k) => { const d = (pts[k + 1] || p).clone().sub(pts[k - 1] || p).normalize(), x = up.clone().cross(d).normalize(), y = d.clone().cross(x); if (k) vlen += p.distanceTo(pts[k - 1]);
      for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); const q = p.clone().addScaledVector(n, rad[k]); B.p.push(q.x, q.y, q.z); B.n.push(n.x, n.y, n.z); B.u.push(j / seg * Math.max(1, Math.round(rad[0] * 7)), vlen * .55); } });
    for (let k = 0; k < pts.length - 1; k++) for (let j = 0; j < seg; j++) { const a = b0 + k * (seg + 1) + j, b = a + seg + 1; B.i.push(a, a + 1, b, a + 1, b + 1, b); }
  };
  const clumps = [];
  const H = sp.H, K = 9, trunk = [], tr = [], wx = r() * 6, wz = r() * 6;
  for (let k = 0; k <= K; k++) { const t = k / K, w = sp.wob * H * .09; trunk.push(V(Math.sin(t * 3.1 + wx) * w * t - Math.sin(wx) * 0, k ? t * H : -.5, Math.sin(t * 2.6 + wz) * w * t)); tr.push(sp.r * (1 - t * .86) * (k === 0 ? 1.45 : k === 1 ? 1.02 : 1)); }
  tube(trunk, tr, lod ? 5 : 9, true);
  const tAt = (t) => { const f = Math.min(K - .001, t * K), i = Math.floor(f); return trunk[i].clone().lerp(trunk[i + 1], f - i); };
  for (let i = 0; i < sp.n1; i++) {
    const t = i / (sp.n1 - 1), h = lerp(sp.start, .985, Math.pow(t, .9)), o = tAt(h), az = i * 2.39996 + r() * .7, len = Math.max(.3, sp.len(t) * (.8 + .4 * r())), el = sp.up + (r() - .5) * .3 + t * .35;
    const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), pts = [], rd = [], br = Math.min(sp.r * .42, len * .028) + .008;
    for (let k = 0; k <= 4; k++) { const q = k / 4; pts.push(o.clone().addScaledVector(dir, len * q).add(V((r() - .5) * .14 * len * q, (sp.flat ? .1 : .16) * len * q * q - .02 * len, (r() - .5) * .14 * len * q))); rd.push(br * (1 - q * .8)); }
    tube(pts, rd, lod ? 3 : 5, !lod || br > .03);
    const bAt = (q) => { const f = Math.min(3.999, q * 4), k = Math.floor(f); return pts[k].clone().lerp(pts[k + 1], f - k); };
    { const R = Math.max(sp.cm * .62, Math.min(sp.cm * 1.5, len * sp.cl + sp.cm * .25)) * (.86 + .3 * r()); clumps.push([bAt(3.1 / 4).lerp(pts[4], .35), R, i]); if (len > sp.cm * 2.4) clumps.push([bAt(.46).add(V(0, R * .16, 0)), R * .78, i + .5]); }
    for (let j = 0; j < sp.n2; j++) {
      const q = lerp(.3, .98, (j + r() * .6) / sp.n2), a = bAt(q), sd = (j % 2 ? 1 : -1) * (.6 + .5 * r()), d2 = dir.clone().applyAxisAngle(V(0, 1, 0), sd); d2.y += (r() - .35) * .7; d2.normalize();
      const l2 = len * .42 * (1.15 - q * .55) * (.7 + .6 * r()), e = a.clone().addScaledVector(d2, l2); tube([a, a.clone().lerp(e, .5).add(V(0, .04 * l2, 0)), e], [br * .45, br * .3, br * .1], 3, !lod);
    }
  }
  /* 잎: 가지 끝마다 둥근 덩어리를 두고 그 겉면에 카드를 흩는다. 카드는 셰이더에서 늘 보는 쪽을 향하므로 옆모습이 뾰족해지지 않고, 적은 수로 채워진다.
     먼 단계는 카드 수를 줄이고 그만큼 키워 덩어리의 윤곽을 지킨다 */
  clumps.push([tAt(.985), sp.cm * .72, 99]);
  const cy = H * (sp.start + 1) * .5, ext = H * (1 - sp.start) * .55, rx = Math.max(1.1, sp.len(.4) + .5), r2 = rng(seed + 5), GROW = 1.3; let acc = 0, best = 0;
  for (const [c, R, id] of clumps) { const n = Math.max(3, Math.round(sp.per * (R / sp.cm) ** 1.4)), tone = r2(), ph = r2() * 6.28;
    for (let k = 0; k < n; k++) {
      const y = 1 - 2 * (k + .5) / n, q = Math.sqrt(1 - y * y), a = k * 2.39996 + ph, d = V(Math.cos(a) * q, y, Math.sin(a) * q), rr = .62 + .3 * r2(), z = r2(), ang = r2() * 6.28, vs = r2(); acc += .55; const kept = acc >= 1; if (kept) acc -= 1; else if (lod) continue; /* 두 단계가 같은 카드를 나눠 쓴다: 가까운 모델에서 남길 카드에 표시(+2)를 해 두고, 멀어지며 나머지를 줄인다 */
      const g = d.clone().multiplyScalar(rr), P = c.clone().add(V(g.x * R, g.y * R * sp.fy, g.z * R)), s = sp.size * (.8 + .4 * vs) * Math.min(1.15, .55 + .45 * R / sp.cm) * (lod ? GROW : 1) * .5;
      const nrm = V(P.x / rx, (P.y - cy) / ext, P.z / rx), out = Math.min(1, nrm.length()); nrm.y += .2; nrm.normalize();
      const ao = clamp((.30 + .70 * smooth(.25, .95, out)) * (.62 + .38 * smooth(-.85, .55, g.y)) * (.80 + .20 * clamp((P.y - cy) / ext + .7)) * (.9 + .16 * tone), 0, 1), b0 = L.p.length / 3, ca = Math.cos(ang) * s, sa = Math.sin(ang) * s; best = Math.max(best, s);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { L.p.push(P.x, P.y, P.z); L.n.push(nrm.x, nrm.y, nrm.z); L.u.push(u * .5 + .5, v * .5 + .5); L.a.push(!lod && kept ? ao + 2 : ao, z); L.o.push(u * ca - v * sa, u * sa + v * ca); L.g.push(g.x, g.y, g.z, R); }
      L.i.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    } }
  const G = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); if (o.a) { g.setAttribute('aL', new THREE.Float32BufferAttribute(o.a, 2)); g.setAttribute('aO', new THREE.Float32BufferAttribute(o.o, 2)); g.setAttribute('aG', new THREE.Float32BufferAttribute(o.g, 4)); } g.setIndex(o.i); return g; };
  const R = { bark: G(B), leaf: G(L) }; R.leaf.userData.pad = best; return R;
}

/* 보는 쪽을 향한 잎 카드. T: 나무 기준 좌표에서 카메라 쪽. 위를 똑바로 볼 때 돌지 않도록 기준 축을 살짝 기울인다 */
const CARD = `attribute vec2 aO; attribute vec4 aG; vec3 cardOff(vec3 T){ vec3 X = normalize(cross(vec3(.12,1.,.07), T)), Y = cross(T, X); return X*aO.x + Y*aO.y; }
vec3 cardN(vec3 n, vec3 T, vec3 o){ return normalize(n*.62 + aG.xyz*.72 + o/aG.w*.42 + T*.12); }`;
const CARD_T = 'mat3 cR = mat3(instanceMatrix); float cS = length(cR[0]); vec3 cT = normalize((cameraPosition - (instanceMatrix*vec4(position,1.)).xyz)*cR), cO = cardOff(cT);';
export const LEAF_RE = `
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot(geometryNormal, directLight.direction); float wrap = saturate(nl*.72+.28); float back = pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.) ;
  vec3 trans = material.diffuseColor*vec3(1.25,1.3,.55)*(saturate(-nl*.6+.35)*.55 + back*.9);
  reflectedLight.directDiffuse += directLight.color*(wrap*material.diffuseColor + trans)*RECIPROCAL_PI*gLeafAO; }
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
const NEAR0 = PHONE ? 15 : 23.5, L0 = 3, NEAR = PHONE ? 60 : 72, NEARS = PHONE ? 60 : NEAR, FADE = PHONE ? 18 : 24, FARD = 900;
// 단계가 겹치는 구간에서는 다음 모델이 다 나타난 뒤에 앞 모델이 사라진다
const LODF = `float lodFade(float d, float l){ return l < .5 ? 1.-smoothstep(${NEAR0.toFixed(1)}, ${(NEAR0 + L0).toFixed(1)}, d) : smoothstep(${(NEAR0 - L0).toFixed(1)}, ${NEAR0.toFixed(1)}, d)*(1.-smoothstep(${(NEAR - FADE / 2).toFixed(1)}, ${NEAR.toFixed(1)}, d)); }`;
/* 잎: 가까운 모델이 멀어지는 동안 표시 없는 카드는 0으로 줄고 남는 카드는 1.3배로 자란다. 바뀌는 순간 두 모델이 똑같아 점묘도 겹쳐 그리기도 필요 없다 */
const LEAFK = `float leafK(float d, float l, float kp){ if(l > .5) return step(${NEAR0.toFixed(1)}, d); if(d >= ${NEAR0.toFixed(1)}) return 0.; float m = smoothstep(${(NEAR0 * .4).toFixed(1)}, ${(NEAR0 - .3).toFixed(1)}, d); return kp > .5 ? 1. + .3*m : 1. - m; }
float leafFar(float d){ return 1.-smoothstep(${(NEAR - FADE / 2).toFixed(1)}, ${NEAR.toFixed(1)}, d); }`;
function leafMat(tex, needle) { // uKeep: 남길 잎의 비율, uTr: 잎을 뚫고 나오는 빛의 색
  const m = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: .32, alphaToCoverage: true });
  m.userData.u = { uKeep: { value: 1 }, uTr: { value: new THREE.Vector3(1.25, 1.3, .55) } };
  return hook(m, (sh) => {
    Object.assign(sh.uniforms, m.userData.u, { uSnow: U.uSnow });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uKeep; attribute vec2 aL; attribute vec4 aTint; varying vec2 vL; varying vec4 vTi; ${WIND_GLSL}${LEAFK}${CARD}`).replace('#include <beginnormal_vertex>', `${CARD_T} float kp = step(1.5, aL.x), dC = distance(instanceMatrix[3].xyz, cameraPosition), kC = leafK(dC, aTint.w, kp); cO *= kC; vec3 objectNormal = cardN(normal, cT, cO);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += cO; vL = vec2(aL.x - 2.*kp, aL.y); vec3 ip = instanceMatrix[3].xyz; vTi = vec4(aTint.rgb, leafFar(dC));
        { vec2 w = windAt(ip + position, uTime)*uWind; float hh = position.y*.012; transformed.xz += w*(hh + .035); transformed.xy += sin(uTime*vec2(3.1,4.2) + aL.y*40. + ip.x)*.030*uWind*(uv-.5); if(aL.y > uKeep || kC <= 0.) transformed = vec3(0.); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>', 'uniform float uSnow; uniform vec3 uTr; varying vec2 vL; varying vec4 vTi; float gLeafAO; #include <lights_lambert_pars_fragment>\n' + LEAF_RE.replace('vec3(1.25,1.3,.55)', 'uTr')).replace('float gLeafAO; #include', 'float gLeafAO;\n#include')
      .replace('#include <map_fragment>', `#include <map_fragment>\n { float lod = max(0., log2(length(fwidth(vMapUv))*512.)); diffuseColor.a *= 1. + lod*${needle ? '.10' : '.28'}; diffuseColor.rgb *= vTi.rgb*(.82+.36*vL.y); gLeafAO = vL.x; diffuseColor.a *= vTi.a; }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n if(uSnow > .01){ float up = (vec4(normalize(vNormal),0.)*viewMatrix).y; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76,.79,.84), uSnow*smoothstep(.35,.95,up + (vL.y-.5)*.5)*(uTr.x < .5 ? .10 : .62)*vL.x); }')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= .28 + .72*vL.x;');
  }, needle ? 'needle' : 'leaf');
}
function barkMat(sp) {
  const m = new THREE.MeshLambertMaterial({ map: T['bark_' + sp.bark], normalMap: T['bark_' + sp.bark + '_n'], color: new THREE.Color(...sp.barkTint) });
  return hook(m, (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aTint; varying float vFa, vHy; ${WIND_GLSL}${LODF}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vec3 ip = instanceMatrix[3].xyz; vHy = position.y; vFa = lodFade(distance(ip, cameraPosition), aTint.w); transformed.xz += windAt(ip+position, uTime)*uWind*max(position.y,0.)*.012;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFa, vHy;').replace('#include <map_fragment>', `#include <map_fragment>\n if(vFa < ditherT()) discard; ${sp.n === 'redpine' ? 'diffuseColor.rgb *= mix(vec3(.62,.72,.85), vec3(1.18,.98,.86), smoothstep(1.5,7.,vHy));' : ''} diffuseColor.rgb *= mix(.55,1.,smoothstep(-.2,1.2,vHy));`);
  }, 'bark' + (sp.n === 'redpine' ? 'p' : ''));
}

const VIEWS = 8, CELLPX = PHONE ? 192 : 256; // 8방향: 옆을 지날 때 그림이 바뀌는 폭을 줄인다
export class Forest {
  constructor(scene, renderer) {
    this.scene = scene; this.r = renderer; this.chunks = new Map(); this.CS = 64; this.features = new Map(); this.types = []; this.tmpV = new THREE.Vector3(); this.last = new THREE.Vector3(1e9, 0, 0); this.lastDir = new THREE.Vector3();
    this.season = 'autumn'; const leaf = {}; for (const sp of SP) leaf[sp.n] = leafMat(T['leaf_' + sp.leaf], sp.leaf === 'pine'); const depth = {}; for (const sp of SP) { const m = depth[sp.n] = new THREE.MeshDepthMaterial({ map: T['leaf_' + sp.leaf], alphaTest: .5, side: THREE.DoubleSide }); // 햇빛이 새어 들도록 그림자에서는 잎 일부를 비운다
      m.userData.u = { uKeep: { value: 1 } }; m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, m.userData.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uKeep; attribute vec2 aL; varying float vK; ' + CARD).replace('#include <begin_vertex>', '#include <begin_vertex>\n { ' + CARD_T + ' transformed += cO; } vK = aL.y > uKeep*.56 ? 1. : aL.y;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <map_fragment>', '#include <map_fragment>\n if(vK > .56) discard;'); }; m.customProgramCacheKey = () => 'leafdepth'; }
    SP.forEach((sp, i) => {
      const bm = barkMat(sp), lods = [0, 1].map((l) => { const g = generate(sp, 100 + i * 17, l), max = l ? 520 : 120; const mk = (geo, mat) => { const im = new THREE.InstancedMesh(geo, mat, max); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.renderOrder = -3; const t = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(l), 4); t.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aTint', t); scene.add(im); return im; };
        const lf = mk(g.leaf, leaf[sp.n]); const L = { bark: mk(g.bark, bm), leaf: lf, max, n: 0 };
        if (l) { const a = g.leaf.attributes.aL.array, ix = g.leaf.index.array, keep = []; for (let q = 0; q < ix.length; q += 6) if (a[ix[q] * 2 + 1] <= .56) keep.push(...ix.subarray(q, q + 6)); addIndex(g.leaf, keep); useLods(lf); } return L; });
      // 그림자는 거리와 상관없이 가벼운 모델 하나로 그린다. 가까운 모델로 바뀌는 순간에도 그림자 모양이 그대로고, 어차피 버려질 잎과 그림자맵 밖의 나무는 넣지 않는다
      const S = { n: 0, max: 400 }, sm = (geo, mat) => { const im = new THREE.InstancedMesh(geo, mat, S.max); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.castShadow = true; scene.add(im); return im; }; if (PHONE) addLevel(lods[1].bark.geometry, .09, false); S.bark = useLods(sm(lods[1].bark.geometry, bm), null, PHONE ? 1 : 0, () => S.n); S.leaf = useLods(sm(lods[1].leaf.geometry, leaf[sp.n]), null, 1, () => S.n); S.leaf.customDepthMaterial = depth[sp.n]; S.leaf.instanceMatrix = S.bark.instanceMatrix;
      const bb = new THREE.Box3().setFromBufferAttribute(lods[0].leaf.geometry.attributes.position); const pad = lods[0].leaf.geometry.userData.pad * .9, w = Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) + pad;
      this.types.push({ sp, leaf: leaf[sp.n], depth: depth[sp.n], lods, S, w, h: bb.max.y + pad });
    });
    this.bake(); this.makeImpostors();
  }
  bake() { // 종 x 방향 아틀라스: 알베도(sqrt) + 노멀
    const W = VIEWS * CELLPX, H = SP.length * CELLPX, rt = () => { const t = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 }); t.texture.anisotropy = 4; return t; };
    this.atA ||= rt(); this.atN ||= rt(); const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100);
    const mk = (map, tint, normal, isLeaf, keep = 2) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, tint: { value: new THREE.Vector3(...tint) } },
      vertexShader: `${isLeaf ? 'attribute vec2 aL; ' + CARD : 'const vec2 aL = vec2(.75,.5);'} varying vec2 vU, vL; varying vec3 vN; void main(){ vU = uv; vL = vec2(aL.x - 2.*step(1.5, aL.x), aL.y); vec3 p = position, n = normal; ${isLeaf ? 'vec3 T = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), o = cardOff(T); p += o; n = cardN(n, T, o);' : ''} vN = normalMatrix*n; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying vec2 vU, vL; varying vec3 vN; void main(){ vec4 c = texture2D(map,vU); ${isLeaf ? 'if(c.a<.3 || vL.y > ' + keep.toFixed(3) + ') discard;' : ''} ${normal ? `gl_FragColor = vec4(normalize(vN)*.5+.5, 1.);` : `gl_FragColor = vec4(sqrt(clamp(c.rgb*tint*${isLeaf ? '(.82+.36*vL.y)*(.3+.7*vL.x)' : '.6'},0.,1.)),1.);`} }` });
    const old = this.r.getRenderTarget(), oc = this.r.getClearColor(new THREE.Color()), oa = this.r.getClearAlpha(), ac = this.r.autoClear, sm = this.r.shadowMap.autoUpdate; this.r.setClearColor(0, 0); this.r.autoClear = false; this.r.shadowMap.autoUpdate = false;
    for (const [t, isN] of [[this.atA, false], [this.atN, true]]) {
      this.r.setRenderTarget(t); t.scissorTest = false; t.viewport.set(0, 0, W, H); this.r.clear();
      this.types.forEach((ty, i) => { const g = ty.lods[0]; s.clear(); s.add(new THREE.Mesh(g.bark.geometry, mk(T['bark_' + ty.sp.bark], ty.sp.barkTint, isN, false)), new THREE.Mesh(g.leaf.geometry, mk(ty.leaf.map, this.look(i)[0], isN, true, ty.leaf.userData.u.uKeep.value * 1.001)));
        cam.left = -ty.w; cam.right = ty.w; cam.top = ty.h; cam.bottom = 0; cam.updateProjectionMatrix();
        for (let v = 0; v < VIEWS; v++) { const a = v / VIEWS * Math.PI * 2; cam.position.set(Math.sin(a) * 40, 0, Math.cos(a) * 40); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); t.viewport.set(v * CELLPX, i * CELLPX, CELLPX, CELLPX); this.r.setRenderTarget(t); this.r.render(s, cam); } });
      t.viewport.set(0, 0, W, H);
    }
    this.r.setRenderTarget(old); this.r.setClearColor(oc, oa); this.r.autoClear = ac; this.r.shadowMap.autoUpdate = sm;
  }
  look(i) { const s = SP[i], e = SEASONS[this.season].trees[s.n]; return e ? [e[0], e[1], e[2]] : [s.tint, 1]; }
  /** 계절에 맞게 잎 그림·밀도·색을 바꾸고 먼 나무 그림을 다시 굽는다. 나무의 자리와 모양은 그대로다 */
  setSeason(key) {
    if (this.season === key) return; this.season = key; this.extra ||= makeSeasonLeaves();
    this.types.forEach((t, i) => { const [, keep, tex] = this.look(i), map = tex ? this.extra[tex] || T[tex] : T['leaf_' + t.sp.leaf]; t.leaf.map = t.depth.map = map; t.leaf.userData.u.uKeep.value = t.depth.userData.u.uKeep.value = tex === 'twig' ? keep * .36 : keep; t.leaf.userData.u.uTr.value.set(...(tex === 'blossom' ? [1.05, 1, 1] : tex === 'twig' ? [.35, .33, .3] : key === 'winter' ? [.95, .95, .75] : [1.25, 1.3, .55])); });
    this.bake(); for (const c of this.chunks.values()) this.paint(c); this.last.x = 1e9;
  }
  /* 겨울에는 소나무 절반 남짓을 잎 진 참나무로 바꿔 숲이 여름처럼 푸르지 않게 한다 */
  paint(c) { c.list.forEach((t, i) => { t.sp0 ??= t.sp; t.sp = this.season === 'winter' && t.sp0 === SPECIES.redpine && (t.k * 23.3) % 1 < .58 ? SPECIES.oak : t.sp0; const [r, g, b] = t.tint || treeTone(this.season, t.sp, t.k, t.au, t.kind), s = this.look(t.sp)[0]; t.t[0] = s[0] * r; t.t[1] = s[1] * g; t.t[2] = s[2] * b; c.b[i * 4] = t.sp + Math.min(2.4, b) / 2.5; c.b[i * 4 + 2] = r; c.b[i * 4 + 3] = g; }); }
  makeImpostors() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.max = 26000; this.ia = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.ib = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.ia.setUsage(THREE.DynamicDrawUsage); this.ib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.ia); g.setAttribute('iB', this.ib); g.instanceCount = 0;
    const u = { uSnow: U.uSnow, uCv: U.uCv, uDi: U.uDi, tA: { value: this.atA.texture }, tN: { value: this.atN.texture }, dim: { value: SP.map((_, i) => new THREE.Vector2(this.types[i].w, this.types[i].h)) }, uSunLight: U.uSunLight, uAmb: U.uAmb, gnd: { value: new THREE.Vector3(.5, .47, .35) } }; for (const k of ['uSunDir', 'uSunGlow', 'uHorizon', 'uZenith', 'uFog', 'uGlowAmt']) u[k] = U[k];
    const m = new THREE.ShaderMaterial({ uniforms: u, alphaToCoverage: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iA, iB; uniform vec2 dim[${SP.length}]; varying float iBx; varying vec2 vU, vU2; varying vec3 vRel, vX, vZ, vTi; varying float vF, vHh, vMx, vNr; void main(){
        vec3 c = iA.xyz; vec3 to = cameraPosition - c; float dist = length(to.xz); vec2 f = to.xz/max(dist,.01); int sp = int(iB.x); vec2 d = dim[sp]*iA.w; float fe = ${(FARD - 70).toFixed(1)} - 380.*fract(iB.y*7.31), sc = 1.-smoothstep(fe-60., fe, dist); /* 나무마다 다른 거리에서 제 키 그대로 옅어진다 */
        vX = vec3(f.y,0.,-f.x); vZ = vec3(f.x,0.,f.y); vec3 p = c + vX*position.x*d.x + vec3(0.,position.y*d.y,0.) + vZ*.4; 
        float a = atan(f.x,f.y) - iB.y; float av = mod(a/6.2831853*${VIEWS}., ${VIEWS}.), v = floor(av); float ty = (float(sp)+.004+position.y*.992)/${SP.length}.; vU = vec2((v + position.x*.496+.5)/${VIEWS}., ty); vU2 = vec2((mod(v+1.,${VIEWS}.) + position.x*.496+.5)/${VIEWS}., ty); vMx = smoothstep(.32,.68,av-v);
        vRel = p - cameraPosition; vNr = 1.-smoothstep(${(NEAR + 10).toFixed(1)}, ${(NEAR + 150).toFixed(1)}, dist); vF = smoothstep(${(NEAR - FADE).toFixed(1)}, ${(NEAR - FADE / 2).toFixed(1)}, distance(c, cameraPosition))*sc; vHh = position.y; vTi = vec3(iB.z, iB.w, fract(iB.x)*2.5); iBx = iB.x; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); if(vF <= 0.) gl_Position = vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying float iBx; varying vec2 vU, vU2; varying vec3 vRel, vX, vZ, vTi; varying float vF, vHh, vMx, vNr; uniform sampler2D tA, tN; uniform vec3 uSunLight, uAmb, gnd; uniform float uSnow, uCv, uDi; ${SKY_GLSL}
        void main(){ vec4 a = mix(texture2D(tA, vU), texture2D(tA, vU2), vMx); float lod = max(0., log2(length(fwidth(vU)*vec2(${VIEWS * CELLPX}., ${SP.length * CELLPX}.)))); float al = a.a*(1.+lod*.22)*vF; al = smoothstep(.3,.3+max(fwidth(al),.05),al); if(al < (uCv > .5 ? .04 + .92*fract(52.9829189*fract(dot(gl_FragCoord.xy + uDi*5.588238, vec2(.06711056,.00583715)))) : .02)) discard; /* 다중 샘플이 없으면 점묘로 흩어 시간축 필터에 맡긴다 */
          vec3 alb = a.rgb/max(a.a,.05); alb *= alb*vTi*mix(.86, 1., vNr); /* vNr: 실제 모델과 이어지는 거리에서는 모델의 색과 음영을 그대로 따르고, 멀어지며 숲 덩어리의 어둠으로 바뀐다 */ alb = mix(alb, vec3(dot(alb,vec3(.3,.6,.1))), .10*(1.-vNr)); vec3 tr = mix(vec3(1.2,1.2,.6), vec3(1.05), smoothstep(.5,.8,min(alb.r,min(alb.g,alb.b))/max(max(alb.r,alb.g),.01))); vec4 nt = mix(texture2D(tN,vU), texture2D(tN,vU2), vMx); vec3 n = nt.rgb/max(nt.a,.05)*2.-1.; vec3 N = normalize(vX*n.x + vec3(0.,1.,0.)*n.y + vZ*n.z); alb = mix(alb, vec3(.70,.73,.78), uSnow*smoothstep(.3,.95,N.y)*(iBx < 1. ? .42 : .06));
          float nl = dot(N,uSunDir), wrap = clamp(nl*.72+.28,0.,1.); vec3 V = normalize(-vRel); float back = pow(max(dot(-V,uSunDir),0.),3.);
          float self = mix(mix(.42, 1., smoothstep(.12,.75,vHh)), mix(.80, .97, smoothstep(.2,.7,vHh)), vNr); // 이웃 나무에 가려지는 아랫부분
          vec3 c = alb*uSunLight*.3183*self*(wrap*.88 + tr*(clamp(-nl*.6+.35,0.,1.)*mix(.34,.55,vNr) + back*.8)*mix(.8,1.,vNr));
          c += alb*mix(vec3(1.), vec3(.97,1.,.80), vNr)*mix(uAmb*gnd, uAmb, N.y*.5+.5)*1.9*.3183*mix(.5,1.,self); gl_FragColor = vec4(applyFog(c, cameraPosition, vRel), al); }` });
    this.imp = new THREE.Mesh(g, m); this.imp.frustumCulled = false; this.scene.add(this.imp);
  }
  /* 타일 방식 GPU(폰)는 구멍 뚫린 잎을 불투명한 것보다 나중에 그려야 가려진 픽셀을 건너뛴다 */
  leavesLast() { for (const t of this.types) for (const l of t.lods) l.leaf.renderOrder = 3.5; this.imp.renderOrder = 3.4; }
  addFeature(x, z, sp, scale, rot, tint, kind) { const k = Math.floor(x / this.CS) + ',' + Math.floor(z / this.CS); (this.features.get(k) || this.features.set(k, []).get(k)).push([x, ground(x, z), z, sp, scale, rot, tint, kind]); }
  /* 도로 옆 나무: 숲 터널, 마을 단풍/은행나무 */
  plantRoadside(clear) {
    const r = rng(77), w = [0, 0, 0, 0], S = SPECIES; this.clear = clear; this.avenues(clear); this.hedge(clear); this.sidePaths(clear);
    for (const side of [-1, 1]) for (let s = 0; s < LENGTH; s += 1.9) {
      sectionWeights(s, w); if (onBridge(s, 10)) { r(); continue; } const u = r();
      if (w[0] > .45) { if (u > .74) continue; const lat = side * (6.5 + r() * 4.6), p = point(s + r(), lat); if (clear(p.x, p.z, 2.2)) continue; const pick = r(); // 터널: 도로 위로 수관이 겹친다
        const mapley = snoise(s * .006, 5) > .35; const sp = Math.abs(lat) < 8.2 ? (pick < .42 ? S.oak : pick < .72 ? S.zelkova : pick < .8 && mapley ? S.maple : S.redpine) : pick < .3 ? S.sapling : pick < .62 ? S.redpine : pick < .72 && mapley ? S.maple : S.oak; if (Math.abs(lat) < 8.2 && r() < .55) continue;
        this.addFeature(p.x, p.z, sp, Math.abs(lat) < 8.2 ? .98 + r() * .32 : .78 + r() * .42, r() * 6.28); }
      else if (w[3] > .5) { if (u > .115) continue; const lat = side * (7.4 + r() * 1.2), p = point(s, lat); if (clear(p.x, p.z, 3.2)) continue; const blk = Math.floor(s / 220) % 3; this.addFeature(p.x, p.z, blk === 0 ? S.ginkgo : blk === 1 ? S.maple : r() < .5 ? S.maple : S.zelkova, .72 + r() * .34, r() * 6.28); }
      else if (w[2] > .5) { if (u > (side < 0 ? .3 : .05)) continue; const lat = side * (side < 0 ? 8 + r() * 5 : 8.2 + r() * 2), p = point(s, lat); if (clear(p.x, p.z, 2)) continue; const v = nearRiver(p.x, p.z, {}); if (v && Math.abs(v.d) < 14) continue; this.addFeature(p.x, p.z, side > 0 ? (r() < .6 ? S.sapling : S.maple) : [S.oak, S.redpine, S.sapling, S.zelkova, S.maple][(r() * 5) | 0], .7 + r() * .45, r() * 6.28); }
      else { if (u > .018) continue; const p = point(s, side * (7.8 + r() * 3)); if (clear(p.x, p.z, 3)) continue; this.addFeature(p.x, p.z, [S.zelkova, S.redpine, S.sapling, S.ginkgo][(r() * 4) | 0], .8 + r() * .35, r() * 6.28); }
    }
  }
  /* 샛길: 고개는 산벚과 단풍이 섞인 숲, 가로수길은 메타세쿼이아가 양쪽에 고르게 선다 */
  sidePaths(clear) {
    const r = rng(503), S = SPECIES, w = [0, 0, 0, 0], o = {}, put = (s, lat, R, sp, sc, tint, kind) => { const p = point(s, lat), m = nearMain(p.x, p.z, o); if ((m && Math.abs(m.lat) < 6.4) || clear.foot(p.x, p.z, R)) return; this.addFeature(p.x, p.z, sp, sc, r() * 6.28, tint, kind); };
    for (const b of branches) for (const side of [-1, 1]) {
      if (b === branches[1]) { for (let s = b.base + 95; s < b.end - 95; s += 8.5) put(s + r() * .5, side * (6.9 + r() * .3), .8, S.larch, 1.02 + r() * .16, null, 3); continue; }
      for (let s = b.base + 40; s < b.end - 60; s += 2.4) { sectionWeights(s, w); const u = r(), v = r(), lat = side * (6.8 + r() * 4), k = r(); if (w[0] > .4) { if (u > .62) continue; const inn = Math.abs(lat) < 8.4; if (inn && k < .5) continue; put(s, lat, 1.6, v < .24 ? S.maple : v < .5 ? S.oak : v < .7 ? S.zelkova : v < .86 ? S.redpine : S.sapling, .76 + k * .42); } else if (u < .1) { const v2 = nearRiver(point(s, side * 6).x, point(s, side * 6).z, {}); if (halfAt(s) < 3.5 && side < 0 && v2 && u > .03) continue; put(s, side * (7.6 + k - (3.6 - halfAt(s))), 2.4, v < .4 ? S.maple : v < .7 ? S.sapling : S.zelkova, .74 + k * .3); } }
    }
  }
  /* 길가 떨기나무 줄: 봄에는 개나리, 다른 계절에는 푸른 덤불 */
  avenues(clear) { const r = rng(415); for (const [a, b, lat, sp, gap, k] of AVENUES) for (let s = a; s < b; s += gap * (.85 + r() * .3)) { const p = point(s, lat + (r() - .5) * .5), q = r(), t = r(); if (q > .93 || onBridge(s, 8) || clear(p.x, p.z, .6)) continue; this.addFeature(p.x, p.z, SPECIES[sp], k * (.86 + q * .3), t * 6.28); } }
  hedge(clear) { const r = rng(911), w = [0, 0, 0, 0]; for (const side of [-1, 1]) for (let s = 0; s < LENGTH; s += 1.25) { sectionWeights(s, w); const q = snoise(s * .011 + side * 40, 8), k = r(), jl = r(), sz = r(), rot = r() * 6.28; if (q < .28 || w[0] > .5 || (w[1] > .6 && q < .5) || k > .8 || onBridge(s, 12)) continue; const p = point(s, side * (7.6 + jl * 1.3)); if (clear(p.x, p.z, 1.3)) continue; const v = nearRiver(p.x, p.z, {}); if (v && Math.abs(v.d) < 15) continue; this.addFeature(p.x, p.z, SPECIES.shrub, .62 + sz * .32, rot, null, 2); } }
  chunk(cx, cz) {
    const key = cx + ',' + cz; let c = this.chunks.get(key); if (c) return c;
    const CS = this.CS, G = 6.1, n = Math.ceil(CS / G), a = [], b = [], list = [], S = SPECIES; let y0 = 1e9, y1 = -1e9;
    const add = (x, y, z, sp, sc, rot, tint, kind) => { a.push(x, y - .15, z, sc); const k = hash2(Math.round(x * 7), Math.round(z * 7)); const au = sp !== S.redpine && sp !== S.larch && sp < 4 ? snoise(x * .008 + 40, z * .008) * .5 + ((k * 13.7) % 1) - .72 : 0; b.push(sp, rot, 1, 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - .15, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(sc, sc, sc)); list.push({ x, y, z, sp, m, k, au, kind: kind ?? (sp === S.shrub && (k * 31.7) % 1 < .42 ? 1 : 0), tint, t: [1, 1, 1] }); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const ix = cx * 64 + i, iz = cz * 64 + j, h1 = hash2(ix, iz), h2 = hash2(ix + 991, iz - 577), h3 = hash2(ix - 313, iz + 811), x = cx * CS + (i + .1 + .8 * h1) * G, z = cz * CS + (j + .1 + .8 * h2) * G; if (x >= (cx + 1) * CS || z >= (cz + 1) * CS) continue;
      const y = height(x, z), fo = mask.forest; if (mask.road < 11.5 || mask.gravel > .2) continue; const w = mask.w; if (fo < .4) { if (h3 > .985 && mask.paddy < .1 && mask.road > 13 && !(this.clear && this.clear(x, z, 4))) add(x, y, z, h1 < .5 ? S.zelkova : S.sapling, .7 + .4 * h2, h1 * 6.28); continue; }
      if (h3 > .93 || (this.clear && this.clear(x, z, 4))) continue; const zone = snoise(x * .0045, z * .0045) * .5 + .5 + (h2 - .5) * .35, h4 = (h3 * 57.3) % 1; let sp;
      if (zone > .62) sp = h4 < .82 ? S.redpine : S.oak; else if (zone < .24) sp = h4 < .75 ? S.larch : S.oak; else sp = h4 < .44 ? S.oak : h4 < .68 ? S.zelkova : h4 < .86 ? S.redpine : h4 < .93 ? S.maple : S.ginkgo;
      if (sp === S.ginkgo && h1 < .7) sp = S.oak; if (h4 > .4 && fo < .8) sp = S.sapling; add(x, y, z, sp, .72 + .5 * h2, h1 * 6.28);
      if (mask.road < 45 && h2 > .35) { const x2 = x + 3 * (h2 - .5) + 1.5, z2 = z + 2.6; if (!(this.clear && this.clear(x2, z2, 2))) { const y2 = height(x2, z2); if (Math.abs(y2 - y) < 2.2 && mask.road > 7.5 && mask.gravel < .1 && mask.paddy < .1) /* 가파른 비탈에서는 떨기나무가 떠 보인다 */ add(x2, y2 + .1, z2, S.shrub, .7 + h3 * .8, h2 * 9); } }
    }
    for (const [x, y, z, sp, sc, rot, tint, kind] of this.features.get(key) || []) add(x, y, z, sp, sc, rot, tint, kind);
    c = { a: new Float32Array(a), b: new Float32Array(b), n: a.length / 4, list, top: y1 + 24, sphere: new THREE.Sphere(new THREE.Vector3((cx + .5) * CS, (y0 + y1) / 2 + 7, (cz + .5) * CS), CS * .78 + (y1 - y0) / 2 + 9), cx: (cx + .5) * CS, cz: (cz + .5) * CS }; this.paint(c); this.chunks.set(key, c); return c;
  }
  prewarm(x, z, budgetMs = 1e9) { // 카메라 주변 청크를 가까운 순서로 생성
    const CS = this.CS, R = Math.ceil(FARD / CS), cx = Math.floor(x / CS), cz = Math.floor(z / CS); if (!this.order) { this.order = []; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j) * CS; if (d < FARD + CS * .5) this.order.push([i, j, d]); } this.order.sort((p, q) => p[2] - q[2]); }
    const at = cx * 65536 + cz; if (this.warm === at) return true;
    const t0 = performance.now(); for (const [i, j] of this.order) { if (this.chunks.has((cx + i) + ',' + (cz + j))) continue; this.chunk(cx + i, cz + j); if (performance.now() - t0 > budgetMs) return false; } this.warm = at; if (WORLD > 8000) for (const [k, c] of this.chunks) if (Math.hypot(c.cx - x, c.cz - z) > FARD + 320) this.chunks.delete(k); /* 넓은 코스에서는 지나간 숲을 버린다. 같은 씨앗으로 다시 만들어진다 */ return true;
  }
  update(cam, frustum, sun) {
    const p = cam.position, d = cam.getWorldDirection(this.tmpV); if (!this.prewarm(p.x, p.z, 1.6)) this.last.x = 1e9; if (this.last.distanceToSquared(p) < 1.4 && this.lastDir.dot(d) > .9994) return; this.last.copy(p); this.lastDir.copy(d);
    const CS = this.CS, cx = Math.floor(p.x / CS), cz = Math.floor(p.z / CS); let n = 0; for (const t of this.types) { t.S.n = 0; for (const L of t.lods) L.n = 0; } const E = U.basis.elements, S0 = U.uFS0.value, sp = this.sp ||= new THREE.Sphere(new THREE.Vector3(), 11);
    for (const [i, j, dist] of this.order) {
      const c = this.chunks.get((cx + i) + ',' + (cz + j)); if (!c || !c.n) continue; const dd = Math.hypot(c.cx - p.x, c.cz - p.z);
      if (dd - CS * .72 < NEARS) for (const t of c.list) { const dx = t.x - p.x, dz = t.z - p.z, q = dx * dx + dz * dz + (t.y - p.y) ** 2; if (q > NEARS * NEARS) continue; const fwd = dx * d.x + dz * d.z; if (fwd < -26 || (fwd < -9 && dx * sun.x + dz * sun.z < 0)) continue; const cy = t.y + 6, inS = Math.abs(E[0] * t.x + E[1] * cy + E[2] * t.z - S0.y) < S0.x + 11 && Math.abs(E[4] * t.x + E[5] * cy + E[6] * t.z - S0.z) < S0.x + 11; sp.center.set(t.x, cy, t.z); if (inS) { const S = this.types[t.sp].S; if (S.n < S.max) t.m.toArray(S.bark.instanceMatrix.array, S.n++ * 16); } if (q > NEAR * NEAR || !frustum.intersectsSphere(sp)) continue; for (let l = 0; l < 2; l++) { if (l ? q < (NEAR0 - L0) ** 2 : q > (NEAR0 + L0) ** 2) continue; const L = this.types[t.sp].lods[l]; if (L.n >= L.max) continue; const M = L.bark.instanceMatrix.array, ta = L.leaf.geometry.attributes.aTint.array; t.m.toArray(M, L.n * 16); const k = L.n * 4; ta[k] = t.t[0]; ta[k + 1] = t.t[1]; ta[k + 2] = t.t[2]; L.n++; } }
      if (dd + CS * .72 < NEAR - FADE || !frustum.intersectsSphere(c.sphere) || n + c.n > this.max || fogged(p.y, c.top, dd - CS * .72) || this.hz?.hides(c.cx, c.cz, CS * .72 + 4, c.top)) continue; this.ia.array.set(c.a, n * 4); this.ib.array.set(c.b, n * 4); n += c.n;
    }
    this.imp.geometry.instanceCount = n; for (const at of [this.ia, this.ib]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; }
    for (const { S } of this.types) { const a = S.bark.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, S.n * 16); a.needsUpdate = true; S.bark.visible = S.leaf.visible = S.n > 0; }
    for (const t of this.types) for (const L of t.lods) { L.leaf.instanceMatrix.array.set(L.bark.instanceMatrix.array.subarray(0, L.n * 16)); for (const m of [L.bark, L.leaf]) { m.count = L.n; m.visible = L.n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, L.n * 16); m.instanceMatrix.needsUpdate = true; } const at = L.leaf.geometry.attributes.aTint; at.clearUpdateRanges(); at.addUpdateRange(0, L.n * 4); at.needsUpdate = true; }
  }
}
