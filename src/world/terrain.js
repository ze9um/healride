// 지형 타일: 도로 근처 2 m, 중간 4 m, 원경 8 m, 외곽 산맥 링
import * as THREE from 'three';
import { PHONE } from '../core/phone.js';
import { addIndex, useLods } from '../render/lod.js';
import { height, mask, field, WORLD, PAD, RING } from './route.js';
import { hook, U } from '../render/atmosphere.js';
import { T } from '../core/assets.js';
import { S } from './season.js';
import { Horizon } from '../render/horizon.js';

export const CROP_GLSL = /* glsl */`
vec3 cropColor(float r){ // 벼 익은 정도와 밭 종류
  vec3 gold = mix(vec3(.40,.36,.085), vec3(.62,.42,.10), smoothstep(.0,.45,r)); 
  if(uSea.y > .5) return r > .74 ? (r > .87 ? vec3(.10,.22,.045) : vec3(.15,.27,.06)) : mix(vec3(.115,.26,.045), vec3(.15,.30,.055), smoothstep(.0,.6,r)); // 여름: 푸른 벼와 콩밭
  if(uSea.x > .5) return r < .35 ? vec3(.15,.31,.055) : r > .87 ? vec3(.52,.42,.045) : vec3(.20,.145,.085); // 봄: 청보리, 유채, 갈아 둔 논
  if(uSea.w > .5) return r > .74 ? (r > .87 ? vec3(.16,.21,.09) : vec3(.24,.175,.11)) : vec3(.36,.285,.165); // 겨울: 벼 그루터기, 월동 채소
  if(r > .74) return r > .87 ? vec3(.17,.27,.07) : vec3(.30,.215,.12);
  return gold; }`;
const B0 = PHONE ? 120 : 250, B1 = PHONE ? 150 : 292; // 성긴 타일과 촘촘한 타일이 점묘로 섞이는 거리
export const CAN = { value: new THREE.Vector3(1, 1, 1) }; // 먼 숲 지형 색을 나무 판 색에 맞추는 배율
export function terrainMaterial(k = 0) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  return hook(m, (sh) => {
    Object.assign(sh.uniforms, { uSea: S.uSea, uTg: S.uTg, uSnow: U.uSnow, uCan: CAN, tG: { value: T.grass }, tD: { value: T.grass_dry }, tS: { value: T.dirt }, tR: { value: T.rock }, tV: { value: T.gravel }, tC: { value: T.canopy }, tCn: { value: T.canopy_n }, tN: { value: T.noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying vec4 vM; varying vec3 vW; varying vec3 vNw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vM = aM; vW = position; vNw = normal; { float d = distance(position, cameraPosition); transformed.y += 8.*smoothstep(.55,.95,aM.x)*smoothstep(380.,800.,d); } // 먼 숲은 지형 자체를 수관 높이로 올려, 나무가 사라져도 능선이 그대로다');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vM; varying vec3 vW; varying vec3 vNw; uniform float uWet; uniform vec3 uCan; uniform sampler2D tG,tD,tS,tR,tV,tC,tCn,tN; vec3 gNp; float gAO, gFl; uniform vec4 uSea, uTg; uniform float uSnow; ${CROP_GLSL}
      #define TX(t, k) texture2D(t, p*k)
      vec3 triRock(vec3 p, vec3 n){ vec3 w = abs(n); w /= w.x+w.y+w.z; return texture2D(tR,p.zy*.16).rgb*w.x + texture2D(tR,p.xz*.16).rgb*w.y + texture2D(tR,p.xy*.16).rgb*w.z; }`)
      .replace('#include <map_fragment>', `
      { float dist = length(vAtm); ${k ? `float bt = smoothstep(${B0}., ${B1}., dist); if(${k === 1 ? 'bt > ditherT()' : 'bt <= ditherT()'}) discard;` : ''} vec2 p = vW.xz; vec3 nz = texture2D(tN, p*.0031).rgb, nz2 = texture2D(tN, p*.021).rgb; gNp = vec3(0.); gAO = 1.; gFl = 0.;
        float near = 1. - smoothstep(25., 140., dist);
        float fo = vM.x, far = smoothstep(60.,240.,dist)*smoothstep(.35,.7,fo), bund = 1., bE = 9., pad = smoothstep(.35,.65,vM.y); vec2 q = vec2(0.);
        if(vM.y > .02){ q = vec2(p.x*${PAD.c.toFixed(6)}+p.y*${PAD.s.toFixed(6)}, -p.x*${PAD.s.toFixed(6)}+p.y*${PAD.c.toFixed(6)}); vec2 cs = vec2(${PAD.w}., ${PAD.h}.), u = fract(q/cs)*cs; vec2 e2 = min(u, cs-u); bE = min(e2.x,e2.y); bund = 1.-smoothstep(.75+.35*nz2.g, 1.15+.35*nz2.g, bE); }
        // 아래 재질은 보이는 곳에서만 읽는다: 먼 숲은 수관이, 논 안쪽은 벼가 땅을 모두 덮는다
        vec3 grass = vec3(.1), soil = vec3(.1), col = vec3(0.); bool gnd = far < .995 && (pad < .995 || bund > .004);
        if(far < .995 && (fo > .25 || vM.y > .35)) soil = TX(tS, .33).rgb*vec3(1.25,1.12,.95);
        if(gnd){
        vec3 g1 = TX(tG, .37).rgb, g2 = texture2D(tD, p*.29 + .3).rgb, g3 = TX(tG, .043).rgb;
        grass = mix(g1*vec3(1.35,1.12,.9), g2*vec3(1.75,1.55,1.05), smoothstep(.36,.62, nz2.r*.6+nz.g*.4)); grass = mix(grass, grass*(.55+g3*2.4), .45); grass *= .78+.5*nz.r; { float far1 = smoothstep(35.,110.,dist); float tuft2 = TX(tN, .11).g, tuft3 = texture2D(tN, p*.043+.5).r; vec3 dryc = vec3(dot(grass,vec3(.5)))*vec3(1.75,1.38,.62); grass = mix(grass, dryc, smoothstep(.42,.62,tuft3*.6+tuft2*.4)*.62*(.35+.65*far1)); grass *= mix(1., .55+.9*tuft2, far1); }
        grass = mix(grass, dot(grass, vec3(.42))*uTg.rgb, uTg.w);
        // 숲 바닥: 낙엽과 흙
        if(fo > .25){ vec3 litter = soil*mix(vec3(.72,.62,.46), vec3(1.25,.85,.45), smoothstep(.45,.7,nz2.g)); litter = mix(litter, grass*.7, smoothstep(.52,.68,nz2.b)*.7); if(uSea.x + uSea.y > .5) litter = mix(litter, grass*.62, uSea.y*.62 + uSea.x*.30);
        col = mix(grass, litter, smoothstep(.25,.75,fo)); } else col = grass; }
        // 논밭
        if(pad > 0. && far < .995){
          float row = sin(q.y*20.94)*.5+.5; float rowA = 1.-smoothstep(12.,60.,dist); vec3 crop = cropColor(vM.w); float tuft = texture2D(tN, q*.35).g;
          crop *= .72 + .5*tuft; crop *= mix(1., .55+.6*row, rowA*.8); crop *= .86+.3*nz2.r; 
          if(vM.w > .74 && vM.w < .87) crop = mix(crop, soil*1.2, .5*(1.-row));
          vec3 pc = mix(crop, grass*.95, bund); pc *= 1. - .45*(smoothstep(1.,1.3,bE)-smoothstep(1.3,2.2,bE))*near;
          if(uSea.x > .5 && vM.w > .35 && vM.w < .74){ gFl = (1.-bund)*smoothstep(.35,.65,vM.y)*smoothstep(.40,.47, vM.w*.75 + nz2.g*.35); pc = mix(pc, soil*vec3(.42,.40,.36), gFl); } // 물 댄 논
          col = mix(col, pc, pad); }
        // 강자갈과 젖은 가장자리
        if(vM.z > .1){ vec3 gv = mix(TX(tV, .42).rgb, TX(tV, .13).rgb, .4)*1.05; col = mix(col, gv, smoothstep(.35,.7, vM.z + (nz2.r-.5)*.5)); }
        float steep = 1.-vNw.y; float rk = smoothstep(.3,.42, steep + (nz2.g-.5)*.16)*(1.-smoothstep(150.,500.,dist)*fo); if(rk>.01) col = mix(col, triRock(vW, vNw)*vec3(1.5,1.38,1.2), rk);
        // 원경 숲: 수관 텍스처로 전환
        if(far > .01){ vec2 cp = p/72.; vec3 c0 = TX(tC, (1./72.)).rgb; c0 *= c0; vec3 c1 = texture2D(tC, cp*.37+.2).rgb; c1 *= c1; vec3 cc = mix(c0, c1, .25); 
          float pine = smoothstep(.45,.62, nz.b); cc = mix(cc*vec3(1.02,1.04,.95), vec3(.075,.115,.055)*(cc.g*7.), pine*.62); cc *= .8+.45*nz.r; if(uSea.z > .5) cc = mix(cc, vec3(cc.g*1.35,cc.g*.98,cc.g*.38), smoothstep(.56,.72,nz.g)*.4);
          else { float broad = 1.-pine, sp = TX(tN, .047).b; if(uSea.x > .5){ cc = mix(cc, cc.g*vec3(1.45,1.62,.50), broad*.85); cc = mix(cc, (cc.g*2.2 + .16)*vec3(1.,.86,.88), broad*smoothstep(.60,.70, sp*.7 + nz2.r*.3)*.85); } // 신록 사이 산벚
            else if(uSea.y > .5) cc = mix(cc, cc.g*vec3(.70,1.08,.42), .85*broad + .2);
            else cc = mix(cc*.92, (cc.g*.9 + .035)*vec3(1.20,1.0,.86), broad); } cc *= uCan;
          vec3 cn = TX(tCn, (1./72.)).rgb*2.-1.; float nf = 1.-smoothstep(900.,3200.,dist); gNp = vec3(cn.x, 0., -cn.y)*far*(.35+.65*nf)*1.1; col = mix(col, cc, far); }
        gAO = mix(1., .52, smoothstep(.4,.9,fo)*(1.-far)*smoothstep(150.,230.,dist)); // 그림자맵 밖 숲 그늘
        if(uSnow > .01){ float sn = smoothstep(.62 - uSnow*.62, .86 - uSnow*.50, nz2.r*.5 + TX(tN, .11).g*.3 + nz.g*.2 + .18); sn *= smoothstep(.45,.22,steep)*(1.-.45*fo*(1.-far*.4))*(1.-smoothstep(.35,.7,vM.z)*.4); if(vM.y > .5) sn = max(sn*.92, uSnow*.45); sn *= 1. - .30*far*smoothstep(.45,.62, nz.b); col = mix(col, vec3(.74,.78,.84), sn); }
        diffuseColor.rgb = col*mix(1.,.74,uWet); }`)
      .replace('#include <opaque_fragment>', `if(gFl > .01){ vec3 Vw = normalize(vAtm*mat3(viewMatrix)); vec2 rp = texture2D(tN, vW.xz*.35 + uTime*.012).rg - texture2D(tN, vW.zx*.31 - uTime*.010).gr; vec3 Nw = normalize(vec3(rp.x*.05, 1., rp.y*.05)); float cv = max(dot(-Vw,Nw),0.); vec3 Rw = reflect(Vw,Nw); Rw.y = abs(Rw.y)+.02; vec3 sk = skyBase(normalize(Rw)); sk = mix(sk*.34, sk, smoothstep(.05,.24,Rw.y)); outgoingLight = mix(outgoingLight, sk, gFl*(.05+.80*pow(1.-cv,2.6))); }
      #include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + mat3(viewMatrix)*gNp);')
      .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= gAO; reflectedLight.indirectDiffuse *= mix(1., gAO, .5) * mix(1., .72, smoothstep(.4,.9,vM.x));');
  }, 'terrain' + k);
}
const tile = (...a) => { const g = tiles(...a); let r; do r = g.next(); while (!r.done); return r.value; };
/** 한 줄 만들 때마다 쉬어, 달리는 중에는 여러 프레임에 나눠 만든다 */
function* tiles(x0, z0, size, cell, sink = 0) {
  const n = Math.round(size / cell), w = n + 3, H = new Float32Array(w * w), Mk = new Float32Array(w * w * 4);
  for (let j = 0; j < w; j++, yield) for (let i = 0; i < w; i++) {
    const x = x0 + (i - 1) * cell, z = z0 + (j - 1) * cell, k = j * w + i; H[k] = height(x, z);
    if (sink && mask.road < cell * 1.6) H[k] -= sink; Mk[k * 4] = mask.forest; Mk[k * 4 + 1] = mask.paddy; Mk[k * 4 + 2] = mask.gravel; Mk[k * 4 + 3] = 0;
  }
  // 스커트 한 줄 포함 (LOD 틈 방지)
  const m = n + 3, pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3), am = new Uint8Array(m * m * 4), idx = m * m > 65535 ? new Uint32Array((m - 1) ** 2 * 6) : new Uint16Array((m - 1) ** 2 * 6);
  let q = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const ci = Math.min(n, Math.max(0, i - 1)), cj = Math.min(n, Math.max(0, j - 1)), sk = ci !== i - 1 || cj !== j - 1, k = (cj + 1) * w + ci + 1, a = (j * m + i);
    pos[a * 3] = x0 + ci * cell; pos[a * 3 + 1] = H[k] - (sk ? cell * .9 + .5 : 0); pos[a * 3 + 2] = z0 + cj * cell;
    const nx = H[k - 1] - H[k + 1], nz = H[k - w] - H[k + w], ny = 2 * cell, l = Math.hypot(nx, ny, nz); nor[a * 3] = nx / l; nor[a * 3 + 1] = ny / l; nor[a * 3 + 2] = nz / l;
    for (let c = 0; c < 3; c++) am[a * 4 + c] = Math.round(Mk[k * 4 + c] * 255); am[a * 4 + 3] = Math.round(padR(pos[a * 3], pos[a * 3 + 2]) * 255);
    if (i < m - 1 && j < m - 1) { idx[q++] = a; idx[q++] = a + m; idx[q++] = a + 1; idx[q++] = a + 1; idx[q++] = a + m; idx[q++] = a + m + 1; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aM', new THREE.BufferAttribute(am, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
import { paddyAt } from './route.js';
const _pd = {}; const padR = (x, z) => { const p = paddyAt(x, z, _pd); return p ? p.r : 0; };

// 먼 타일은 같은 격자에서 정점을 건너뛴 색인으로 그린다. 모서리와 스커트는 남겨 이음매가 벌어지지 않는다
function coarse(g, n, steps) {
  const m = n + 3, src = g.index.array, a0 = src[0], b0 = src[1], c0 = src[2], a1 = src[3], b1 = src[4], c1 = src[5], ij = (k) => [k % m, Math.floor(k / m)];
  for (const s of steps) { const L = [0, 1]; for (let i = 1 + s; i <= n + 1; i += s) L.push(i); L.push(n + 2); const out = []; for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < L.length - 1; i++) for (const k of [a0, b0, c0, a1, b1, c1]) { const [x, y] = ij(k); out.push(L[j + y] * m + L[i + x]); } addIndex(g, out); }
}
export class Terrain {
  constructor() { this.group = new THREE.Group(); this.can = CAN; this.mat = terrainMaterial(); this.matN = terrainMaterial(1); this.matF = terrainMaterial(2); this.nodes = []; }
  async build(yieldFn) {
    const S = 256, f = {}, n = WORLD / S; let done = 0; this.mk = null; this.stream = WORLD > 8000; /* 넓은 코스: 길에서 먼 땅은 16 m로 성기게, 길가의 촘촘한 땅은 다가갈 때 만든다 */
    const mk = (g, p) => { const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -1; p.add(m); return m; }; this.mk = mk;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * S - WORLD / 2, z = j * S - WORLD / 2, sp = this.stream && Math.abs(field(x + S / 2, z + S / 2, f).d) > (PHONE ? 520 : 820), c8 = sp ? 16 : 8, node = { cx: x + S / 2, cz: z + S / 2, sp, lo: mk(tile(x, z, S, c8, sp ? 3 : 1.6), this.group), hi: null };
      let close = false; if (!sp) for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) close ||= Math.abs(field(x + a * 64, z + b * 64, f).d) < 150;
      node.close = close; if (close && !this.stream) { node.hi = new THREE.Group(); this.group.add(node.hi);
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { let near = false; const X = x + a * 128, Z = z + b * 128; for (let c = 0; c <= 4; c++) for (let d = 0; d <= 4; d++) near ||= Math.abs(field(X + c * 32, Z + d * 32, f).d) < 52; mk(tile(X, Z, 128, near ? 2 : 4, near ? 0 : .6), node.hi); } }
      { const g = node.lo.geometry, k = this.ixs ||= {}; /* 같은 간격의 타일은 색인이 같으므로 하나를 함께 쓴다 */ if (k[c8]) { g.setIndex(k[c8].index); g.userData.lv = k[c8].lv; g.setDrawRange(...k[c8].lv[0]); } else { coarse(g, S / c8, sp ? [2] : [2, 4]); k[c8] = { index: g.index, lv: g.userData.lv }; } g.computeBoundingBox(); useLods(node.lo, (c) => { const d = Math.hypot(Math.max(0, Math.abs(node.cx - c.position.x) - 128), Math.max(0, Math.abs(node.cz - c.position.z) - 128)); return sp ? (d > 1700 ? 1 : 0) : d > 1700 ? 2 : d > 960 ? 1 : 0; }); }
      node.i = i >> 2; node.j = j >> 2; this.nodes.push(node); if (++done % 6 === 0) await yieldFn(done / (n * n));
    }
    this.join(mk);
    { const n = WORLD / 256, H = (i, j) => { const a = Math.min(n - 1, i >> 5), b = Math.min(n - 1, j >> 5), u = i - a * 32, v = j - b * 32, q = this.nodes[b * n + a], P = q.lo.geometry.attributes.position.array; return q.sp ? P[(((v >> 1) + 1) * 19 + (u >> 1) + 1) * 3 + 1] : P[((v + 1) * 35 + u + 1) * 3 + 1]; }; this.hz = new Horizon(WORLD, H); for (const q of this.nodes) q.top = q.lo.geometry.boundingBox.max.y + 11; }
    // 외곽 산맥: 바깥으로 갈수록 성긴 극좌표 링
    const A = 900, R = 84, pos = [], nor = [], am = [], ix = [], hh = (x, z) => height(x, z);
    for (let r = 0; r <= R; r++) { const rad = r === 0 ? RING : RING * Math.pow(15600 / RING, r / R);
      for (let a = 0; a <= A; a++) { const t = a / A * Math.PI * 2; let x = Math.sin(t) * rad, z = Math.cos(t) * rad; const e = 34 + rad * .006, h = hh(x, z), fo = mask.forest; const nx = hh(x - e, z) - hh(x + e, z), nz = hh(x, z - e) - hh(x, z + e), l = Math.hypot(nx, nz, 2 * e);
        const inside = Math.max(Math.abs(x), Math.abs(z)) < WORLD / 2 - 40; pos.push(x, h - (inside ? 14 : 0), z); nor.push(nx / l, 2 * e / l, nz / l); am.push(fo * 255, 0, 0, 0); } if (r % 6 === 0) await yieldFn(1); }
    for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const k = r * (A + 1) + a; ix.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(am), 4, true)); g.setIndex(ix);
    { const p = g.index.array; const a = new THREE.Vector3(pos[p[0] * 3], pos[p[0] * 3 + 1], pos[p[0] * 3 + 2]), b = new THREE.Vector3(pos[p[1] * 3], pos[p[1] * 3 + 1], pos[p[1] * 3 + 2]), c = new THREE.Vector3(pos[p[2] * 3], pos[p[2] * 3 + 1], pos[p[2] * 3 + 2]); if (b.sub(a).cross(c.sub(a)).y < 0) for (let i = 0; i < p.length; i += 3) { const t = p[i]; p[i] = p[i + 1]; p[i + 1] = t; } }
    // 방향별로 나눠 등 뒤의 산은 그리지 않는다
    const SEC = 15, per = A / SEC, all = g.index.array; for (let s = 0; s < SEC; s++) { const part = []; for (let r = 0; r < R; r++) for (let k = (r * A + s * per) * 6, e = k + per * 6; k < e; k++) part.push(all[k]); const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(part); const bs = new THREE.Box3(), v = new THREE.Vector3(); for (const k of part) bs.expandByPoint(v.fromArray(pos, k * 3)); h.boundingSphere = bs.getBoundingSphere(new THREE.Sphere()); h.boundingBox = bs; mk(h, this.group); }
  }
  /* 먼 타일 16장을 한 덩어리로: 드로콜이 폰에서는 삼각형보다 비싸다 */
  join(mk) {
    const B = new Map(); for (const n of this.nodes) { const k = n.i * 99 + n.j; (B.get(k) || B.set(k, []).get(k)).push(n); } this.blocks = [];
    for (const list of B.values()) { const pos = [], nor = [], am = [], ix = [[], []];
      for (const n of list) { const g = n.lo.geometry, a = g.attributes, src = g.index.array, map = new Map(); for (const l of [0, 1]) { const [s, c] = g.userData.lv[n.sp ? l : l + 1]; for (let k = s; k < s + c; k++) { const v = src[k]; let q = map.get(v); if (q === undefined) { map.set(v, q = pos.length / 3); pos.push(a.position.array[v * 3], a.position.array[v * 3 + 1], a.position.array[v * 3 + 2]); nor.push(a.normal.array[v * 3], a.normal.array[v * 3 + 1], a.normal.array[v * 3 + 2]); for (let e = 0; e < 4; e++) am.push(a.aM.array[v * 4 + e]); } ix[l].push(q); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(am), 4, true)); g.setIndex(ix[0]); addIndex(g, ix[1]); g.computeBoundingSphere(); g.computeBoundingBox();
      const m = mk(g, this.group), b = { m, list, box: g.boundingBox, far: false, d: 0 }; m.visible = false; useLods(m, () => (b.d > 1700 ? 1 : 0)); this.blocks.push(b); }
  }
  /* 길가의 촘촘한 땅을 다가가기 전에 만들고, 지나가면 버린다 */
  *make(n) { const f = {}, S = 256, x = n.cx - S / 2, z = n.cz - S / 2, G = new THREE.Group(); G.matrixAutoUpdate = false; G.visible = false; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { let near = false; const X = x + a * 128, Z = z + b * 128; for (let c = 0; c <= 4; c++) for (let d = 0; d <= 4; d++) near ||= Math.abs(field(X + c * 32, Z + d * 32, f).d) < 52; this.mk(yield* tiles(X, Z, 128, near ? 2 : 4, near ? 0 : .6), G); } this.group.add(G); n.hi = G; n.st = 0; }
  gap(n, x, z) { return Math.hypot(Math.max(0, Math.abs(n.cx - x) - 128), Math.max(0, Math.abs(n.cz - z) - 128)); }
  prewarm(x, z) { if (!this.stream) return; for (const n of this.nodes) if (n.close && !n.hi && this.gap(n, x, z) < B1 + 40) { const g = n.job || this.make(n); while (!g.next().done); n.job = null; } }
  feed(x, z) {
    if (!this.job && (this.tick = (this.tick || 0) + 1) % 20 === 0) { let b = null, bd = 620; for (const n of this.nodes) { if (!n.close) continue; const d = this.gap(n, x, z); if (n.hi && d > 1000) { this.group.remove(n.hi); for (const m of n.hi.children) m.geometry.dispose(); n.hi = null; n.job = null; n.lo.material = this.mat; n.lo.visible = !n.far && !n.occ; } else if (!n.hi && d < bd) { bd = d; b = n; } } if (b) { this.job = b; b.job = this.make(b); } }
    const n = this.job; if (!n) return; if (n.hi || !n.job) { this.job = null; return; } const t = performance.now(), ms = this.gap(n, x, z) < B1 ? 12 : 1.6; while (performance.now() - t < ms) if (n.job.next().done) { n.job = this.job = null; break; }
  }
  update(x, z, cam) { if (this.stream) this.feed(x, z); this.hz.update(cam); const nv = this.ver !== this.hz.ver; this.ver = this.hz.ver;
    for (const b of this.blocks) { b.d = Math.hypot(Math.max(0, b.box.min.x - x, x - b.box.max.x), Math.max(0, b.box.min.z - z, z - b.box.max.z)); const far = b.d > 960; if (far !== b.far) { b.far = b.m.visible = far; for (const n of b.list) { n.st = 0; n.far = far; n.lo.visible = !far; if (n.hi) n.hi.visible = false; } } } if (nv) for (const b of this.blocks) if (b.far) b.m.visible = !this.hz.hides((b.box.min.x + b.box.max.x) / 2, (b.box.min.z + b.box.max.z) / 2, 725, b.box.max.y + 11); if (nv) for (const n of this.nodes) { const o = !n.far && this.hz.hides(n.cx, n.cz, 182, n.top); if (o !== !!n.occ || !n.hi) { n.occ = o; n.st = 0; if (!n.hi) n.lo.visible = !n.far && !o; } }
    const e = Math.min(1, Math.max(0, (U.uSunDir.value.y - .27) / .4)); CAN.value.set(1 + .8 * e, 1 + .75 * e, 1 + .3 * e); for (const n of this.nodes) { if (!n.hi || n.far) continue; const ax = Math.abs(n.cx - x), az = Math.abs(n.cz - z), d0 = Math.hypot(Math.max(0, ax - 128), Math.max(0, az - 128)), d1 = Math.hypot(ax + 128, az + 128, 120), st = d1 < B0 ? 1 : d0 > B1 ? 2 : 3; if (n.st === st) continue; n.st = st;
    n.hi.visible = st !== 2 && !n.occ; n.lo.visible = st !== 1 && !n.occ; n.lo.material = st === 3 ? this.matF : this.mat; for (const m of n.hi.children) m.material = st === 3 ? this.matN : this.mat; } }
}
