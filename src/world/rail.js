// 철길: 둑과 깎기, 레일과 침목, 굴다리, 터널 입구, 가끔 지나가는 열차
import * as THREE from 'three';
import { addLevel, useLods } from '../render/lod.js';
import { rail, railX, RAIL_TOP, CULV, height, LENGTH, branchOf } from './route.js';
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
function track(scene, props, metal) {
  const f = {}, sl = [], q = new THREE.Quaternion(), prof = [[-.036, 0], [-.036, .15], [.036, .15], [.036, 0]];
  for (let c = 0; c < END; c += 240) { const pos = [], nor = [], ix = [], n = Math.ceil((Math.min(END, c + 240) - c) / 4); for (const sd of [-.7175, .7175]) { const o = pos.length / 3; for (let i = 0; i <= n; i++) { railAt(Math.min(END, c + i * 4), f); for (const [l, h] of prof) { pos.push(f.x - f.tz * (sd + l), f.y + .06 + h, f.z + f.tx * (sd + l)); const u = l < 0 ? -.6 : .6; nor.push(-f.tz * u, .8, f.tx * u); } if (i) for (let k = 0; k < 3; k++) { const a = o + (i - 1) * 4 + k, b = a + 4; ix.push(a, a + 1, b, a + 1, b + 1, b); } } } const m = new THREE.Mesh(mesh(pos, nor, ix), metal); m.userData.far = 520; m.receiveShadow = true; scene.add(m); }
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
  /* 둥근 지붕을 가진 차체: 단면을 길이 방향으로 잇고 색띠를 칠한다 */
  hull(len, W, y0, y1, roofR, paint) { const P = [[-W, y0], [-W, y0 + .55], [-W - .02, y0 + 1.0], [-W - .02, y0 + 1.9], [-W, y1 - roofR]]; for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; P.push([-W + (W * .82) * (1 - Math.cos(a)), y1 - roofR + roofR * Math.sin(a)]); } const F = [...P, ...P.slice().reverse().map(([x, y]) => [-x, y])]; for (let k = 0; k < F.length - 1; k++) { const [ax, ay] = F[k], [bx, by] = F[k + 1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, c = new THREE.Color(paint((ay + by) / 2 - y0, (ay + by) / 2 > y1 - roofR)), o = this.p.length / 3; for (const [x, y, z] of [[ax, ay, -len / 2], [bx, by, -len / 2], [ax, ay, len / 2], [bx, by, len / 2]]) { this.p.push(x, y, z); this.n.push(-dy / l, dx / l, 0); this.c.push(c.r, c.g, c.b); } this.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    const s = new THREE.Shape(F.map(([x, y]) => new THREE.Vector2(x, y))); for (const e of [-1, 1]) { const g = new THREE.ShapeGeometry(s); g.translate(0, 0, 0); this.add(g, paint(1.5, false), new THREE.Matrix4().compose(V(0, 0, e * len / 2), new THREE.Quaternion().setFromAxisAngle(UP, e > 0 ? 0 : Math.PI), V(1, 1, 1))); } }
  bogie(z) { this.box('#26282a', 0, .62, z, 2.1, .34, 2.9); for (const dz of [-1.05, 1.05]) for (const x of [-.75, .75]) this.add(new THREE.CylinderGeometry(.43, .43, .13, 18), '#4a4744', new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x, .43, z + dz))); for (const x of [-1.08, 1.08]) this.box('#33363a', x, .56, z, .14, .42, 2.5); }
  geo() { const g = mesh(this.p, this.n, this.i, { color: [this.c, 3] }); addLevel(g, .06); return g; }
}
function coach() { const s = new Shell(), red = '#8f2a28', cream = '#dedbd0', navy = '#31456b'; s.hull(20, 1.42, 1.0, 3.95, .75, (h, roof) => (roof ? '#a3a8a9' : h < .35 ? navy : h < .8 ? red : cream)); for (const sd of [-1, 1]) { for (let i = 0; i < 9; i++) { s.box('#c9ccca', sd * 1.445, 2.46, -7.0 + i * 1.75, .05, .98, 1.32); s.box('#0f161c', sd * 1.47, 2.46, -7.0 + i * 1.75, .03, .82, 1.16); } for (const z of [-9, 9]) { s.box(red, sd * 1.45, 2.05, z, .06, 2.0, .86); s.box('#10171d', sd * 1.475, 2.5, z, .05, .7, .5); } } for (let i = 0; i < 4; i++) s.box('#777d80', 0, 4.0, -6 + i * 4, 1.1, .2, 2.2); for (const z of [-10.2, 10.2]) s.box('#1a1c1e', 0, 2.35, z, 1.5, 2.3, .55); s.box('#2c2f33', 0, .85, 0, 2.2, .5, 7); s.bogie(-7); s.bogie(7); return s.geo(); }
function loco() { const s = new Shell(), red = '#a3302a', cream = '#dbd7c9', dk = '#2b3036'; s.hull(12.4, 1.25, 1.35, 3.85, .55, (h, roof) => (roof ? '#5b6064' : h < .5 ? dk : h > .8 && h < 1.9 ? red : cream)); s.box(dk, 0, 1.2, 0, 2.9, .3, 19.4); // 앞(−z)에 운전실
  const cab = new Shell(); cab.hull(3.3, 1.44, 1.3, 4.15, .5, (h, roof) => (roof ? '#5b6064' : h < .5 ? dk : h > .7 && h < 1.6 ? red : cream)); const o = s.p.length / 3; for (let k = 0; k < cab.p.length; k += 3) s.p.push(cab.p[k], cab.p[k + 1], cab.p[k + 2] - 7.6); s.n.push(...cab.n); s.c.push(...cab.c); for (const k of cab.i) s.i.push(o + k);
  for (const x of [-.62, .62]) { s.box('#0f161c', x, 3.15, -9.27, 1.0, .75, .05); s.box('#fff3cf', x * 1.2, 1.95, -9.28, .26, .26, .06); } s.box('#0f161c', 0, 4.02, -9.2, .5, .14, .1); for (const sd of [-1, 1]) { s.box('#0f161c', sd * 1.46, 3.1, -7.9, .05, .75, 1.3); s.box('#c9b13a', sd * 1.46, 1.62, 0, .03, .1, 19); for (let i = 0; i < 5; i++) s.box('#3b4146', sd * 1.27, 2.95, -3.6 + i * 2.1, .05, .8, 1.5); for (let i = 0; i <= 10; i++) s.box('#cfcabb', sd * 1.42, 1.85, -5.5 + i * 1.4, .035, 1.0, .035); s.box('#cfcabb', sd * 1.42, 2.35, 1.5, .04, .04, 14); }
  s.add(new THREE.CylinderGeometry(.22, .25, .5, 12), '#2a2a2a', new THREE.Matrix4().makeTranslation(0, 4.05, 2)); s.add(new THREE.CylinderGeometry(.7, .7, .18, 18), '#44494d', new THREE.Matrix4().makeTranslation(0, 3.9, 5)); s.box('#d3a51c', 0, .78, -9.6, 2.5, .7, .18); s.box('#23262a', 0, .8, 0, 2.3, .75, 5); s.bogie(-6.2); s.bogie(6.2); return s.geo(); }
export class Train {
  constructor(scene) {
    const mat = hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .05, side: THREE.DoubleSide }), null, 'train'), L = loco(), C = coach(); this.cars = [L, C, C, C, C].map((g, i) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.visible = false; m.renderOrder = -4; m.frustumCulled = true; m.userData.o = i ? 20.4 + (i - 1) * 21 : 0; if (g.userData.lv) useLods(m, (c) => (m.position.distanceTo(c.position) > 220 ? 1 : 0)); scene.add(m); return m; });
    this.run = 0; this.dir = 1; this.s = 0; this.v = 18; this.wait = 12; this.met = false; this.dist = 1e9; this.a = {}; this.b = {};
  }
  start(dir = 1) { this.run = 1; this.dir = dir; this.s = dir > 0 ? -12 : END + 12; this.horn = true; }
  /** 굴다리에 다가가면 열차가 먼저 위를 지나가고, 들녘을 달리는 동안에는 이따금 지나간다 */
  update(dt, ride) {
    const c = railX[0], to = branchOf(ride.s) ? 1e9 : c.s - ride.s, near = ride.s < LENGTH && to < 200 && to > -900; this.horn = false;
    if (!this.run) { this.dist = 1e9; this.wait -= dt; if (!near) { if (to > 400 || to < -1500) this.met = false; return; } if (to > 95 && to < 125 && !this.met) { this.met = true; this.start(1); } else if (this.met && to < -150 && this.wait < 0) this.start(Math.random() < .5 ? 1 : -1); if (!this.run) return; }
    this.s += this.v * this.dir * dt; let on = false, best = 1e9; const { a, b } = this;
    for (const m of this.cars) { const s = this.s - m.userData.o * this.dir; railAt(s + 6.5, a); railAt(s - 6.5, b); m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + .21, (a.z + b.z) / 2); m.rotation.y = Math.atan2(-(a.x - b.x), -(a.z - b.z)) + (this.dir > 0 ? 0 : Math.PI); m.visible = s > -11 && s < END + 11; on ||= m.visible || (this.dir > 0 ? s < 0 : s > END); best = Math.min(best, Math.hypot(m.position.x - ride.x, m.position.y - ride.y, m.position.z - ride.z) + (m.visible ? 0 : 60)); }
    this.dist = best; if (!on) { this.run = 0; this.dist = 1e9; this.wait = 60 + Math.random() * 70; for (const m of this.cars) m.visible = false; }
  }
}
export function buildRail(scene, terrain, props) { bank(scene, terrain.mat); track(scene, props, props.metal); }
