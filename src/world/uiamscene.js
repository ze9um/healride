// 의암호 코스의 길, 호수, 시설물. 자리와 크기는 지도 자료를 따르고, 자료에 없는 색과 세부는 비슷한 시설을 본떴다
import * as THREE from 'three';
import { Props, Local, BOX, canvasTex, bikeSign, bikePlate, busSign, shelterBand, direction } from './props.js';
import { roadMaterial } from './road.js';
import { data as D, OX, OZ, sides, car, old, sideBridgeAt, KIND, halfAt, gapL, gapR, nearCar, DAM, HALF, surfAt, railAt, GALLERY, inGallery } from './uiam.js';
import { LENGTH, N, STEP, PX, PZ, PY, TX, TZ, GRADE, WORLD, curvature, frame, point, ground, height, mask, nearMain, bridgeAt, bridges, onBridge, stripDrop, lakes, dem } from './route.js';
import { shore } from './uiam.js';
import { hook, U, SKY_GLSL } from '../render/atmosphere.js';
import { useLods, addIndex } from '../render/lod.js';
import { PHONE } from '../core/phone.js';
import { T } from '../core/assets.js';
import { rng, clamp, lerp, smooth, hash2 } from '../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), geo = (o, ix) => { const g = new THREE.BufferGeometry(); for (const k in o) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k][0], o[k][1])); g.setIndex(ix); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };
const q3 = {}, CELLM = 120; // 띠를 나누는 길이(m)

/* ---------- 길 ---------- */
/** 길 띠. C: 중심선, lim(i): [왼쪽 끝, 오른쪽 끝], half: 포장 반폭, ct: 중앙선 종류(3은 자전거길) */
function strip(scene, mat, C, lim, half, ct, bridge) {
  const LAT = [-7.2, -5.6, -4.3, -3.66, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 3.66, 4.3, 5.6, 7.2], W = LAT.length, CH = Math.round(CELLM / C.step);
  for (let c = 0; c < C.n - 1; c += CH) { const e = Math.min(C.n - 1, c + CH), pos = [], nor = [], ar = [], at = [], aj = [], ix = [];
    for (let i = c; i <= e; i++) { const [l0, l1] = lim(i), hw = half(i * C.step), nar = 3.6 - hw, rx = -C.TZ[i], rz = C.TX[i], b = bridge ? bridge(i) : 0;
      LAT.forEach((L0, k) => { const a = Math.abs(L0), sg = Math.sign(L0); let l = sg * (a <= 3.6 ? a * hw / 3.6 : a - nar), y = stripDrop(a); if (b > .02 && a > 4.31) { l = sg * (4.3 - nar + (a - 4.3) * (1 - Math.min(1, b * 4))); y = y * (1 - b) - b * .9; }
        const cl = clamp(l, l0, l1); if (cl !== l) y = Math.max(y, -.12); l = cl; pos.push(C.X[i] + rx * l, C.Y[i] + y, C.Z[i] + rz * l); const sl = a > 4.2 ? .1 * sg : 0, n = V(rx * sl - C.TX[i] * C.G[i], 1, rz * sl - C.TZ[i] * C.G[i]).normalize(); nor.push(n.x, n.y, n.z); ar.push(cl === sg * (a <= 3.6 ? a * hw / 3.6 : a - nar) || a <= 3.6 ? L0 : sg * (Math.abs(l) + nar), i * C.step, ct(i * C.step), b > .3 ? 1 : 0); at.push(C.TX[i], C.G[i], C.TZ[i]); aj.push(99); });
      if (i > c) for (let k = 0; k < W - 1; k++) { const p = (i - c - 1) * W + k, q = p + W; ix.push(p, p + 1, q, p + 1, q + 1, q); } }
    const g = geo({ position: [pos, 3], normal: [nor, 3], aR: [ar, 4], aJ: [aj, 1], aT: [at, 3] }, ix), len = e - c, ks = [0, 1, 4, 7, 10, 13, 14]; if (len > 7) for (const st of [2, 4]) { const ex = []; for (let r = 0; r < len; r += st) { const z = Math.min(len, r + st); for (let q = 0; q < ks.length - 1; q++) { const a = r * W + ks[q], a1 = r * W + ks[q + 1], b = z * W + ks[q], b1 = z * W + ks[q + 1]; ex.push(a, a1, b, a1, b1, b); } } addIndex(g, ex); }
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = -1.5; m.userData.far = PHONE ? 1600 : 2600; if (g.userData.lv) useLods(m, (cam) => { const d = g.boundingBox.distanceToPoint(cam.position); return d > 380 ? 2 : d > 110 ? 1 : 0; }); scene.add(m); }
}
export function ways(scene) {
  const mat = roadMaterial(false), M = { n: N + 1, step: STEP, X: PX, Z: PZ, Y: PY, TX, TZ, G: GRADE };
  strip(scene, mat, M, (i) => [-5.7 - halfAt(i * STEP) + HALF, gapR(i * STEP)], halfAt, surfAt, (i) => bridgeAt(i * STEP)); for (const C of sides) strip(scene, mat, C, (i) => [gapL(C, i), 7.2], () => 3.6, () => 1, (i) => { const m = nearMain(C.X[i], C.Z[i], q3); return m && m.lat > 0 && m.lat < 18 ? sideBridgeAt(m.s) : 0; }); lake(scene);
}

/* ---------- 호수 ---------- */
function lake(scene) {
  const pos = [], ix = [], quad = (x, z, s, y) => { const o = pos.length / 3; pos.push(x, y, z, x + s, y, z, x + s, y, z + s, x, y, z + s); ix.push(o, o + 3, o + 1, o + 1, o + 3, o + 2); }, S = 64, H = WORLD / 2;
  for (let z = -H; z < H; z += S) for (let x = -H; x < H; x += S) { let k = false; for (let a = 0; a <= 4 && !k; a++) for (let b = 0; b <= 4 && !k; b++) k = shore(x + a * 16, z + b * 16) < 4; if (!k) continue; if (z + S <= DAM || z >= DAM) quad(x, z, S, z >= DAM ? lakes.low : 0); else quad(x, z, S, 0); }
  for (let z = -9216; z < 9216; z += 512) for (let x = -9216; x < 9216; x += 512) { if (x >= -H && x + 512 <= H && z >= -H && z + 512 <= H) continue; let k = false; for (let a = 0; a <= 4 && !k; a++) for (let b = 0; b <= 4 && !k; b++) k = dem(x + a * 128, z + b * 128) < 2.5; if (k) quad(x, z, 512, z > DAM ? lakes.low : -.03); }
  const im = new Image(); im.src = import.meta.env.BASE_URL + 'uiam/shore.png'; const tex = new THREE.Texture(im); tex.flipY = false; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; im.decode().then(() => { tex.needsUpdate = true; });
  const u = { uSnow: U.uSnow, uRain: U.uRain, uWind: U.uWind, tS: { value: tex }, tW: { value: T.water_n }, tN: { value: T.noise }, uTime: U.uTime, uSunLight: U.uSunLight, uAmb: U.uAmb }; for (const k of ['uSunDir', 'uSunGlow', 'uHorizon', 'uZenith', 'uFog', 'uGlowAmt']) u[k] = U[k];
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vW; uniform sampler2D tW, tN, tS; uniform float uTime, uSnow, uRain, uWind; uniform vec3 uSunLight, uAmb; ${SKY_GLSL}
    void main(){ vec3 rel = vW - cameraPosition; float dist = length(rel); vec3 V = rel/dist; vec2 p = vW.xz, su = (p + ${(H).toFixed(1)})/${(WORLD).toFixed(1)}; su = (su*${(WORLD / 8).toFixed(1)} + .5)/${(WORLD / 8 + 1).toFixed(1)};
      bool inn = max(abs(p.x),abs(p.y)) < ${(H - 4).toFixed(1)}; float sd = inn ? (128. - texture2D(tS, su).r*255.)*.5 : 40.; /* 물가에서 안쪽으로 잰 거리 */
      float t = uTime, far = smoothstep(60., 700., dist); vec2 w = vec2(.6,.8);
      vec3 n1 = texture2D(tW, p*.045 + w*t*.012).rgb*2.-1., n2 = texture2D(tW, p.yx*.093 - w*t*.017).rgb*2.-1., n3 = texture2D(tW, p*.31 + w.yx*t*.03).rgb*2.-1.;
      float gust = texture2D(tN, p*.0016 + t*.0009).r, calm = smoothstep(.40,.62, gust); /* 바람이 스치는 곳과 잔잔한 곳 */
      float amp = (.035 + .075*calm)*mix(.8, 1.5, clamp(uWind*.4,0.,1.)); vec2 nn = (n1.xy*.6 + n2.xy*.5 + n3.xy*.5*(1.-far))*amp*(1.-far*.45); vec3 N = normalize(vec3(nn.x,1.,nn.y));
      float cv = max(dot(-V,N),0.), F = min(.02+.98*pow(1.-cv,5.), .9); vec3 R = reflect(V,N); R.y = abs(R.y)+.01; vec3 sky = skyBase(normalize(R));
      float hill = .15 + .06*texture2D(tN, vec2(atan(R.x,R.z)*.9, .2)).g, mount = smoothstep(hill+.05, hill-.05, R.y + nn.x*.5); sky = mix(sky, uAmb*vec3(.13,.19,.12)+uSunLight*vec3(.022,.030,.012), mount*.62); /* 물에 비친 산 */
      vec3 amb = uAmb*.5 + uSunLight*.28*max(uSunDir.y,.15), deep = vec3(.022,.066,.062)*amb*1.5, shal = vec3(.12,.15,.095)*amb, body = mix(shal, deep, smoothstep(0., 14., sd)); vec3 c = mix(body, sky, F);
      vec3 Hv = normalize(uSunDir - V); c += uSunLight*pow(max(dot(N,Hv),0.), mix(520., 190., far))*2.6*(.3+.7*F);
      if(uRain > .01) c = mix(c, c*1.06+.012, uRain*texture2D(tN, p*.9 + t).r);
      float al = clamp(sd/2.2 + .25, 0., 1.); al = max(al*.96, F*step(.0, sd)); if(sd < -3.) al = 0.; 
      if(uSnow > .01){ float ie = sd + (texture2D(tN, p*.03).r-.5)*22. + (texture2D(tN, p*.13).g-.5)*5., ice = smoothstep(17., 14., ie)*step(0.,sd+2.); vec3 ic = mix(vec3(.36,.43,.46), vec3(.72,.77,.82), smoothstep(.42,.62, texture2D(tN, p*.05+.2).r))*(amb*.9+uSunLight*.10*max(uSunDir.y,.1)); c = mix(c, mix(ic, sky, F*.5), ice*uSnow); al = mix(al, .97, ice*uSnow); }
      gl_FragColor = vec4(applyFog(c, cameraPosition, rel), al); }` });
  const w = new THREE.Mesh(geo({ position: [pos, 3] }, ix), m); w.renderOrder = 4; w.frustumCulled = false; scene.add(w);
}

/* ---------- 시설물 ---------- */
const WALL = ['#b9b3a2', '#c4bfb1', '#a8a08e', '#b0a996', '#97694f', '#8a4f3b', '#9fa3a0', '#c2bba6'], q1 = {}, q2 = {};
const poly = (e) => { const P = []; for (let i = 0; i < e.length; i += 2) P.push([e[i], e[i + 1]]); return P; }, area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/* 난간 다섯 가지. bars: [높이, 두께, 반폭, 빛깔] */
const BLU = [.07, .20, .40], BRN = [.115, .078, .058], DRK = [.072, .068, .064], BLK = [.035, .037, .04], GRY = [.42, .44, .44], YEL = [.62, .42, .05], SILV = [.47, .49, .49], pipes = (hs, t, c) => hs.map((h) => [h, t, t / 2, c]);
const RAIL = { blue: { bars: [[.34, .17, .035, BLU], [.66, .17, .035, BLU], [1.04, .08, .04, BRN]], post: GRY, w: .1, band: true }, blue3: { bars: [[.2, .15, .035, BLU], [.46, .15, .035, BLU], [.72, .15, .035, BLU], [1.04, .08, .04, BRN]], post: GRY, w: .1, band: true }, black: { bars: pipes([.3, .66, 1.04], .06, BLK), post: BLK, w: .065 }, brown: { bars: [.16, .44, .72, 1.0].map((h) => [h, .11, .025, BRN]), post: BRN, w: .11 }, dark: { bars: pipes([.16, .39, .62, .85, 1.06], .055, DRK), post: DRK, w: .075 } };
export class UiamProps extends Props {
  constructor(scene, atm) {
    super(scene, atm, true); this.steel = this.metal; this.wires = []; 
    this.railing(); this.kerb(); this.decks(); this.buildings(); this.solar(); this.ropeway(); this.dam(); this.stopsUp(); this.docks(); this.skywalk(); this.arcade(); this.boards(); this.lines();
    this.bag.build(scene, this.mat); this.gbag.build(scene, this.glass);
    this.traffic = { run: 0, dist: 1e9, horn: false, update: (dt) => this.cabins(dt) }; // 철길 대신 케이블카가 움직인다
  }
  /* 나무와 풀이 비켜 갈 자리: 차도, 물, 시설물 */
  clear = (x, z, r) => { if (shore(x, z) < 1.6 + r * .3 || this.onIsle(x, z)) return true; const c = nearCar(x, z, q1); if (c && Math.abs(c.lat) < 4.6 + r) return true; const m = nearMain(x, z, q2); if (m && Math.abs(m.lat) < 2.4 + r) return true; for (const f of this.feet(x, z)) { const a = f[0] - x, b = f[1] - z, q = f[2] + r; if (a * a + b * b < q * q) return true; } return false; };
  /* 시설물 자리는 64 m 칸으로 나눠 찾는다 */
  feet(x, z) { const g = this.fg ||= { n: 0, m: new Map() }; for (; g.n < this.foot.length; g.n++) { const f = this.foot[g.n], q = f[2] + 6; for (let a = Math.floor((f[0] - q) / 64); a <= Math.floor((f[0] + q) / 64); a++) for (let b = Math.floor((f[1] - q) / 64); b <= Math.floor((f[1] + q) / 64); b++) { const k = a * 4096 + b; (g.m.get(k) || g.m.set(k, []).get(k)).push(f); } } return g.m.get(Math.floor(x / 64) * 4096 + Math.floor(z / 64)) || []; }
  /** 길을 따라 뽑아낸 띠. bars: [[횡거리, 높이] 목록, 빛깔]의 목록, on(s): 놓을지. 가로대 여러 줄을 한 덩어리로 묶는다 */
  sweep(bars, on, mat, y0 = 0, step = 2) {
    const f = this.f, flush = (rows) => { if (rows.length < 2) return; const pos = [], nor = [], ix = [], cl = []; for (const [prof, col] of bars) { const W = prof.length, o0 = pos.length / 3; rows.forEach(([x, y, z, rx, rz, o], j) => prof.forEach(([l, h], k) => { const p = prof[Math.max(0, k - 1)], q = prof[Math.min(W - 1, k + 1)], dn = q[1] - p[1], dy = q[0] - p[0], L = Math.hypot(dn, dy) || 1; pos.push(x + rx * (l + o), y + h, z + rz * (l + o)); nor.push(-rx * dn / L, dy / L, -rz * dn / L); cl.push(...col); if (j && k) { const a = o0 + (j - 1) * W + k - 1, b = a + W; ix.push(a, a + 1, b, a + 1, b + 1, b); } })); } const m = new THREE.Mesh(geo({ position: [pos, 3], normal: [nor, 3], color: [cl, 3] }, ix), mat); m.castShadow = m.receiveShadow = true; m.userData.far = 700; m.renderOrder = -4; this.scene.add(m); };
    let rows = []; for (let s = 0; s <= LENGTH; s += step) { const o = on(s); if (o === false) { flush(rows); rows = []; continue; } frame(s, f); rows.push([f.x, f.y + y0, f.z, f.rx, f.rz, o]); if (rows.length > CELLM / step) { flush(rows); rows = [rows[rows.length - 1]]; } } flush(rows);
  }
  /* 물가 난간: 물이 가깝거나 길 아래가 꺼진 곳 */
  railing() {
    const need = []; for (let i = 0; i <= LENGTH / 2; i++) { const p = point(i * 2, -7, {}), sd = shore(p.x, p.z), drop = PY[Math.min(N, Math.round(i * 2 / STEP))] - height(p.x, p.z); need.push(sd < 13 || drop > 1.5 || onBridge(i * 2, 3) ? 1 : 0); }
    const n = need.map((_, i) => need.slice(Math.max(0, i - 9), i + 10).some(Boolean)), L = -(HALF + .34), on = (s) => (n[Math.min(n.length - 1, Math.round(s / 2))] ? HALF - halfAt(s) : false), tube = (h, w, t) => [[L - w, h], [L - w, h + t], [L + w, h + t], [L + w, h], [L - w, h]];
    this.lakeRail = on; const mat = this.railMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); hook(mat, null, 'uirail');
    for (const k in RAIL) { const { bars, post, w, band } = RAIL[k], own = (s) => (railAt(s) === k ? on(s) : false); this.sweep(bars.map(([h, t, d, c]) => [tube(h, d, t), c]), own, mat);
      const P = [], q = new THREE.Quaternion(), f = this.f; for (let s = 1; s < LENGTH; s += 2) if (own(s) !== false) { point(s, L + HALF - halfAt(s), f); q.setFromAxisAngle(UP, f.yaw); P.push(new THREE.Matrix4().compose(V(f.x, f.y + .48, f.z), q, V(1, 1, 1))); }
      const g = new THREE.BoxGeometry(w, 1.24, w, 1, 8, 1), y = g.attributes.position; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: y.count }, (_, i) => (band && y.getY(i) > .2 && y.getY(i) < .4 ? YEL : post)).flat(), 3)); this.inst(g, mat, P, 60, 260); }
  }
  /* 차도와 자전거길 사이의 가드레일 */
  kerb() {
    const gap = (s) => { const g = gapR(s); return g < 4.2 && !onBridge(s, 5) && !inGallery(s) ? g - HALF : false; }, on = (s) => { const g = gap(s); return g === false ? false : HALF + Math.min(g, .55); };
    this.sweep([[[[0, .40], [.07, .46], [.07, .52], [.01, .58], [.07, .64], [.07, .70], [0, .76]], SILV]], on, this.railMat, .04); const P = [], R = [], f = this.f; for (let s = 6; s < LENGTH; s += 4) { const o = on(s); if (o === false) continue; point(s, o, f); P.push(new THREE.Matrix4().makeTranslation(f.x, f.y + .36, f.z)); if (s % 12 === 6) R.push(new THREE.Matrix4().makeTranslation(f.x, f.y + .86, f.z)); }
    this.inst(new THREE.CylinderGeometry(.055, .055, .86, 8), this.lamp('#a7acac'), P, 60, 260); this.inst(new THREE.BoxGeometry(.09, .1, .09), this.lamp('#d9a21c'), R, 60, 160);
  }
  /* 물 위를 지나는 데크와 신연교 */
  decks() {
    const f = this.f; bridges.forEach(([a, b], bi) => { const twin = KIND[bi] === 'side', wood = KIND[bi] === 'deck', road = KIND[bi] === 'road'; const n = Math.ceil((b - a + 8) / 2); for (let i = 0; i <= n; i++) { const s = a - 4 + (b - a + 8) * i / n; frame(s, f); const e = halfAt(s) - HALF, L = new Local(this.bag, f.x, f.y, f.z, f.yaw), R = Math.atan(f.grade); const LN = 2.12 + Math.abs(curvature(s)) * (3.4 + e) * 2; /* 굽은 곳 바깥쪽이 벌어지지 않게 */ for (const d of [-1, 1]) { L.box(wood ? '#4a6d8c' : '#8f8c82', d * (2.9 + e), -.12, 0, .22, .4, LN, R); L.box('#6f7674', d * (2.3 + e), -.85, 0, .28, 1.0, LN, R); } L.box('#77746b', 0, -.42, 0, 5.7 + e * 2, .34, LN, R); if (road) for (const d of [-1, 1]) { const x = d * (2.62 + e); /* 신연교: 턱, 은색 가드레일 두 줄, 그 바깥의 갈색 둥근 난간 */ L.box('#a5a298', x, .1, 0, .42, .3, LN, R); for (const h of [.5, .82]) L.box(SILV, x - d * .1, h, 0, .07, .24, LN, R); L.box(SILV, x, .6, 0, .1, .8, .1); for (const h of [1.12, 1.42]) L.box(BRN, x + d * .16, h, 0, .055, .055, LN, R); L.box(BRN, x + d * .16, .85, 0, .11, 1.3, .11); L.box(YEL, x + d * .16, 1.27, 0, .12, .09, .12); if (i % 14 === 7) { L.cyl('#d9dcda', x + d * .3, 3.6, 0, .07, 7); L.box('#d9dcda', x - d * .5, 7.05, 0, 1.7, .08, .1); L.box('#eceeeb', x - d * 1.3, 7.0, 0, .55, .1, .24); } }
          else { const T = RAIL[railAt(clamp(s, a + 1, b - 1))]; for (const [h, t, d, c] of T.bars) L.box(c, 2.62 + e, h + t / 2, 0, d * 2, t, LN, R); L.box(T.post, 2.62 + e, .5, 0, T.w, 1.2, T.w); if (T.band) L.box(YEL, 2.62 + e, .8, 0, T.w + .01, .12, T.w + .01); }
          if (twin) { const c = nearCar(f.x + f.rx * 9, f.z + f.rz * 9, q1); if (c && c.c) { const x = 9 - c.lat * 1, w = 10.2; L.box('#8b887d', x, -.55, 0, w, .6, LN, R); L.box('#77746b', (2.4 + x - 4.4) / 2, -.5, 0, Math.max(.3, x - 6.6), .5, LN, R); for (const q of [-3.4, 0, 3.4]) L.box('#6f6c64', x + q, -1.5, 0, .9, 1.5, LN, R); L.box('#a5a298', x + 4.75, .12, 0, .4, .5, LN, R); for (const h of [.62, .98, 1.28]) L.box(SILV, x + 4.75, h, 0, .07, .09, LN, R); L.box(SILV, x + 4.75, .8, 0, .09, 1.1, .09); L.box('#a5a298', x - 4.35, .1, 0, .34, .7, LN, R);
              if (i % 15 === 8 && i > 3 && i < n - 3) { const d = f.y - height(f.x, f.z) + 2; L.box('#8f8b80', x / 2 + 1.4, -2.6, 0, x + 6.6, 1.1, 2); for (const q of [-1, x / 2 + 1, x + 3]) L.cyl('#96928a', q, -2.6 - d / 2, 0, .85, d); } if (i % 16 === 4) { L.cyl('#c9cdcc', x + 5, 4.4, 0, .08, 8.6); L.box('#c9cdcc', x + 4, 8.6, 0, 2.2, .09, .12); L.box('#eceeeb', x + 3, 8.55, 0, .6, .1, .26); } } }
          if (road && (i === 3 || i === n - 3)) { /* 높이 제한 틀 */ for (const d of [-1, 1]) for (let k = 0; k < 9; k++) L.box(k % 2 ? '#1d1d1b' : '#e0b01e', d * (3.1 + e), .25 + k * .5, 0, .2, .5, .2); for (let k = 0; k < 18; k++) L.box(k % 2 ? '#1d1d1b' : '#e0b01e', (k - 8.5) * (6.4 + e * 2) / 18, 4.6, 0, (6.4 + e * 2) / 18, .32, .22); }
        if (wood && i % 3 === 1) { const d = f.y - height(f.x, f.z) + 1.5; L.box('#5f6664', 0, -1.45, 0, 5.4, .3, .3); for (const q of [-2.1, 2.1]) L.cyl('#5f6664', q, -1.5 - d / 2, 0, .17, d); } else if (!wood && !twin && i % 12 === 6 && i > 2 && i < n - 2) { const d = f.y - height(f.x, f.z) + 1.5; L.box('#838076', 0, -1.6, 0, 5.2 + e * 2, .7, 1.2); L.cyl('#87847a', 0, -1.9 - d / 2, 0, .72 + e * .3, d); } } });
  }
  /* 건물: 지도의 외곽선을 그대로 세운다. 지붕 빛깔은 위성사진에서 얻는다 */
  buildings() {
    const r = rng(77); this.houses = 0;
    for (const [e, hh, t, name] of D.bld) {
      let P = poly(e); const A = Math.abs(area(P)); if (area(P) < 0) P = P.reverse(); const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length; if (shore(cx, cz) < -2) continue; const c = nearMain(cx, cz, q1), near = !!c && Math.abs(c.lat) < 60; let lo = 1e9, hi = -1e9; for (const [x, z] of P) { const y = ground(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } hi = Math.min(hi, lo + 3); const base = hi + .12;
      const h = hh || (A < 110 ? 3 : A < 320 ? 6.4 : A < 900 ? 7.6 : 9.5) + r() * .4, rad = Math.max(...P.map((p) => Math.hypot(p[0] - cx, p[1] - cz))); this.foot.push([cx, cz, rad + 1]); this.houses++;
      const lum = (t[0] + t[1] + t[2]) / 765, sat = Math.max(...t) - Math.min(...t); let roof = sat > 38 ? t.map((v) => (v / 255) ** 1.6) : [lum, lum, lum * .97].map((v) => clamp(v, .16, .75) ** 1.7); const big = A > 1200, wall = new THREE.Color(big ? ['#a9ada9', '#b5ad9d', '#9aa3a6'][Math.round(A) % 3] : WALL[(hash2(Math.round(cx), Math.round(cz)) * WALL.length) | 0]).toArray();
      const L = new Local(this.bag, cx, base, cz, 0), Q = P.map(([x, z]) => [x - cx, z - cz]), n = Q.length, pitched = !big && n === 4 && A < 170;
      const pos = [], nor = [], ix = [], face = (a, b, c2, d2) => { const o = pos.length / 3, u = V(...b).sub(V(...a)), w = V(...(d2 || c2)).sub(V(...a)), m = u.cross(w).normalize(); for (const v of d2 ? [a, b, c2, d2] : [a, b, c2]) { pos.push(...v); nor.push(m.x, m.y, m.z); } ix.push(o, o + 1, o + 2); if (d2) ix.push(o, o + 2, o + 3); };
      for (let i = 0; i < n; i++) { const a = Q[i], b = Q[(i + 1) % n]; face([b[0], lo - base - .8, b[1]], [a[0], lo - base - .8, a[1]], [a[0], h, a[1]], [b[0], h, b[1]]); } L.put(geo({ position: [pos, 3], normal: [nor, 3] }, ix), wall, 0, 0, 0);
      pos.length = nor.length = ix.length = 0;
      if (pitched) { const l1 = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), l2 = Math.hypot(Q[2][0] - Q[1][0], Q[2][1] - Q[1][1]), k = l1 > l2 ? 0 : 1, C = [0, 1, 2, 3].map((i) => Q[(i + k) % 4]), o = 1 + 1.0 / Math.sqrt(A), E = C.map(([x, z]) => [x * o, h - .12, z * o]), rise = Math.min(l1, l2) * .24, mid = (a, b) => [(a[0] + b[0]) / 2, h + rise, (a[1] + b[1]) / 2], m1 = mid(C[1], C[2]), m2 = mid(C[3], C[0]), sh = (m, w) => [m[0] + (w[0] - m[0]) * .22, m[1], m[2] + (w[2] - m[2]) * .22], a1 = sh(m1, m2), a2 = sh(m2, m1); face(E[1], E[0], a2, a1); face(E[3], E[2], a1, a2); face(E[2], E[1], a1); face(E[0], E[3], a2); }
      else { const v2 = Q.map(([x, z]) => new THREE.Vector2(x, z)), F = THREE.ShapeUtils.triangulateShape(v2, []); for (const [x, z] of Q) { pos.push(x, h - .35, z); nor.push(0, 1, 0); } for (const [a, b, c2] of F) ix.push(a, c2, b); }
      L.put(geo({ position: [pos.slice(), 3], normal: [nor.slice(), 3] }, ix.slice()), roof, 0, 0, 0);
      if (!near && !big) for (let i = 0; i < n; i++) { const a = Q[i], b = Q[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l > 5) for (let fl = 0; fl < Math.max(1, Math.floor(h / 3.1)); fl++) L.box([.07, .095, .105], a[0] + dx / 2 + dz / l * .03, fl * 3.1 + 1.65, a[1] + dz / 2 - dx / l * .03, l * .62, 1.1, .07, 0, Math.atan2(-dz, dx), 0, this.gbag); } // 먼 집은 창을 층마다 한 줄로 묶는다
      if (near || big) for (let i = 0; i < n; i++) { const a = Q[i], b = Q[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 2.6) continue; const w = big ? 5 : 2.7, m = Math.floor((l - .8) / w), yaw = Math.atan2(-dz, dx), ox = dz / l * .03, oz = -dx / l * .03; for (let fl = 0; fl < Math.max(1, Math.floor(h / 3.1)); fl++) for (let k = 0; k < m; k++) { const u = (k + .5) / m, door = !fl && k === (m >> 1) && !big; if (!big && hash2(k * 7 + fl * 31 + Math.round(cx), i * 13 + Math.round(cz)) > .8) continue; L.box(door ? [.05, .06, .06] : [.07, .095, .105], a[0] + dx * u + ox, door ? 1.05 : fl * 3.1 + 1.65, a[1] + dz * u + oz, big ? 3.6 : door ? 1.7 : 1.35, door ? 2.1 : big ? 1.7 : 1.2, .07, 0, yaw, 0, this.gbag); } }
    }
  }
  /* 붕어섬: 섬을 덮은 태양광 판. 남쪽을 보고 줄지어 선다 */
  solar() {
    const P = poly(D.island), inside = (x, z) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; }, xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), M = [], legs = [], q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .35); this.panels = 0;
    for (let z = z0 + 170; z < z1 - 150; z += 7.4) for (let x = x0; x < x1; x += 13.2) { if (Math.abs(((x - x0) % 118) - 59) > 54 || Math.abs(z - (z0 + z1) / 2) < 6) continue; if (![[-30, 0], [30, 0], [0, -30], [0, 30]].every(([a, b]) => inside(x + a, z + b))) continue; const y = height(x, z); M.push(new THREE.Matrix4().compose(V(x, y + 1.7, z), q, V(12.6, 1, 3.9))); this.panels++; }
    const g = new THREE.BoxGeometry(1, .06, 1), m = hook(new THREE.MeshStandardMaterial({ color: 0x1a2740, roughness: .28, metalness: .35, envMapIntensity: .8 }), null, 'solar'); this.atm.envUsers.push(m); this.inst(g, m, M, 220, 3200); this.isle = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 }; this.onIsle = (x, z) => x > x0 && x < x1 && z > z0 + 120 && z < z1 - 100 && [[-9, 0], [9, 0], [0, -9], [0, 9]].every(([a, b]) => inside(x + a, z + b)) && hash2(Math.round(x), Math.round(z)) > .03;
  }
  /* 삼악산 호수케이블카: 지주 다섯 개, 두 줄, 캐빈 66대 */
  ropeway() {
    const C = poly(D.cable), a = C[0], b = C[C.length - 1], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, S = C.map(([x, z]) => ({ u: (x - a[0]) * ux + (z - a[1]) * uz, x, z })).sort((p, q) => p.u - q.u), yaw = Math.atan2(-ux, -uz); this.cable = { S, ux, uz, len };
    S.forEach((p, i) => { const end = !i || i === S.length - 1, y = ground(p.x, p.z); p.g = y; p.y = y + (end ? 9 : y < 60 ? 46 : 34); });
    /* 호수를 건너는 구간은 물 위로 넉넉히 띄운다 */
    for (const p of S) { const L = new Local(this.bag, p.x, p.g, p.z, yaw), h = p.y - p.g; this.foot.push([p.x, p.z, 7]); if (h < 12) { L.box('#cdd1cf', 0, 5.4, 0, 22, 11.6, 26); L.box('#4f5a60', 0, 11.6, 0, 23.4, .7, 27.6); for (let i = -3; i <= 3; i++) L.box([.08, .11, .13], i * 3, 6, 13.05, 2.4, 6.5, .1, 0, 0, 0, this.gbag); p.y = p.g + 7; continue; }
      for (const q of [-1, 1]) { L.cyl('#a9b0b4', q * 1.9, h / 2, 0, .78, h, 0, 0, q * 1.5 / h); L.box('#8b9195', q * 2.3, .5, 0, 2.6, 1.6, 2.6); } for (const y of [h * .55, h * .86]) L.box('#a9b0b4', 0, y, 0, 3.6, .5, .5); L.box('#aeb4b2', 0, h + .5, 0, 13, .8, .9); for (const s of [-1, 1]) { L.box('#7d8486', s * 5.6, h + .2, 0, .5, .5, 5.6); } }
    const R = V(uz, 0, -ux), pos = []; for (const s of [-1, 1]) for (let k = 0; k < 240; k++) { const p = this.cableAt(len * k / 240, s), q = this.cableAt(len * (k + 1) / 240, s); pos.push(p.x, p.y, p.z, q.x, q.y, q.z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.scene.add(new THREE.LineSegments(g, hook(new THREE.LineBasicMaterial({ color: 0x202326, transparent: true, opacity: .7 }), null, 'wire')));
    const parts = [[.05, .06, .07, 0, -3.1, 0, 2.3, 1.25, 2.6], [.42, .025, .03, 0, -4.05, 0, 2.34, .72, 2.64], [.05, .05, .055, 0, -2.36, 0, 2.2, .24, 2.5], [.3, .31, .32, 0, -1.1, 0, .1, 2.4, .1]], P = [], Nn = [], Cc = [], I = []; for (const [r, g2, b2, x, y, z, w, h, d] of parts) { const o = P.length / 3; for (let i = 0; i < 24; i++) { P.push(BOX.attributes.position.getX(i) * w + x, BOX.attributes.position.getY(i) * h + y, BOX.attributes.position.getZ(i) * d + z); Nn.push(BOX.attributes.normal.getX(i), BOX.attributes.normal.getY(i), BOX.attributes.normal.getZ(i)); Cc.push(r, g2, b2); } for (const i of BOX.index.array) I.push(o + i); }
    const m = this.cars = new THREE.InstancedMesh(geo({ position: [P, 3], normal: [Nn, 3], color: [Cc, 3] }, I), hook(new THREE.MeshLambertMaterial({ vertexColors: true }), null, 'cabin'), 66); m.frustumCulled = false; m.castShadow = false; this.scene.add(m); this.yaw = new THREE.Quaternion().setFromAxisAngle(UP, yaw); this.cu = 0; this.cabins(0);
  }
  cableAt(u, side, o = V(0, 0, 0)) { const { S, ux, uz } = this.cable; let i = 0; while (i < S.length - 2 && S[i + 1].u < u) i++; const p = S[i], q = S[i + 1], w = q.u - p.u, t = clamp((u - p.u) / w), sag = w * w * .000042; return o.set(lerp(p.x, q.x, t) + uz * side * 5.6, lerp(p.y, q.y, t) - sag * 4 * t * (1 - t), lerp(p.z, q.z, t) - ux * side * 5.6); }
  cabins(dt) { this.cu = (this.cu + dt * 5) % (this.cable.len * 2); const n = 66, L = this.cable.len, m = this.cabM ||= new THREE.Matrix4(), v = this.cabV ||= V(0, 0, 0), one = this.cab1 ||= V(1, 1, 1); for (let i = 0; i < n; i++) { const u = (this.cu + i * 2 * L / n) % (2 * L); this.cableAt(u < L ? u : 2 * L - u, u < L ? 1 : -1, v); m.compose(v, this.yaw, one); this.cars.setMatrixAt(i, m); } this.cars.instanceMatrix.needsUpdate = true; }
  /* 의암댐: 길이 273 m, 수문 14개 */
  dam() {
    const a = V(-170 + OX, 0, 2690 + OZ), b = V(97 + OX, 0, 2672 + OZ), len = a.distanceTo(b), yaw = Math.atan2(-(b.z - a.z), b.x - a.x), L = new Local(this.bag, (a.x + b.x) / 2, 0, (a.z + b.z) / 2, yaw), n = 14, w = (len - 34) / n, x0 = -n * w / 2 - 6; this.foot.push([(a.x + b.x) / 2, (a.z + b.z) / 2, 4]);
    L.box('#a5a196', 0, -11, 4, len + 8, 15.4, 13); for (const s of [-1, 1]) L.box('#a19d92', s * (len / 2 - 5) - (s < 0 ? 0 : 0), -5, 2, 26, 21, 14); // 월류부와 양쪽 언덕 몸체
    for (let i = 0; i <= n; i++) { const x = x0 + i * w; L.box('#b0aca0', x, 0, 3, 2.4, 22, 15); L.box('#a9a599', x, 13.6, -.5, 2.1, 7, 5); L.box('#8d8a80', x, 11.1, 3, 2.7, .5, 15.4); } for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * w; L.box('#5d6f78', x, 2.4, -1.2, w - 2.4, 11.8, .5); for (const y of [-1.6, .8, 3.2, 5.6]) L.box('#4e5f68', x, y, -1.55, w - 2.5, .34, .3); L.box('#b6b2a6', x, 11.2, 7.5, w - 2.2, .9, 5.4); L.box('#969a98', x, 17.4, -.5, w + .2, .8, 4.2); }
    L.box('#c4c1b6', x0 - 7, 12, 1, 9, 11, 9); L.box('#5a6469', x0 - 7, 17.8, 1, 10, .6, 10);
    for (const y of [12.1, 12.6]) L.box('#7f8583', 0, y, 5, len - 30, .06, .06); 
  }
  /* 버스정류장: 이름과 자리는 지도 그대로 */
  stopsUp() {
    for (const [name, x, z] of D.stops) { const c = nearCar(x, z, q1), car = c?.c; if (!c || c.end) continue; if (c.old) continue; const i = clamp(Math.round(c.s / car.step), 0, car.n - 1), side = c.lat > 0 ? 1 : -1; if (side < 0) { const m = nearMain(car.X[i], car.Z[i], q2); if (m && Math.abs(m.lat) < 16) continue; } const lat = side * 5.0, rx = -car.TZ[i], rz = car.TX[i], px = car.X[i] + rx * lat, pz = car.Z[i] + rz * lat, yaw = Math.atan2(-car.TX[i], -car.TZ[i]) + (side < 0 ? Math.PI : 0), L = new Local(this.bag, px, car.Y[i] - .1, pz, yaw); this.foot.push([px, pz, 3.4]);
      L.box('#9a978d', .9, -.6, 0, 3.2, 1.3, 5.2); for (const q of [-1.8, 1.8]) for (const p of [.2, 2.1]) L.box('#55606a', p, 1.25, q, .09, 2.4, .09); L.box('#3d5a73', 1.1, 2.5, 0, 2.6, .1, 4.4, 0, 0, -.05); for (const q of [-1.2, 0, 1.2]) L.box([.10, .13, .14], 2.1, 1.35, q, .03, 1.7, 1.12, 0, 0, 0, this.gbag); L.box('#8a5f3a', 1.75, .52, 0, .42, .06, 3); L.box('#55606a', 1.75, .28, 0, .3, .44, .1);
      const band = this.signMesh(shelterBand(name), 4, .32), m = new THREE.Matrix4().compose(V(-.22, 2.5, 0), new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2), band.scale).premultiply(L.base); m.decompose(band.position, band.quaternion, band.scale); this.scene.add(band); L.cyl('#7b8488', .1, 1.35, 3.2, .035, 2.7); this.hang(L, this.signMesh(busSign(name), .5, .75), .1, 2.25, 3.25); }
  }
  /* 물놀이 선착장: 신연강 정류장 아래와 태봉 물가 */
  docks() {
    for (const [x, z] of [[-196 + OX, -140 + OZ], [168 + OX, -1600 + OZ]]) { const m = nearMain(x, z, q1); if (!m) continue; const f = frame(m.s, {}); let l = -4; while (l > -60 && shore(f.x + f.rx * l, f.z + f.rz * l) > -5) l--; const px = f.x + f.rx * l, pz = f.z + f.rz * l, L = new Local(this.bag, px, 0, pz, f.yaw); L.box('#8d7a62', -5, .28, 0, 14, .3, 22); for (const q of [-9, 0, 9]) L.box('#3f6f9a', -5, .05, q, 13.6, .4, 2.4); for (const q of [-9.5, -3, 3]) for (const p of [-10.8, .6]) L.box('#d8dbd9', p, 1.7, q, .1, 2.8, .1); L.box('#3f6f9a', -5, 3.2, -3.2, 12.6, .14, 14, 0, 0, .03); const y0 = f.y - .3; L.box('#7d7f7c', 4.5 - l * .1, y0 / 2 + .2, 4, Math.hypot(-l - 3, y0), .1, 1.4, 0, 0, Math.atan2(y0, -l - 3)); for (const [q, c] of [[13.5, '#e9ebe8'], [16.5, '#d8a62a']]) { L.box(c, -4, .42, q, 6.4, .7, 2.1); L.box('#e9ebe8', -7.4, .5, q, 1.6, .5, 1.3); L.box([.08, .1, .11], -5, 1.05, q, .1, .6, 1.7, 0, 0, .4, this.gbag); } }
  }
  /* 의암스카이워크: 물 위로 내민 유리 바닥 */
  skywalk() { const m = nearMain(340 + OX, 1257 + OZ, q1); if (!m) return; const s = clamp(m.s, 0, LENGTH - 30), f = frame(s, {}), L = new Local(this.bag, f.x, f.y, f.z, f.yaw); this.sky = s; this.foot.push([f.x - f.rx * 10, f.z - f.rz * 10, 9]); L.box('#8d9290', -9, -.35, 0, 13, .3, 4.2); const D0 = f.y - height(f.x - f.rx * 15, f.z - f.rz * 15) + 1; L.cyl([.16, .24, .25], -17, -.1, 0, 4.6, .1, 0, 0, 0, this.gbag); L.cyl('#dfe2e0', -17, -.04, 0, 1.1, .12); for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2, x = -17 + Math.cos(t) * 4.7, z = Math.sin(t) * 4.7; if (Math.abs(z) < 1.9 && x > -14) continue; L.box('#e4e6e4', x, .5, z, .08, 1.2, .08); L.box('#e4e6e4', x, 1.1, z, .07, .07, 1.9, 0, -t, 0); L.box('#e4e6e4', x, -.2, z, .3, .3, 1.9, 0, -t, 0); if (i % 2) L.box('#dfe2e0', -17 + Math.cos(t) * 2.4, -.05, Math.sin(t) * 2.4, 4.6, .12, .14, 0, -t, 0); } for (const q of [-2.1, 2.1]) for (const h of [.17, .43, .69, .95, 1.21]) L.box([.105, .078, .062], -7.6, h, q, 9.8, .07, .05); for (const [x, q] of [[-6, -1.7], [-6, 1.7], [-11, -1.7], [-11, 1.7], [-15, -3], [-15, 3], [-19, -3], [-19, 3]]) L.cyl('#5f6664', x, -.4 - D0 / 2, q, .22, D0); }
  /* 옛경춘로를 덮은 낙석 방지 터널. 호수 쪽 벽에 돌무늬 아치(또는 네모 기둥)가 늘어서고 안으로 차가 다닌다 */
  arcade() {
    const H = 5.5, col = '#a5a298', shape = (W, r, spring) => { const sh = new THREE.Shape(); sh.moveTo(-W / 2, -1.5); sh.lineTo(-r, -1.5); sh.lineTo(-r, spring); sh.absarc(0, spring, r, Math.PI, 0, true); sh.lineTo(r, -1.5); sh.lineTo(W / 2, -1.5); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H); sh.closePath(); return sh; };
    for (const [s0, s1, kind] of GALLERY) { const a = nearCar(...this.xz(s0, 7.1), {}), b = nearCar(...this.xz(s1, 7.1), {}); if (!a?.old || !b?.old) continue; const arch = kind === 'arch', lo = Math.min(a.s, b.s), len = Math.abs(b.s - a.s), n = Math.round(len / (arch ? 5.4 : 4)), W = len / n, g = arch && new THREE.ExtrudeGeometry(shape(W + .02, 2.05, 2.5), { depth: .9, bevelEnabled: false, curveSegments: 7 });
      for (let i = 0; i < n; i++) { const k = (lo + (i + .5) * W) / old.step, j = clamp(Math.floor(k), 0, old.n - 2), t = k - j, X = lerp(old.X[j], old.X[j + 1], t), Z = lerp(old.Z[j], old.Z[j + 1], t), Y = lerp(old.Y[j], old.Y[j + 1], t), yaw = Math.atan2(-old.TX[j], -old.TZ[j]), side = nearMain(X, Z, q1).lat > 0 && old.TX[j] * TX[Math.round(q1.s / STEP)] + old.TZ[j] * TZ[Math.round(q1.s / STEP)] < 0 ? 1 : -1, L = new Local(this.bag, X, Y, Z, yaw), w2 = W + .04, x = side * 4.05; this.foot.push([X, Z, 6.6]);
        L.box('#5d5b55', -side * 4.5, 2.2, 0, .6, 7.4, w2); L.box('#716f68', 0, H + .3, 0, 9.8, .6, w2); L.box('#8f8c82', -side * .4, H + .75, 0, 9.2, .34, w2); L.box('#6b7a4a', -side * .9, H + .96, 0, 7.8, .12, w2);
        if (arch) { L.put(g, col, x - .45, 0, 0, 0, Math.PI / 2, 0); L.box('#8f8c82', x + side * .1, H + .2, 0, 1.2, .5, w2); for (let q = 0; q < 9; q++) { const u = Math.PI * (q + .5) / 9; L.box('#b9b6ab', x + side * .47, 2.5 + Math.sin(u) * 2.18, -Math.cos(u) * 2.18, .08, .28, .78, u - Math.PI / 2, 0, 0); } for (const d of [-1, 1]) for (let q = 0; q < 6; q++) for (let v = 0; v < 2; v++) if (hash2(i * 7 + q, d * 3 + v) > .25) L.box(['#b4b0a4', '#99968b', '#8b887e'][(hash2(i + q * 5, v + d) * 3) | 0], x + side * .46, .2 + q * .82, d * (W / 2 - .06 - v * .3) - 0, .05, .6 + .15 * hash2(q, i), .25); for (const h of [.55, .95]) L.box(GRY, x, h, 0, .07, .07, 4.2); }
        else { L.box(col, x, .1, 0, .7, 1.7, w2); for (let q = 0; q < 6; q++) L.box(['#b4b0a4', '#8f8c82', '#99968b'][(q + i) % 3], x + side * .36, .28 + (q % 2) * .4, (q - 2.5) * W / 6, .05, .34, W / 6 - .1); L.box('#a09d93', x, 3, W / 2, .62, 5, .62); L.box('#8f8c82', x, H - .25, 0, .7, .6, w2); L.box('#98958b', x + side * .9, H + .45, 0, 1.5, .26, w2); }
        if (!i || i === n - 1) L.box(col, 0, H + .5, (i ? 1 : -1) * W / 2, 10, 1.4, .3); } }
  }
  xz(s, lat) { const p = point(s, lat, {}); return [p.x, p.z]; }
  /* 표지판: 장소 이름은 실제, 거리는 코스에서 잰 값 */
  boards() {
    const one = (s, lat, tex, w, h, y, face = 1) => { const L = this.at(s, lat, face); if (L.y > PY[Math.min(N, Math.round(s / STEP))] + 1.5) return; this.foot.push([L.x, L.z, .8]); L.cyl('#8f9597', 0, (y + h / 2) / 2, 0, .035, y + h / 2 + .3); this.hang(L, this.signMesh(tex, w, h, w === h ? .5 : 0), 0, y, .05); }, sg = bikeSign(), pl = bikePlate(), KM = (v) => (v / 1000).toFixed(1) + ' km', damS = bridges[KIND.indexOf('road')][0], plate = (rows) => canvasTex(512, 96 * rows.length + 28, (g, w, h) => { g.fillStyle = '#f2f3ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f5c3f'; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = '#f2f3ee'; rows.forEach(([t, k], i) => { g.textAlign = 'left'; g.font = '600 50px "Pretendard Variable", sans-serif'; g.fillText(t, 34, 64 + i * 96); g.textAlign = 'right'; g.fillText(k, w - 34, 64 + i * 96); }); });
    for (const s of [120, 1500, 3000, 4700]) { one(s, -2.95, sg, .6, .6, 2.3); }
    one(330, -2.95, plate([['붕어섬', KM(2900 - 330)], ['의암댐', KM(damS - 330)]]), 1.5, .64, 2.2); one(2050, -2.95, plate([['덕두원', KM(4300 - 2050)], ['의암댐', KM(damS - 2050)]]), 1.5, .64, 2.2); one(4620, -2.95, plate([['의암댐', KM(damS - 4620)], ['스카이워크', KM(this.sky - 4620)]]), 1.5, .64, 2.2); one(6150, -2.95, plate([['스카이워크', KM(this.sky - 6150)]]), 1.5, .36, 2.2);
  }
  /* 차도 산 쪽의 전봇대 */
  lines() { const w = this.wires, on2 = (x, z) => { const m = nearMain(x, z, q3); return m && Math.abs(m.lat) < 30 && sideBridgeAt(m.s) > 0; }; for (const car of sides) { let prev = null; for (let i = 10; i < car.n - 6; i += 11) { const rx = -car.TZ[i], rz = car.TX[i], p = { x: car.X[i] + rx * 5.4, z: car.Z[i] + rz * 5.4, yaw: Math.atan2(-car.TX[i], -car.TZ[i]) }; if (Math.max(Math.abs(p.x), Math.abs(p.z)) > WORLD / 2 - 90 || on2(p.x, p.z) || this.clear(p.x, p.z, .15) && this.feet(p.x, p.z).some((f) => Math.hypot(f[0] - p.x, f[1] - p.z) < f[2] + .5) || shore(p.x, p.z) < 2) { prev = null; continue; } prev = this.pole(p, w, prev); } } this.wire(w); }
}
