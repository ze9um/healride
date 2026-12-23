// 철길: 둑과 깎기, 레일과 침목, 굴다리, 터널 입구, 가끔 지나가는 열차
import * as THREE from 'three';
import { addIndex, useLods } from '../render/lod.js';
import { rail, railX, RAIL_TOP, CULV, height, branchOf, isRev, flip } from './route.js';
import { hook } from '../render/atmosphere.js';
import { clamp, lerp } from '../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), RS = 4, END = (rail.length - 1) * RS;
export function railAt(s, o = {}) { const f = clamp(s, 0, END) / RS, i = Math.min(rail.length - 2, Math.floor(f)), t = f - i, a = rail[i], b = rail[i + 1], e = s < 0 ? s : s > END ? s - END : 0; o.tx = lerp(a.tx, b.tx, t); o.tz = lerp(a.tz, b.tz, t); o.x = lerp(a.x, b.x, t) + o.tx * e; o.z = lerp(a.z, b.z, t) + o.tz * e; o.y = lerp(a.y, b.y, t); o.yaw = Math.atan2(-o.tx, -o.tz); return o; }
const mesh = (pos, nor, ix, extra) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); for (const k in extra) g.setAttribute(k, new THREE.Float32BufferAttribute(...extra[k])); g.setIndex(ix); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };
const wall = CULV.half + .5; // 굴다리 벽 바깥면

/* 둑: 자갈 도상, 노반 어깨, 풀 비탈. 굴다리 위는 상판에서 끊는다 */
function bank(scene, mat) {
  const f = {}, X = railX.map((c, k) => ({ k, s: c.i * RS, top: c.y + CULV.ceil + CULV.slab }));
  for (const c of X) { let b = 1e9; for (let s = c.s - 6; s < c.s + 6; s += .05) { railAt(s, f); const d = Math.hypot(f.x - railX[c.k].x, f.z - railX[c.k].z); if (d < b) { b = d; c.s = s; } } }
  const st = []; for (let s = 0; s <= END; s += RS) { const c = X.find((q) => Math.abs(s - q.s) < wall + .4); if (!c) st.push([s, null]); }
  for (const c of X) st.push([c.s - wall, null], [c.s - wall + .01, c], [c.s, c], [c.s + wall - .01, c], [c.s + wall, null]); st.sort((a, b) => a[0] - b[0]);
  const W = 11, rows = st.map(([s, c]) => { railAt(s, f); const P = []; for (const sd of [-1, 1]) { let dy = 0; if (c) dy = f.y - .55 - c.top; else while (dy < 14) { const a = RAIL_TOP + dy * 1.5; if (f.y - .55 - dy < height(f.x - f.tz * sd * a, f.z + f.tx * sd * a) - .45) break; dy += .2; } const toe = RAIL_TOP + dy * 1.5; P.push([[sd * toe, f.y - .55 - dy, 0], [sd * lerp(RAIL_TOP, toe, .5), f.y - .55 - dy * .5, 0], [sd * RAIL_TOP, f.y - .55, .3], [sd * 2.7, f.y - .5, 1], [sd * 1.75, f.y, 1]]); }
    return { s, x: f.x, z: f.z, tx: f.tx, tz: f.tz, L: [...P[0], [0, f.y + .02, 1], ...P[1].reverse()] }; });
  for (let c = 0; c < rows.length - 1; c += 48) { const pos = [], nor = [], am = [], ix = [], R = rows.slice(c, c + 49); R.forEach((r, j) => { r.L.forEach(([l, y, g], k) => { pos.push(r.x - r.tz * l, y, r.z + r.tx * l); const a = r.L[Math.max(0, k - 1)], b = r.L[Math.min(W - 1, k + 1)], dl = b[0] - a[0] || 1e-3, dy = b[1] - a[1], q = Math.hypot(dl, dy), nl = -dy / q; nor.push(-r.tz * nl, Math.abs(dl) / q, r.tx * nl); am.push(0, 0, g, 0); }); if (j) for (let k = 0; k < W - 1; k++) { const a = (j - 1) * W + k, b = a + W; ix.push(a, a + 1, b, a + 1, b + 1, b); } });
    const m = new THREE.Mesh(mesh(pos, nor, ix, { aM: [am, 4] }), mat); m.castShadow = m.receiveShadow = true; m.renderOrder = -1.2; scene.add(m); }
}
/* 레일과 침목 */
function track(scene, props) {
  const f = {}, sl = [], q = new THREE.Quaternion(), prof = [[-.036, 0], [-.036, .15], [.036, .15], [.036, 0]]; const steel = hook(new THREE.MeshLambertMaterial({ color: 0x776a60 }), null, 'steel'); // 옆면의 녹과 닳은 윗면의 중간색
  for (let c = 0; c < END; c += 240) { const pos = [], nor = [], ix = [], n = Math.ceil((Math.min(END, c + 240) - c) / 4); for (const sd of [-.7175, .7175]) { const o = pos.length / 3; for (let i = 0; i <= n; i++) { railAt(Math.min(END, c + i * 4), f); for (const [l, h] of prof) { pos.push(f.x - f.tz * (sd + l), f.y + .06 + h, f.z + f.tx * (sd + l)); const u = l < 0 ? -.6 : .6; nor.push(-f.tz * u, .8, f.tx * u); } if (i) for (let k = 0; k < 3; k++) { const a = o + (i - 1) * 4 + k, b = a + 4; ix.push(a, a + 1, b, a + 1, b + 1, b); } } } const m = new THREE.Mesh(mesh(pos, nor, ix), steel); m.userData.far = 520; m.receiveShadow = true; scene.add(m); }
  for (let s = .3; s < END; s += .68) { railAt(s, f); q.setFromAxisAngle(UP, f.yaw); sl.push(new THREE.Matrix4().compose(V(f.x, f.y + .02, f.z), q, V(1, 1, 1))); }
  props.inst(new THREE.BoxGeometry(2.4, .14, .24), hook(new THREE.MeshLambertMaterial({ color: 0x8f8b82 }), null, 'sleeper'), sl, 120, 230);
}
const prism = (x0, x1, pts) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }); g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); if (g.index === null) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => (i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1))); return g; };
/** 굴다리와 터널 입구의 콘크리트. props의 병합 버퍼에 함께 쌓는다 */
export function railProps(props, Local, signs) {
  const con = '#a9a59a', dk = '#918d82', H = CULV.ceil, L2 = CULV.len;
  for (const c of railX) { const L = new Local(props.bag, c.x, c.y, c.z, c.yaw);
    for (const sd of [-1, 1]) { const a = sd * CULV.half, b = sd * wall, x0 = Math.min(a, b), x1 = Math.max(a, b); L.box(con, (a + b) / 2, (H - 1.4) / 2, 0, .5, H + 1.4, L2 * 2); L.box(dk, sd * (CULV.half - .09), .12, 0, .18, .5, L2 * 2 + .3);
      for (const e of [-1, 1]) L.put(prism(x0, x1, [[e * L2, -1.4], [e * L2, H + .35], [e * 12.1, .75], [e * 12.1, -1.4]]), con, 0, 0, 0); }
    L.box(con, 0, H + CULV.slab / 2, 0, wall * 2, CULV.slab, L2 * 2);
    for (const e of [-1, 1]) { L.box(con, 0, H + .42, e * (L2 + .12), wall * 2 + .5, 1.35, .3); L.box(dk, 0, H + 1.13, e * (L2 + .1), wall * 2 + .7, .14, .5); for (let i = 0; i < 15; i++) L.box(i % 2 ? '#1d1d1b' : '#d6a516', (i - 7) * .62, H - .12, e * (L2 + .285), .62, .26, .05); // 황흑 띠
      for (const x of [-wall, -2.6, 0, 2.6, wall]) L.box('#8f979a', x, H + 1.65, e * L2, .06, .95, .06); for (const y of [1.6, 2.1]) L.box('#8f979a', 0, H + y, e * L2, wall * 2, .05, .05); }
    for (const e of [-1, 1]) { const P = new Local(props.bag, c.x, c.y, c.z, c.yaw + (e < 0 ? Math.PI : 0)); props.hang(P, props.signMesh(signs.limit, .8, .8, .5), 3.1, H + .46, L2 + .3); } }
  for (const [s, dir] of [[0, 1], [END, -1]]) { const p = railAt(s), L = new Local(props.bag, p.x, p.y, p.z, p.yaw + (dir > 0 ? Math.PI : 0)); // 지역 -z가 산 쪽
    const sh = new THREE.Shape(); sh.moveTo(-10, -2); sh.lineTo(10, -2); sh.lineTo(10, 6.2); sh.lineTo(6.2, 8.8); sh.lineTo(-6.2, 8.8); sh.lineTo(-10, 6.2); const h = new THREE.Path(); h.moveTo(-2.7, -.6); h.lineTo(-2.7, 3.1); h.absarc(0, 3.1, 2.7, Math.PI, 0, true); h.lineTo(2.7, -.6); sh.holes.push(h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: false, curveSegments: 14 }); g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); L.put(g, con, 0, 0, -1.1); L.box(dk, 0, 8.85, -.5, 12.8, .3, 1.5); const ring = new THREE.TorusGeometry(2.95, .16, 6, 24, Math.PI); L.put(ring, dk, 0, 3.1, .02); for (const x of [-2.95, 2.95]) L.box(dk, x, 1.2, .02, .32, 3.8, .3);
    const bk = new THREE.PlaneGeometry(6, 7.4); L.put(bk, [.006, .007, .008], 0, 2.6, -1.3); }
}

/* ---------- 열차 ---------- */
class Shell { // 한 량의 부품을 정점색으로 합친다
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  add(g, col, m) { if (m) g = g.clone().applyMatrix4(m); const o = this.p.length / 3, P = g.attributes.position.array, N = g.attributes.normal.array, c = new THREE.Color(col); for (let k = 0; k < P.length; k++) { this.p.push(P[k]); this.n.push(N[k]); } for (let k = 0; k < P.length / 3; k++) this.c.push(c.r, c.g, c.b); if (g.index) for (const k of g.index.array) this.i.push(o + k); else for (let k = 0; k < P.length / 3; k++) this.i.push(o + k); }
  box(col, x, y, z, w, h, d) { this.add(new THREE.BoxGeometry(w, h, d), col, new THREE.Matrix4().makeTranslation(x, y, z)); }
  geo() { const g = mesh(this.p, this.n, this.i, { color: [this.c, 3] }); /* 먼 모델: 정점을 합치면 색띠가 섞이므로 작은 조각만 뺀다 */ const P = this.p, I = this.i, far = [], a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); for (let k = 0; k < I.length; k += 3) { a.fromArray(P, I[k] * 3); b.fromArray(P, I[k + 1] * 3).sub(a); c.fromArray(P, I[k + 2] * 3).sub(a); if (b.cross(c).length() > .5) far.push(I[k], I[k + 1], I[k + 2]); } addIndex(g, far); return g; }
}
/* 색: 무궁화호의 빨강을 바탕으로, 햇볕에 바래고 먼지가 앉은 정도로 가라앉힌다 */
const RED = '#84302c', NAVY = '#26304a', PALE = '#b2b1a9', ROOF = '#74777a', GLASS = '#0d1318', FRAME = '#202327', STEEL = '#8d9193';
/** 단면을 z 방향으로 잇는다. 둥근 지붕은 법선을 이어 매끈하게 보이게 한다. F: [x, y, 색] */
function sweep(s, F, z0, z1, cap = true) {
  const n = F.length - 1, N = []; for (let k = 0; k < n; k++) { const dx = F[k + 1][0] - F[k][0], dy = F[k + 1][1] - F[k][1], l = Math.hypot(dx, dy) || 1; N.push([-dy / l, dx / l]); }
  const at = (k, m) => { const a = N[k], b = N[m]; if (!b || a[0] * b[0] + a[1] * b[1] < .8) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  for (let k = 0; k < n; k++) { const o = s.p.length / 3, c = new THREE.Color(F[k][2]), A = at(k, k - 1), B = at(k, k + 1); for (const [f, m, z] of [[F[k], A, z0], [F[k + 1], B, z0], [F[k], A, z1], [F[k + 1], B, z1]]) { s.p.push(f[0], f[1], z); s.n.push(m[0], m[1], 0); s.c.push(c.r, c.g, c.b); } s.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  if (cap) { /* 양 끝은 색띠가 그대로 돌아가도록 좌우 짝을 이어 막는다 */ for (const [z, e] of [[z0, -1], [z1, 1]]) for (let k = 0; k < (F.length >> 1) - 1; k++) { const a = F[k], b = F[k + 1], o = s.p.length / 3, c = new THREE.Color(a[2]); for (const [x, y] of [[a[0], a[1]], [-a[0], a[1]], [b[0], b[1]], [-b[0], b[1]]]) { s.p.push(x, y, z); s.n.push(0, 0, e); s.c.push(c.r, c.g, c.b); } s.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
}
/* 옆벽 띠 [위 높이, 색]와 지붕 [어깨 높이, 꼭대기 높이, 색]으로 좌우 대칭 단면을 만든다 */
function profile(W, y0, bands, y1, top, roof, in1 = 0, seg = 6) { const L = [[-W, y0, bands[0][1]]]; bands.forEach(([y, c], i) => L.push([-W, y, (bands[i + 1] || [0, roof])[1]])); const x0 = W; for (let k = 1; k <= seg; k++) { const a = k / seg * Math.PI / 2; L.push([-x0 * Math.pow(Math.cos(a), .62), y1 + (top - y1) * Math.sin(a), roof]); } L[L.length - 1][0] = -.02; const R = L.slice().reverse().map(([x, y], i, A) => [-x, y, (A[i + 1] ? L[L.length - 2 - i] : [0, 0, roof])[2]]); return [...L, ...R]; }
const pane = (s, col, sd, x, y, z, h, d) => s.add(new THREE.PlaneGeometry(d, h), col, new THREE.Matrix4().makeRotationY(sd * Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(sd * x, y, z)));
const cyl = (s, col, x, y, z, r, len, ax, n = 12) => { const m = new THREE.Matrix4(); if (ax === 'x') m.makeRotationZ(Math.PI / 2); if (ax === 'z') m.makeRotationX(Math.PI / 2); s.add(new THREE.CylinderGeometry(r, r, len, n), col, m.premultiply(new THREE.Matrix4().makeTranslation(x, y, z))); };
/* 대차. ax: 차축 위치 */
function truck(s, z, ax, r) { const L = ax.at(-1) - ax[0]; for (const dz of ax) { for (const x of [-.72, .72]) cyl(s, '#3d3b39', x, r, z + dz, r, .12, 'x', 16); for (const x of [-1.05, 1.05]) s.box('#1d1f21', x, r, z + dz, .2, .34, .36); } for (const x of [-1.02, 1.02]) { s.box('#2b2d2f', x, r + .26, z, .16, .26, L + 1.0); for (let i = 0; i < ax.length - 1; i++) s.box('#35373a', x * 1.02, r + .02, z + (ax[i] + ax[i + 1]) / 2, .18, .36, .5); } s.box('#232527', 0, r + .3, z, 1.9, .2, L * .7); }
/* 무궁화호 객차: 23.5 m, 양 끝의 승강문, 고정창, 지붕 냉방기, 통로막 */
const COACH = 23.5, LOCO = 20.5;
function coach() {
  const s = new Shell(), H = COACH / 2, W = 1.45; sweep(s, profile(W, 1.02, [[1.24, NAVY], [1.95, PALE], [2.02, NAVY], [3.02, RED], [3.40, PALE]], 3.40, 3.98, ROOF), -H, H);
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 12; i++) { const z = -8.03 + i * 1.46; pane(s, '#6d6f70', sd, W + .012, 2.52, z, .86, 1.22); pane(s, GLASS, sd, W + .022, 2.52, z, .76, 1.12); }
    for (const e of [-1, 1]) { const z = e * (H - 1.35); pane(s, '#4b4d4f', sd, W + .012, 2.24, z, 2.1, 1.0); pane(s, PALE, sd, W + .02, 2.24, z, 2.02, .86); pane(s, GLASS, sd, W + .03, 2.66, z, .74, .5); s.box(STEEL, sd * (W + .03), 2.0, z - .56, .04, 1.2, .035); s.box(STEEL, sd * (W + .03), 2.0, z + .56, .04, 1.2, .035); s.box(FRAME, sd * 1.3, .74, z, .34, .06, .8); s.box(FRAME, sd * 1.36, .46, z, .3, .05, .8); pane(s, GLASS, sd, W + .015, 2.62, e * (H - 2.55), .5, .42); }
    s.box('#5d6062', sd * 1.33, 3.44, 0, .1, .05, COACH - .4); // 빗물받이
  }
  for (const z of [-6.6, 6.6]) { s.box('#8a8d8e', 0, 4.02, z, 1.5, .26, 2.9); s.box('#3b3e40', 0, 4.155, z - .7, .9, .02, .9); s.box('#3b3e40', 0, 4.155, z + .7, .9, .02, .9); } for (const z of [-2.6, 0, 2.6]) s.box('#6a6d6f', 0, 4.0, z, .5, .14, .5);
  for (const e of [-1, 1]) { s.box('#17191b', 0, 2.34, e * (H + .2), 1.25, 2.3, .4); s.box('#2a2c2e', 0, .92, e * (H + .2), .34, .26, .5); for (const x of [-1.1, 1.1]) s.box('#d8492f', x, 3.12, e * (H + .01), .1, .14, .03); }
  s.box(FRAME, 0, .98, 0, 2.5, .14, COACH - .3); s.box('#2c2f32', -.75, .68, -2.7, 1.0, .5, 2.4); s.box('#33363a', .75, .66, -1.2, 1.0, .54, 3.0); s.box('#2a2c2f', .7, .7, 2.6, 1.0, .46, 2.0); cyl(s, '#3a3d40', -.8, .7, 1.8, .24, 2.6, 'z', 10);
  truck(s, -7.95, [-1.15, 1.15], .43); truck(s, 7.95, [-1.15, 1.15], .43); return s.geo();
}
/* 7300·7400호대를 본뜬 디젤기관차: 낮은 앞코, 높은 운전실, 좁고 긴 엔진실, 난간 달린 보행로, 3축 대차 */
function loco() {
  const s = new Shell(), Y = 1.62, HW = .92, rail = '#c9c5b4'; // 앞이 −z
  s.box('#24282c', 0, 1.40, 0, 3.0, .42, LOCO - .6); s.box('#b8b4a4', -1.505, 1.40, 0, .015, .1, LOCO - 1); s.box('#b8b4a4', 1.505, 1.40, 0, .015, .1, LOCO - 1);
  sweep(s, profile(HW, Y, [[2.05, NAVY], [2.17, PALE], [3.02, RED], [3.72, NAVY]], 3.72, 3.98, '#3c4147', 0, 4), -5.1, 9.2); // 엔진실
  sweep(s, profile(1.46, Y, [[2.05, NAVY], [2.17, PALE], [3.02, RED], [3.70, PALE]], 3.70, 4.12, '#4b5055', 0, 5), -7.7, -5.1); // 운전실
  sweep(s, profile(.96, Y, [[2.05, NAVY], [2.17, PALE], [2.62, RED]], 2.62, 2.76, RED, 0, 3), -9.35, -7.7); // 앞코
  for (const x of [-.62, .62]) { s.box('#5b5e60', x, 3.28, -7.715, 1.02, .74, .03); s.box(GLASS, x, 3.28, -7.735, .92, .64, .03); s.box('#5b5e60', x * 1.5, 3.3, -5.08, .5, .6, .03); s.box(GLASS, x * 1.5, 3.3, -5.06, .42, .52, .03); }
  s.box('#3a3d40', 0, 3.86, -7.76, .74, .24, .1); for (const x of [-.18, .18]) cyl(s, '#fff2cc', x, 3.86, -7.83, .095, .05, 'z', 12); for (const x of [-1.05, 1.05]) { s.box('#e9dcb4', x, 1.56, -9.99, .24, .16, .05); s.box('#a3221c', x, 1.56, 9.99, .2, .14, .05); } // 전조등과 표지등
  s.box('#5a2020', 0, 2.2, -9.37, .7, 1.0, .02); // 앞코 문
  for (const sd of [-1, 1]) {
    pane(s, '#5b5e60', sd, 1.472, 3.24, -6.4, .76, 1.7); for (const z of [-6.82, -5.98]) pane(s, GLASS, sd, 1.482, 3.24, z, .66, .76); s.box('#4b5055', sd * 1.56, 3.66, -6.4, .22, .04, 1.9);
    for (let i = 0; i < 9; i++) { pane(s, '#1f2a3d', sd, HW + .012, 1.84, -4.2 + i * 1.02, .36, .9); pane(s, '#672424', sd, HW + .012, 2.6, -4.2 + i * 1.02, .74, .03); } // 점검문
    for (const [z, d, y, h] of [[-4.3, 1.1, 3.38, .5], [6.9, 3.4, 3.0, 1.1]]) { pane(s, '#17191b', sd, HW + .02, y, z, h, d); for (let k = 0; k < 5; k++) pane(s, '#3b3f42', sd, HW + .03, y - h / 2 + (k + .5) * h / 5, z, .04, d); } // 흡기·방열기 그릴
    s.box('#343a44', sd * (HW + .1), 3.45, .1, .3, .56, 3.6); // 발전제동 덮개
    for (let i = 0; i < 11; i++) s.box(rail, sd * 1.44, 2.12, -4.7 + i * 1.4, .035, 1.02, .035); s.box(rail, sd * 1.44, 2.62, 2.3, .035, .035, 14.0); s.box(rail, sd * 1.44, 2.14, 2.3, .025, .025, 14.0);
    for (const z of [-9.7, 9.7]) { s.box(rail, sd * 1.42, 1.95, z, .035, 1.3, .035); s.box(rail, sd * .5, 2.1, z, .035, 1.0, .035); s.box(rail, sd * .96, 2.6, z, .95, .035, .035); for (let k = 0; k < 3; k++) s.box('#2a2d30', sd * 1.32, 1.12 - k * .3, z - Math.sign(z) * .15, .36, .04, .5); }
    s.box(rail, sd * 1.42, 2.6, -8.7, .035, .035, 2.0); cyl(s, '#4a4d50', sd * 1.18, .98, -2.9, .17, 1.9, 'z', 10); cyl(s, '#4a4d50', sd * 1.18, .98, 2.9, .17, 1.9, 'z', 10);
  }
  for (const z of [5.4, 6.7, 8.0]) { cyl(s, '#55595c', 0, 4.02, z, .6, .14, 'y', 16); cyl(s, '#1c1e20', 0, 4.10, z, .5, .03, 'y', 16); } for (const z of [-.6, .9]) cyl(s, '#3f4447', 0, 4.02, z, .55, .12, 'y', 16); s.box('#1d1f20', 0, 4.08, 2.6, .5, .22, 1.0); s.box('#55595c', .5, 4.2, -6.2, .12, .12, .7);
  s.box('#1b1d1f', 0, .82, 0, 2.6, .78, 3.4); cyl(s, '#202326', 0, .74, 0, .62, 3.3, 'z', 10); for (const e of [-1, 1]) { s.box('#1e2124', 0, .78, e * 10.0, 2.6, .7, .14); s.box('#c79a2a', 0, 1.12, e * 10.08, 2.6, .07, .02); s.box('#2a2c2e', 0, .94, e * 10.25, .32, .28, .5); }
  truck(s, -6.5, [-2.05, 0, 2.05], .5); truck(s, 6.5, [-2.05, 0, 2.05], .5); return s.geo();
}
export class Train {
  constructor(scene) {
    const mat = hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .68, metalness: .04, side: THREE.DoubleSide }), null, 'train'), L = loco(), C = coach(); this.cars = [L, C, C, C, C].map((g, i) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.visible = false; m.renderOrder = -4; m.frustumCulled = true; m.userData.o = i ? (LOCO + COACH) / 2 + .8 + (i - 1) * (COACH + .8) : 0; m.userData.w = i ? 7.95 : 6.5; if (g.userData.lv) useLods(m, (c) => (m.position.distanceTo(c.position) > 220 ? 1 : 0)); scene.add(m); return m; });
    this.run = 0; this.dir = 1; this.s = 0; this.v = 18; this.wait = 12; this.met = false; this.dist = 1e9; this.a = {}; this.b = {};
  }
  start(dir = 1) { this.run = 1; this.dir = dir; this.s = dir > 0 ? -13 : END + 13; this.horn = true; }
  /** 굴다리에 다가가면 열차가 먼저 위를 지나가고, 들녘을 달리는 동안에는 이따금 지나간다 */
  update(dt, ride) {
    const c = railX[0], to = branchOf(ride.s) ? 1e9 : isRev(ride.s) ? flip(ride.s) - c.s : c.s - ride.s, near = to < 200 && to > -900; this.horn = false;
    if (!this.run) { this.dist = 1e9; this.wait -= dt; if (!near) { if (to > 400 || to < -1500) this.met = false; return; } if (to > 95 && to < 125 && !this.met) { this.met = true; this.start(1); } else if (this.met && to < -150 && this.wait < 0) this.start(Math.random() < .5 ? 1 : -1); if (!this.run) return; }
    this.s += this.v * this.dir * dt; let on = false, best = 1e9; const { a, b } = this;
    for (const m of this.cars) { const s = this.s - m.userData.o * this.dir; railAt(s + m.userData.w, a); railAt(s - m.userData.w, b); m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + .21, (a.z + b.z) / 2); m.rotation.y = Math.atan2(-(a.x - b.x), -(a.z - b.z)) + (this.dir > 0 ? 0 : Math.PI); m.visible = s > -12.5 && s < END + 12.5; on ||= m.visible || (this.dir > 0 ? s < 0 : s > END); best = Math.min(best, Math.hypot(m.position.x - ride.x, m.position.y - ride.y, m.position.z - ride.z) + (m.visible ? 0 : 60)); }
    this.dist = best; if (!on) { this.run = 0; this.dist = 1e9; this.wait = 60 + Math.random() * 70; for (const m of this.cars) m.visible = false; }
  }
}
export function buildRail(scene, terrain, props) { bank(scene, terrain.mat); track(scene, props); }
