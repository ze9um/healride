// 순환 코스: 도로 중심선 / 표고 / 구간 / 하천, 그리고 지형 높이 함수
import { snoise, fbm, ridged, clamp, lerp, smooth, hash2 } from '../core/noise.js';

export const ROAD_HALF = 3.6;      // 포장 반폭 (차로 3.0 m x 2 + 길어깨)
export const DS = 2;
export const SECTIONS = ['숲길', '들녘', '강변', '마을'];
export const WORLD = 4096;

/* ---------- 중심선 ---------- */
// 극좌표 + 여러 주기의 굽이. 진행 방향의 오른쪽이 코스 안쪽이다.
const TAU = Math.PI * 2;
function raw(u) {
  const th = u * TAU;
  const forest = bump(u, 0.0, 0.25), valley = bump(u, 0.25, 0.5), river = bump(u, 0.5, 0.75), vill = bump(u, 0.75, 1);
  const r = 940 + 150 * Math.sin(2 * th + 0.6) + 95 * Math.sin(3 * th + 2.1) + 44 * Math.sin(5 * th + 1)
    + forest * (40 * Math.sin(15 * th) + 13 * Math.sin(27 * th + 1)) + valley * 26 * Math.sin(11 * th + 0.5)
    + river * (27 * Math.sin(13 * th + 1.2)) + vill * (30 * Math.sin(14 * th + 0.4));
  return [Math.sin(th) * r, -Math.cos(th) * r];
}
function bump(u, a, b) { return smooth(a - 0.01, a + 0.04, u) * (1 - smooth(b - 0.04, b + 0.01, u)); }

const fine = []; let acc = 0; const FN = 24000; let prev = raw(0);
fine.push([0, prev[0], prev[1]]);
for (let i = 1; i <= FN; i++) { const p = raw(i / FN); acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]); fine.push([acc, p[0], p[1]]); prev = p; }
export const LENGTH = acc;
export const N = Math.round(LENGTH / DS);
export const STEP = LENGTH / N;
export const PX = new Float64Array(N), PZ = new Float64Array(N), PY = new Float64Array(N);
export const TX = new Float64Array(N), TZ = new Float64Array(N), CURV = new Float64Array(N), GRADE = new Float64Array(N);
{
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * STEP; while (fine[j + 1][0] < s) j++;
    const a = fine[j], b = fine[j + 1], t = (s - a[0]) / (b[0] - a[0]);
    PX[i] = lerp(a[1], b[1], t); PZ[i] = lerp(a[2], b[2], t);
  }
  // 표고: 구간별 기준점 + 잔굴곡, 순환 가우시안 평활
  const key = [[0, 22], [.05, 25], [.09, 37], [.135, 51], [.165, 53], [.21, 38], [.25, 25], [.29, 19], [.33, 23], [.375, 30], [.42, 21], [.46, 15.5], [.5, 14], [.545, 11], [.585, 13.5], [.63, 9], [.665, 11], [.705, 7.5], [.75, 7.5], [.79, 13], [.835, 23], [.875, 19], [.92, 27], [.96, 21.5], [1, 22]];
  const tmp = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const u = i / N; let k = 0; while (key[k + 1][0] < u) k++;
    tmp[i] = lerp(key[k][1], key[k + 1][1], (u - key[k][0]) / (key[k + 1][0] - key[k][0])) + 1.1 * Math.sin(u * TAU * 23) + .5 * Math.sin(u * TAU * 41);
  }
  for (let pass = 0; pass < 3; pass++) {
    const R = 24, src = pass ? PY.slice() : tmp; let sum = 0;
    for (let k = -R; k <= R; k++) sum += src[(k + N) % N];
    for (let i = 0; i < N; i++) { PY[i] = sum / (2 * R + 1); sum += src[(i + R + 1) % N] - src[(i - R + N) % N]; }
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N, dx = PX[b] - PX[a], dz = PZ[b] - PZ[a], l = Math.hypot(dx, dz);
    TX[i] = dx / l; TZ[i] = dz / l; GRADE[i] = (PY[b] - PY[a]) / (2 * STEP);
  }
  for (let i = 0; i < N; i++) { // +면 오른쪽으로 굽음
    const a = (i - 2 + N) % N, b = (i + 2) % N; CURV[i] = (TX[a] * TZ[b] - TZ[a] * TX[b]) / (4 * STEP);
  }
}
const wrapS = (s) => ((s % LENGTH) + LENGTH) % LENGTH;
const at = (A, s) => { const f = wrapS(s) / STEP, i = Math.floor(f) % N, t = f - Math.floor(f); return A[i] + (A[(i + 1) % N] - A[i]) * t; };
export { wrapS };
export const roadY = (s) => at(PY, s), grade = (s) => at(GRADE, s), curvature = (s) => at(CURV, s);
export function frame(s, o = {}) { // 위치, 접선, 오른쪽 벡터
  o.x = at(PX, s); o.z = at(PZ, s); o.y = at(PY, s); let tx = at(TX, s), tz = at(TZ, s); const l = Math.hypot(tx, tz);
  o.tx = tx / l; o.tz = tz / l; o.rx = -o.tz; o.rz = o.tx; o.grade = at(GRADE, s); o.yaw = Math.atan2(-o.tx, -o.tz); return o;
}
export function point(s, lat, o = {}) { frame(s, o); o.x += o.rx * lat; o.z += o.rz * lat; return o; }

/* ---------- 구간 가중치 ---------- */
export function sectionWeights(s, out = [0, 0, 0, 0]) {
  const u = wrapS(s) / LENGTH, w = 0.018;
  for (let k = 0; k < 4; k++) {
    let d = Math.abs(u - (k * .25 + .125)); d = Math.min(d, 1 - d); out[k] = 1 - smooth(.125 - w, .125 + w, d);
  }
  const t = out[0] + out[1] + out[2] + out[3]; for (let k = 0; k < 4; k++) out[k] /= t; return out;
}
export const sectionIndex = (s) => Math.floor(wrapS(s) / LENGTH * 4) % 4;

/* ---------- 하천 ---------- */
export const RIVER_W = 10.5; // 수면 반폭
const riverKeys = [[.40, -1080], [.425, -760], [.462, -420], [.492, -170], [.5035, -48], [.5115, 14], [.52, 38], [.545, 33], [.575, 36], [.605, 31], [.635, 37], [.665, 32], [.695, 35], [.716, 40], [.7265, 16], [.7345, -46], [.747, -170], [.775, -420], [.81, -760], [.84, -1080]];
export const river = []; // {x,z,y,t}
{
  const pts = riverKeys.map(([u, lat]) => { const p = point(u * LENGTH, lat); return [p.x, p.z, u]; });
  const cr = (a, b, c, d, t) => .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  let last = null, dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4);
    for (let k = 0; k < n; k++) {
      const t = k / n, x = cr(a[0], b[0], c[0], d[0], t), z = cr(a[1], b[1], c[1], d[1], t), u = lerp(b[2], c[2], t);
      if (last) dist += Math.hypot(x - last.x, z - last.z);
      last = { x, z, u, t: dist }; river.push(last);
    }
  }
  // 수위: 상류 → 하류로 단조 감소, 도로보다 4~7 m 아래
  for (const p of river) p.y = p.u < .507 ? 8.6 + Math.max(0, (.507 - p.u)) * 260 : p.u < .73 ? lerp(8.6, 2.4, (p.u - .507) / .223) : 2.4 - (p.u - .73) * 26;
  for (let i = 0; i < river.length; i++) { const a = river[Math.max(0, i - 1)], b = river[Math.min(river.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); river[i].tx = (b.x - a.x) / l; river[i].tz = (b.z - a.z) / l; }
}

/* ---------- 최근접 래스터 ---------- */
const CELL = 4, GN = WORLD / CELL, HALF = WORLD / 2;
function raster(xs, zs, n, R) {
  const idx = new Int16Array(GN * GN).fill(-1), dd = new Float32Array(GN * GN).fill(1e9), r = Math.ceil(R / CELL);
  for (let i = 0; i < n; i++) {
    const cx = Math.floor((xs(i) + HALF) / CELL), cz = Math.floor((zs(i) + HALF) / CELL);
    for (let z = Math.max(0, cz - r); z <= Math.min(GN - 1, cz + r); z++) for (let x = Math.max(0, cx - r); x <= Math.min(GN - 1, cx + r); x++) {
      const dx = (x + .5) * CELL - HALF - xs(i), dz = (z + .5) * CELL - HALF - zs(i), d = dx * dx + dz * dz, k = z * GN + x;
      if (d < dd[k]) { dd[k] = d; idx[k] = i; }
    }
  }
  return idx;
}
const roadIdx = raster((i) => PX[i], (i) => PZ[i], N, 72);
const rivIdx = raster((i) => river[i].x, (i) => river[i].z, river.length, 84);
const lookup = (A, x, z) => { const cx = Math.floor((x + HALF) / CELL), cz = Math.floor((z + HALF) / CELL); return cx < 0 || cz < 0 || cx >= GN || cz >= GN ? -1 : A[cz * GN + cx]; };
export function nearRoad(x, z, o) { // {s, lat} 또는 null (약 70 m 이내)
  let i = lookup(roadIdx, x, z); if (i < 0) return null;
  for (let it = 0; it < 2; it++) { const ds = (x - PX[i]) * TX[i] + (z - PZ[i]) * TZ[i], k = Math.round(ds / STEP); if (!k) break; i = (i + k + N) % N; }
  const dx = x - PX[i], dz = z - PZ[i], ds = dx * TX[i] + dz * TZ[i];
  o.lat = dx * -TZ[i] + dz * TX[i]; o.s = wrapS(i * STEP + ds); o.y = PY[i] + GRADE[i] * ds; return o;
}
export function nearRiver(x, z, o) {
  const i = lookup(rivIdx, x, z); if (i < 0) return null;
  const p = river[i], dx = x - p.x, dz = z - p.z; let d = dx * -p.tz + dz * p.tx;
  if (i === 0 || i === river.length - 1) d = Math.sign(d) * Math.hypot(dx, dz);
  o.d = d; o.y = p.y; o.i = i; return o;
}

/* ---------- 넓은 영역 필드 (16 m 격자): 기준 표고, 도로까지 부호 거리, 구간 가중치 ---------- */
const M = 200, bx = [], bz = [], by = [], bw = [], btx = [], btz = [], BS = LENGTH / M;
for (let i = 0; i < M; i++) { const f = frame(i * BS); bx.push(f.x); bz.push(f.z); by.push(f.y); btx.push(f.tx); btz.push(f.tz); bw.push(sectionWeights(i * BS, [0, 0, 0, 0])); }
function brute(x, z, o) {
  let W = 0, E = 0, w0 = 0, w1 = 0, w2 = 0, w3 = 0, best = 1e18, bi = 0;
  for (let i = 0; i < M; i++) {
    const dx = x - bx[i], dz = z - bz[i], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = i; }
    const q = 1 / (d2 + 1200), w = q * q; W += w; E += w * by[i]; const b = bw[i]; w0 += w * b[0]; w1 += w * b[1]; w2 += w * b[2]; w3 += w * b[3];
  }
  const dx = x - bx[bi], dz = z - bz[bi], ds = dx * btx[bi] + dz * btz[bi], sg = dx * -btz[bi] + dz * btx[bi] > 0 ? 1 : -1;
  o.e = E / W; o.d = sg * Math.sqrt(Math.max(0, best - Math.min(ds * ds, BS * BS * .25))); o.w0 = w0 / W; o.w1 = w1 / W; o.w2 = w2 / W; o.w3 = w3 / W; return o;
}
const FC = 16, FNN = WORLD / FC + 1, FA = new Float32Array(FNN * FNN * 6);
{ const o = {}; let k = 0; for (let j = 0; j < FNN; j++) for (let i = 0; i < FNN; i++) { brute(i * FC - HALF, j * FC - HALF, o); FA[k++] = o.e; FA[k++] = o.d; FA[k++] = o.w0; FA[k++] = o.w1; FA[k++] = o.w2; FA[k++] = o.w3; } }
export function field(x, z, o) {
  const fx = (x + HALF) / FC, fz = (z + HALF) / FC, i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= FNN - 1 || j >= FNN - 1) return brute(x, z, o);
  const u = fx - i, v = fz - j, a = (j * FNN + i) * 6, b = a + 6, c = a + FNN * 6, d = c + 6, wa = (1 - u) * (1 - v), wb = u * (1 - v), wc = (1 - u) * v, wd = u * v;
  const g = (k) => FA[a + k] * wa + FA[b + k] * wb + FA[c + k] * wc + FA[d + k] * wd;
  o.e = g(0); o.d = g(1); o.w0 = g(2); o.w1 = g(3); o.w2 = g(4); o.w3 = g(5); return o;
}

/* ---------- 논 ---------- */
export const PAD = { a: 0.42, w: 46, h: 27 }; PAD.c = Math.cos(PAD.a); PAD.s = Math.sin(PAD.a);
const _pf = {}, _pr = {}, _pv = {}, padCache = new Map();
function paddyCell(cx, cz) { // 셀 중심에서 논 여부와 높이를 정한다
  const key = cx * 4096 + cz; let c = padCache.get(key); if (c !== undefined) return c;
  const gx = (cx + .5) * PAD.w, gz = (cz + .5) * PAD.h, x = gx * PAD.c - gz * PAD.s, z = gx * PAD.s + gz * PAD.c;
  field(x, z, _pf); const d = Math.abs(_pf.d), w = _pf.w1 + _pf.w3 * .55 + (_pf.d > 0 ? _pf.w2 * .75 : 0);
  const far = _pf.w1 * 190 + _pf.w3 * 95 + _pf.w2 * 100; let ok = w > .5 && d < far && d > 24;
  const rv = nearRiver(x, z, _pv); if (rv && Math.abs(rv.d) < 38) ok = false;
  if (_pf.w0 > .14 || (_pf.d < 0 && _pf.w2 > .3)) ok = false; if (ok && _pf.w3 > .4 && hash2(cx, cz) < .45) ok = false;
  c = ok ? { h: Math.round((_pf.e - 1.25 + clamp((d - 30) / 160) * 2.2) / .35) * .35, r: hash2(cx * 3 + 1, cz * 7 + 5) } : null;
  if (rv && c) c.h = Math.max(c.h, rv.y + 1.6); padCache.set(key, c); return c;
}
export function paddyAt(x, z, o) {
  const gx = x * PAD.c + z * PAD.s, gz = -x * PAD.s + z * PAD.c, cx = Math.floor(gx / PAD.w), cz = Math.floor(gz / PAD.h), c = paddyCell(cx, cz);
  if (!c) return null; const u = gx - cx * PAD.w, v = gz - cz * PAD.h; o.h = c.h; o.r = c.r; o.edge = Math.min(u, PAD.w - u, v, PAD.h - v); o.v = v; return o;
}

/* ---------- 지형 높이 ---------- */
const F_ = {}, R_ = {}, V_ = {}, D_ = {};
const HP = [ // [왼쪽 시작거리, 오른쪽 시작거리, 높이, 폭]
  [9, 9, 130, 300], [200, 200, 250, 420], [12, 104, 200, 340], [105, 105, 190, 400]];
export const mask = { forest: 0, paddy: 0, rock: 0, gravel: 0, road: 1e9, river: 1e9, lat: 0, s: 0, wy: 0 };
/* 원경: 구례 분지를 둘러싼 실제 산줄기의 표고 (scripts/bake_dem.py) */
const DM = { n: 0, H: null, half: 16000, floor: 38 };
export async function loadDem(url) { const im = new Image(); im.src = url; await im.decode(); const n = im.width, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, n, n).data; DM.H = new Float32Array(n * n); for (let i = 0; i < n * n; i++) DM.H[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 20 - 100; DM.n = n; }
export function dem(x, z) { // 3차 B-스플라인으로 이어 격자 각이 보이지 않게 한다
  const n = DM.n; if (!n) return 0; const u = clamp((x / DM.half + 1) * .5) * (n - 1), v = clamp((z / DM.half + 1) * .5) * (n - 1), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, W = (t) => [(1 - t) ** 3 / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6], wx = W(a), wz = W(b); let h = 0;
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += wx[p] * wz[q] * DM.H[Math.min(n - 1, Math.max(0, j + q - 1)) * n + Math.min(n - 1, Math.max(0, i + p - 1))]; return Math.max(0, h - DM.floor); }
export function height(x, z) {
  const f = field(x, z, F_), r = nearRoad(x, z, R_), v = nearRiver(x, z, V_);
  const lat = r ? r.lat : f.d, d = Math.abs(lat), ws = [f.w0, f.w1, f.w2, f.w3];
  const wx = snoise(x * .0011 + 3, z * .0011) * 130, wz = snoise(x * .0011, z * .0011 + 7) * 130;
  const rg = ridged((x + wx) * .00082 + 5, (z + wz) * .00082 + 2, 5);
  const jitter = snoise(x * .012, z * .012) * 10; let hills = 0, fm = 0;
  for (let k = 0; k < 4; k++) {
    if (ws[k] < .004) continue; const p = HP[k], D0 = lat < 0 ? p[0] : p[1], q = Math.max(0, d - D0 - (D0 > 50 ? jitter * 1.6 : 0));
    const foot = D0 < 20 ? 9 * (1 - Math.exp(-q / 16)) * (.55 + .45 * snoise(x * .006 + 9, z * .006)) : 0;
    hills += ws[k] * (foot + p[2] * (1 - Math.exp(-q / p[3])) * (1 - Math.exp(-q / 60)) * (.16 + 1.05 * rg)); fm += ws[k] * smooth(-3, 6, d - D0 - (D0 > 50 ? jitter * 1.6 : jitter * .25));
  }
  const rr = Math.hypot(x, z), far = smooth(1350, 2700, rr); let up = 0; if (far > 0) { up = dem(x, z); hills = lerp(hills, up, far); fm = lerp(fm, smooth(10, 34, up), far); }
  if (hills > 6 && far < 1) hills += (1 - far) * smooth(6, 70, hills) * ((ridged(x * .0023 + 1.7, z * .0023 + 8, 3) - .42) * 74 + snoise(x * .017, z * .017) * 3.2 + snoise(x * .06, z * .06) * 1.5);
  let h = f.e - .3 + hills + (fbm(x * .013, z * .013, 3) * 2.1 + snoise(x * .07, z * .07) * .14) * smooth(6, 40, d);
  let forest = fm, paddy = 0, gravel = 0, rock = 0;
  const p = paddyAt(x, z, D_);
  if (p && d > 15) { h = lerp(f.e - 1.0 + clamp((d - 30) / 160) * 2.2, p.h, smooth(.2, 2.8, p.edge)); paddy = 1; forest = 0; }
  if (v) { // 하천 단면: 바닥 → 자갈밭 → 제방
    const ad = Math.abs(v.d + snoise(x * .02, z * .02) * 1.6), W = RIVER_W, bar = 5 + 4 * snoise(x * .009 + 4, z * .009);
    const bed = v.y - 1.15 + smooth(W - 6, W + .5, ad) * 1.25 + smooth(W, W + bar, ad) * .55 + Math.max(0, ad - W - bar) * .42 + Math.max(0, ad - 48) * .5;
    if (bed < h) { h = lerp(bed, h, smooth(-1.5, 0, bed - h) * .5); }
    const on = 1 - smooth(W + bar - 1, W + bar + 2.5, ad); gravel = on; if (ad < W + bar + 5) { forest = 0; paddy = 0; } mask.river = ad;
    if (ad > W + bar + 1 && ad < W + bar + 9 && f.w2 > .5) forest *= .2;
  } else mask.river = 1e9;
  if (r) {
    const base = r.y - .3, bridge = bridgeAt(r.s);
    const w = 7 + 9 * (1 - f.w0) , t = smooth(5.6, 5.6 + w, d); let nr = lerp(base, h, t);
    if (d < 5) nr = r.y - .95; else if (d < 5.6) nr = Math.min(nr, base);
    if (bridge > 0) h = Math.min(lerp(nr, Math.min(h, r.y - 1.6), bridge), nr); else h = nr;
    if (d < 7) { forest = 0; paddy = 0; }
    mask.s = r.s;
  }
  mask.forest = clamp(forest); mask.paddy = paddy; mask.gravel = gravel; mask.rock = rock; mask.road = d; mask.lat = lat; mask.wy = v ? v.y : -1e9; mask.w = ws; return h;
}

/* ---------- 다리 구간 ---------- */
export const bridges = [];
{
  let cur = null;
  for (let i = 0; i < N; i++) { const v = nearRiver(PX[i], PZ[i], V_), on = v && Math.abs(v.d) < RIVER_W + 7; if (on && !cur) cur = [i * STEP]; if (!on && cur) { cur.push(i * STEP); bridges.push(cur); cur = null; } }
}
export function bridgeAt(s) { for (const [a, b] of bridges) if (s > a - 4 && s < b + 4) return smooth(a - 4, a + 3, s) * (1 - smooth(b - 3, b + 4, s)); return 0; }
export const onBridge = (s, m = 0) => bridges.some(([a, b]) => s > a - m && s < b + m);
/* 도로 띠의 노견 높이 (지형보다 위에 있을 때 식생이 앉을 면) */
export function stripDrop(d) { return d < 3.62 ? -.018 * d : d < 4.3 ? lerp(-.065, -.12, (d - 3.62) / .68) : d < 5.6 ? lerp(-.12, -.29, (d - 4.3) / 1.3) : lerp(-.29, -1.1, (d - 5.6) / 1.6); }
export function ground(x, z) { const h = height(x, z); if (mask.road < 7.2) { const y = R_.y + stripDrop(mask.road); return Math.max(h, y); } return h; }
