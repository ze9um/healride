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
/* 앞쪽 N칸은 순환 코스, 그 뒤는 샛길. 샛길의 s는 BR_BASE부터 시작해 순환 코스의 s와 겹치지 않는다 */
const BR_BASE = 20000, ROOM = N + 4000, arr = () => new Float64Array(ROOM);
export const PX = arr(), PZ = arr(), PY = arr(), TX = arr(), TZ = arr(), CURV = arr(), GRADE = arr();
export const branches = []; // {name, s0, s1, base, end, off, n, step, keys}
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
const loop = (s) => ((s % LENGTH) + LENGTH) % LENGTH, branchOf = (s) => (s < BR_BASE * .5 ? null : branches[Math.round(s / BR_BASE) - 1]);
/* 샛길 끝을 지나면 순환 코스로, 샛길 앞을 돌아보면 갈림목 앞으로 이어진다 */
const wrapS = (s) => { const b = branchOf(s); return !b ? loop(s) : s < b.base ? loop(b.s0 + s - b.base) : s >= b.end ? loop(b.s1 + s - b.end) : s; };
const at = (A, s) => { s = wrapS(s); const b = branchOf(s), f = b ? (s - b.base) / b.step : s / STEP, k = Math.floor(f), t = f - k, i = b ? b.off + Math.min(k, b.n - 1) : k % N, j = b ? b.off + Math.min(k + 1, b.n - 1) : (k + 1) % N; return A[i] + (A[j] - A[i]) * t; };
export { branchOf };
export { wrapS };
export const roadY = (s) => at(PY, s), grade = (s) => at(GRADE, s), curvature = (s) => at(CURV, s);
export function frame(s, o = {}) { // 위치, 접선, 오른쪽 벡터
  o.x = at(PX, s); o.z = at(PZ, s); o.y = at(PY, s); let tx = at(TX, s), tz = at(TZ, s); const l = Math.hypot(tx, tz);
  o.tx = tx / l; o.tz = tz / l; o.rx = -o.tz; o.rz = o.tx; o.grade = at(GRADE, s); o.yaw = Math.atan2(-o.tx, -o.tz); return o;
}
export function point(s, lat, o = {}) { frame(s, o); o.x += o.rx * lat; o.z += o.rz * lat; return o; }

/* ---------- 구간 가중치 ---------- */
export function sectionWeights(s, out = [0, 0, 0, 0]) {
  const b = branchOf(s = wrapS(s)); if (b) { const t = (s - b.base) / (b.end - b.base); let k = 0; while (k < b.keys.length - 2 && b.keys[k + 1][0] < t) k++; const [t0, w0] = b.keys[k], [t1, w1] = b.keys[k + 1], q = smooth(t0, t1, t); for (let i = 0; i < 4; i++) out[i] = lerp(w0[i], w1[i], q); return out; }
  const u = wrapS(s) / LENGTH, w = 0.018;
  for (let k = 0; k < 4; k++) {
    let d = Math.abs(u - (k * .25 + .125)); d = Math.min(d, 1 - d); out[k] = 1 - smooth(.125 - w, .125 + w, d);
  }
  const t = out[0] + out[1] + out[2] + out[3]; for (let k = 0; k < 4; k++) out[k] /= t; return out;
}
export const sectionIndex = (s) => { const w = sectionWeights(s); return w.indexOf(Math.max(...w)); };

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
export function nearMain(x, z, o) { // {s, lat, y} 또는 null (약 70 m 이내)
  let i = lookup(roadIdx, x, z); if (i < 0) return null;
  for (let it = 0; it < 2; it++) { const ds = (x - PX[i]) * TX[i] + (z - PZ[i]) * TZ[i], k = Math.round(ds / STEP); if (!k) break; i = (i + k + N) % N; }
  const dx = x - PX[i], dz = z - PZ[i], ds = dx * TX[i] + dz * TZ[i];
  o.lat = dx * -TZ[i] + dz * TX[i]; o.s = loop(i * STEP + ds); o.y = PY[i] + GRADE[i] * ds; return o;
}

/* ---------- 갈림길 ---------- */
// 순환 코스의 오른쪽(안쪽)으로 완만하게 갈라져 나갔다가 같은 쪽에서 다시 합쳐진다.
// 갈라지는 곳과 합쳐지는 곳은 중심선이 접하므로 좌표를 갈아타도 자전거가 튀지 않는다.
export const FORK_R = 340; const FORK_X = 116; // 벌어지는 반지름, 순환 코스를 기준으로 그리는 길이
function calm(u, R = 140) { let best = 1e9, s = u * LENGTH; for (let d = -R; d <= R; d += 10) { let k = 0; for (let e = -30; e < 120; e += 8) k = Math.max(k, Math.abs(curvature(u * LENGTH + d + e))); if (k < best - 1e-5) { best = k; s = u * LENGTH + d; } } return loop(s); }
function addBranch({ name, eng, u0, u1, k, ys, keys, mid, half = ROAD_HALF, find }) { // mid: 가운데를 지날 점들, half: 포장 반폭
  const s0 = calm(u0, find), s1 = loop(calm(u1, find) + 90), P = []; // s0에서 갈라져 s1에서 합쳐진다
  for (let x = 0; x <= FORK_X; x += 4) { const p = point(s0 + x, x * x / (2 * FORK_R)); P.push([p.x, p.z]); }
  const a = s0 / LENGTH, b = s1 / LENGTH + (s1 < s0 ? 1 : 0), A = a + 370 / LENGTH, B = b - 370 / LENGTH, m = 9;
  if (mid) P.push(...mid); else for (let i = 0; i <= m; i++) { const t = i / m, q = raw((A + (B - A) * t) % 1), f = k(t); P.push([q[0] * f, q[1] * f]); }
  for (let x = FORK_X; x >= 0; x -= 4) { const p = point(s1 - x, x * x / (2 * FORK_R)); P.push([p.x, p.z]); }
  // 구심 캣멀롬 → 등간격 → 양 끝을 뺀 가운데만 평활
  const D = [], T = [0]; for (let i = 1; i < P.length; i++) T.push(T[i - 1] + Math.sqrt(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])));
  for (let i = 0; i < P.length - 1; i++) { const g = (j) => P[clamp(j, 0, P.length - 1)], tt = (j) => (j < 0 ? T[0] - (T[1] - T[0]) : j >= P.length ? T[P.length - 1] + T[P.length - 1] - T[P.length - 2] : T[j]), e = (j) => (j < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : j >= P.length ? [2 * g(j)[0] - P[P.length - 2][0], 2 * g(j)[1] - P[P.length - 2][1]] : P[j]), c = [-1, 0, 1, 2].map((o) => e(i + o)), h = [-1, 0, 1, 2].map((o) => tt(i + o)), n = Math.max(4, Math.ceil(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) / .5));
    for (let q = 0; q < n; q++) { const t = lerp(h[1], h[2], q / n), L = (p0, p1, t0, t1) => [0, 1].map((d) => p0[d] + (p1[d] - p0[d]) * (t - t0) / (t1 - t0)), a1 = L(c[0], c[1], h[0], h[1]), a2 = L(c[1], c[2], h[1], h[2]), a3 = L(c[2], c[3], h[2], h[3]), b1 = L(a1, a2, h[0], h[2]), b2 = L(a2, a3, h[1], h[3]); D.push(L(b1, b2, h[1], h[2])); } }
  D.push(P[P.length - 1]); const even = (Q) => { const C = [0]; for (let i = 1; i < Q.length; i++) C.push(C[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const L = C[C.length - 1], n = Math.round(L / DS) + 1, o = []; let j = 0; for (let i = 0; i < n; i++) { const w = L * i / (n - 1); while (j < Q.length - 2 && C[j + 1] < w) j++; const t = (w - C[j]) / (C[j + 1] - C[j]); o.push([lerp(Q[j][0], Q[j + 1][0], t), lerp(Q[j][1], Q[j + 1][1], t)]); } return [o, L]; };
  let [Q, L] = even(D); for (let pass = 0; pass < 130; pass++) Q = Q.map((p, i) => { const e = Math.min(i, Q.length - 1 - i) * DS, w = smooth(68, 132, e) * .5; return !w ? p : [0, 1].map((d) => p[d] + w * (.5 * (Q[Math.max(0, i - 3)][d] + Q[Math.min(Q.length - 1, i + 3)][d]) - p[d])); }); [Q, L] = even(Q);
  const n = Q.length, off = branches.reduce((v, q) => q.off + q.n, N), base = BR_BASE * (branches.length + 1), step = L / (n - 1); if (off + n > ROOM) throw new Error('샛길이 너무 깁니다');
  const o = {}, yb = new Float64Array(n), w = new Float64Array(n); let Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); let j = 0; while (j < ys.length - 2 && ys[j + 1][0] < t) j++; const y0 = ys[j][1] ?? roadY(j ? s1 : s0), y1 = ys[j + 1][1] ?? roadY(s1); Y[i] = lerp(y0, y1, smooth(ys[j][0], ys[j + 1][0], t)) + .5 * Math.sin(t * 40); const e = i < n / 2 ? i * step : (n - 1 - i) * step, r = e < 220 ? nearMain(Q[i][0], Q[i][1], o) : null; w[i] = r ? 1 - smooth(9, 46, Math.abs(r.lat)) : 0; yb[i] = r ? r.y : 0; }
  for (let pass = 0; pass < 4; pass++) { for (let i = 0; i < n; i++) Y[i] = lerp(Y[i], yb[i], w[i]); const S = Y.slice(), R = 14; for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let d = -R; d <= R; d++) { v += S[clamp(i + d, 0, n - 1)]; c++; } Y[i] = v / c; } } // 갈림목에서는 순환 코스와 같은 높이
  for (let i = 0; i < n; i++) { const e = 1 - smooth(9, 16, w[i] > 0 ? Math.abs(nearMain(Q[i][0], Q[i][1], o).lat) : 99); PX[off + i] = Q[i][0]; PZ[off + i] = Q[i][1]; PY[off + i] = lerp(Y[i], yb[i], e); }
  for (let i = 0; i < n; i++) { const p = off + Math.max(0, i - 1), q = off + Math.min(n - 1, i + 1), dx = PX[q] - PX[p], dz = PZ[q] - PZ[p], l = Math.hypot(dx, dz); TX[off + i] = dx / l; TZ[off + i] = dz / l; GRADE[off + i] = (PY[q] - PY[p]) / l; }
  for (const [i, s] of [[off, s0], [off + n - 1, s1]]) { frame(s, o); TX[i] = o.tx; TZ[i] = o.tz; GRADE[i] = o.grade; }
  for (let i = 0; i < n; i++) { const p = off + Math.max(0, i - 2), q = off + Math.min(n - 1, i + 2); CURV[off + i] = (TX[p] * TZ[q] - TZ[p] * TX[q]) / ((q - p) * step); }
  const w0 = sectionWeights(s0), w1 = sectionWeights(s1); branches.push({ name, eng, half, s0, s1, base, end: base + L, off, n, step, len: L, keys: [[0, w0], ...keys, [1, w1]] });
}
addBranch({ name: '옛고개길', eng: 'Yetgogae-gil', u0: .165, u1: .425, k: (t) => .87 - .22 * Math.sin(Math.PI * t) + .026 * Math.sin(t * 15), ys: [[0, null], [.10, 52], [.38, 64], [.93, 23], [1, null]], keys: [[.08, [1, 0, 0, 0]], [.50, [1, 0, 0, 0]], [.68, [0, 1, 0, 0]], [.92, [0, 1, 0, 0]]] });
addBranch({ name: '가로수길', eng: 'Garosu-gil', u0: .845, u1: .062, k: (t) => .87 - .21 * Math.sin(Math.PI * t) + .012 * Math.sin(t * 9 + 1), ys: [[0, null], [.12, 21], [.35, 24], [.62, 18.5], [.90, 25], [1, null]], keys: [[.14, [0, 1, 0, 0]], [.80, [0, 1, 0, 0]], [.93, [1, 0, 0, 0]]] });
{ // 강변 자전거길: 하천 건너편 둔치. 하천이 순환 코스 안쪽으로 들어오기 전에 갈라져, 다시 나간 뒤에 합쳐지므로 물을 건너지 않는다
  const mid = [], put = (u, lat) => { const p = point(u * LENGTH, lat); mid.push([p.x, p.z]); }; put(.506, 46);
  for (let i = 0; i < river.length; i++) { const p = river[i]; if (p.u < .526 || p.u > .706 || i % 16) continue; const o = 21 + 2.6 * Math.sin(p.t * .011) + 1.4 * Math.sin(p.t * .027 + 1); mid.push([p.x - p.tz * o, p.z + p.tx * o]); }
  put(.724, 54); put(.742, 42);
  addBranch({ name: '강변 자전거길', eng: 'Riverside Bike Path', u0: .474, u1: .768, find: 40, half: 2.1, mid, ys: [[0, null], [.17, 10.6], [.80, 5.6], [1, null]], keys: [[.12, [0, 1, 0, 0]], [.22, [0, 0, 1, 0]], [.84, [0, 0, 1, 0]], [.95, [0, 0, 0, 1]]] });
}
/* 포장 반폭. 자전거길은 갈림목을 벗어난 뒤에 좁아진다 */
export function halfAt(s) { const b = branchOf(wrapS(s)); if (!b || b.half === ROAD_HALF) return ROAD_HALF; const e = Math.min(s - b.base, b.end - s); return lerp(ROAD_HALF, b.half, smooth(150, 230, e)); }
/* 폭이 다른 길의 횡거리를 2차로 도로의 횡거리로 옮긴다. 노견과 풀밭 규칙을 함께 쓰기 위해서다 */
export function canon(s, lat) { const h = halfAt(s); if (h === ROAD_HALF) return lat; const a = Math.abs(lat); return Math.sign(lat) * (a < h ? a * ROAD_HALF / h : a + ROAD_HALF - h); }
const brEnd = branches[branches.length - 1].off + branches[branches.length - 1].n - N, brIdx = raster((i) => PX[N + i], (i) => PZ[N + i], brEnd, 72);
export function nearBranch(x, z, o) {
  let i = lookup(brIdx, x, z); if (i < 0) return null; i += N; let b = branches[0]; for (const q of branches) if (i >= q.off) b = q; const lo = b.off, hi = b.off + b.n - 1;
  for (let it = 0; it < 2; it++) { const ds = (x - PX[i]) * TX[i] + (z - PZ[i]) * TZ[i], k = Math.round(ds / b.step); if (!k) break; i = clamp(i + k, lo, hi); }
  const dx = x - PX[i], dz = z - PZ[i], ds = dx * TX[i] + dz * TZ[i]; if ((i === lo && ds < -1.5) || (i === hi && ds > 1.5)) return null; // 끝을 지난 곳은 순환 코스가 맡는다
  o.lat = dx * -TZ[i] + dz * TX[i]; o.s = clamp(b.base + (i - lo) * b.step + ds, b.base, b.end - 1e-3); o.y = PY[i] + GRADE[i] * ds; o.b = b; return o;
}
const _nb = {};
export function nearRoad(x, z, o) { const a = nearMain(x, z, o), b = nearBranch(x, z, _nb); if (b && (!a || Math.abs(b.lat) < Math.abs(a.lat))) { o.lat = b.lat; o.s = b.s; o.y = b.y; return o; } return a; }
export function nearRiver(x, z, o) {
  const i = lookup(rivIdx, x, z); if (i < 0) return null;
  const p = river[i], dx = x - p.x, dz = z - p.z; let d = dx * -p.tz + dz * p.tx;
  if (i === 0 || i === river.length - 1) d = Math.sign(d) * Math.hypot(dx, dz);
  o.d = d; o.y = p.y; o.i = i; return o;
}

/* ---------- 넓은 영역 필드 (16 m 격자): 기준 표고, 도로까지 부호 거리, 구간 가중치 ---------- */
const M = 200, bx = [], bz = [], by = [], bw = [], btx = [], btz = [], BS = LENGTH / M;
const bAll = (s) => { const f = frame(s); bx.push(f.x); bz.push(f.z); by.push(f.y); btx.push(f.tx); btz.push(f.tz); bw.push(sectionWeights(s, [0, 0, 0, 0])); };
for (let i = 0; i < M; i++) { const f = frame(i * BS); bx.push(f.x); bz.push(f.z); by.push(f.y); btx.push(f.tx); btz.push(f.tz); bw.push(sectionWeights(i * BS, [0, 0, 0, 0])); }
for (const b of branches) for (let s = b.base + 60; s < b.end - 60; s += BS) bAll(s);
const MA = bx.length;
function brute(x, z, o) {
  let W = 0, E = 0, w0 = 0, w1 = 0, w2 = 0, w3 = 0, best = 1e18, bi = 0, bm = 1e18, mi = 0; // 부호(안쪽·바깥쪽)는 순환 코스만 보고 정한다
  for (let i = 0; i < MA; i++) {
    const dx = x - bx[i], dz = z - bz[i], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = i; } if (i < M && d2 < bm) { bm = d2; mi = i; }
    const q = 1 / (d2 + 1200), w = q * q; W += w; E += w * by[i]; const b = bw[i]; w0 += w * b[0]; w1 += w * b[1]; w2 += w * b[2]; w3 += w * b[3];
  }
  const dx = x - bx[bi], dz = z - bz[bi], ds = dx * btx[bi] + dz * btz[bi], sg = (x - bx[mi]) * -btz[mi] + (z - bz[mi]) * btx[mi] > 0 ? 1 : -1;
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
const F_ = {}, R_ = {}, B_ = {}, V_ = {}, D_ = {}, Q_ = {}; let railIdx = null;
const HP = [ // [왼쪽 시작거리, 오른쪽 시작거리, 높이, 폭]
  [9, 9, 130, 300], [200, 200, 250, 420], [12, 104, 200, 340], [105, 105, 190, 400]];
export const mask = { forest: 0, paddy: 0, rock: 0, gravel: 0, road: 1e9, rail: 1e9, river: 1e9, lat: 0, s: 0, wy: 0 };
/* 원경: 구례 분지를 둘러싼 실제 산줄기의 표고 (scripts/bake_dem.py) */
const DM = { n: 0, H: null, half: 16000, floor: 38 };
export async function loadDem(url) { const im = new Image(); im.src = url; await im.decode(); const n = im.width, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, n, n).data; DM.H = new Float32Array(n * n); for (let i = 0; i < n * n; i++) DM.H[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 20 - 100; DM.n = n; }
export function dem(x, z) { // 3차 B-스플라인으로 이어 격자 각이 보이지 않게 한다
  const n = DM.n; if (!n) return 0; const u = clamp((x / DM.half + 1) * .5) * (n - 1), v = clamp((z / DM.half + 1) * .5) * (n - 1), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, W = (t) => [(1 - t) ** 3 / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6], wx = W(a), wz = W(b); let h = 0;
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += wx[p] * wz[q] * DM.H[Math.min(n - 1, Math.max(0, j + q - 1)) * n + Math.min(n - 1, Math.max(0, i + p - 1))]; return Math.max(0, h - DM.floor); }
const NR = { a: 1e9, b: 1e9 };
export function height(x, z) {
  const f = field(x, z, F_), r1 = nearMain(x, z, R_), r2 = nearBranch(x, z, B_), v = nearRiver(x, z, V_);
  const d1 = r1 ? Math.abs(r1.lat) : 1e9, d2 = r2 ? Math.abs(canon(r2.s, r2.lat)) : 1e9, r = d2 < d1 ? r2 : r1, d = r ? Math.min(d1, d2) : Math.abs(f.d), lat = r === r1 && r1 ? r1.lat : (r1 ? r1.lat : f.d) < 0 ? -d : d, both = r1 && r2, ws = [f.w0, f.w1, f.w2, f.w3]; NR.a = d1; NR.b = d2;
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
    let ry = r.y; if (both) { const q1 = 1 / (d1 * d1 + .5) ** 2, q2 = 1 / (d2 * d2 + .5) ** 2; ry = (r1.y * q1 + r2.y * q2) / (q1 + q2); }
    const base = ry - .3, bridge = bridgeAt(r.s);
    const w = 7 + 9 * (1 - f.w0) , t = smooth(5.6, 5.6 + w, d); let nr = lerp(base, h, t);
    if (d < 5.05) nr = r.y - .95; else if (d < 5.6) nr = Math.min(nr, base); if (both) { const o = r === r1 ? r2 : r1, e = Math.max(d1, d2); if (e < 5) nr = Math.min(nr, o.y - .95); else if (e < 5.6) nr = Math.min(nr, o.y - .3); }
    if (bridge > 0) h = Math.min(lerp(nr, Math.min(h, r.y - 1.6), bridge), nr); else h = nr;
    if (d < 7) { forest = 0; paddy = 0; }
    mask.s = r.s;
  }
  const q = railIdx && nearRail(x, z, Q_); mask.rail = 1e9;
  if (q && !q.end) { const a = Math.abs(q.lat), toe = RAIL_TOP + .6 + Math.max(0, q.y - .55 - h) * 1.5; mask.rail = a - toe; if (mask.road > 9) h = Math.min(h, q.y - .75 + Math.max(0, a - 5) * .8); if (a < toe + 5) forest = 0; if (a < toe + 1.2) paddy = 0; }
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
/* ---------- 배수로 ---------- */
// 길섶의 콘크리트 U형 측구. 길마다 도로 띠의 줄 단위로 0 없음, 1 열림, 2 덮개(집·논으로 들어가는 자리)를 적어 둔다. 값은 road.js가 채운다
export const ditches = new Map(), DITCH = { a: 4.36, b: 4.98, wall: .1, deep: .42 };
export function ditchAt(s, lat) { const w = wrapS(s), b = branchOf(w), D = ditches.get(b ? b.base : 0); if (!D) return 0; return D[lat < 0 ? 0 : 1][Math.round((w - (b ? b.base : 0)) / D.step)] || 0; }
export const STOPS = [[.79, '솔재마을'], [.93, '느티나무골'], [.36, '들말']], stopAt = (u) => { let s = u * LENGTH; for (let t = 0; t < 40 && (Math.abs(CURV[Math.round(s / STEP) % N]) > .006 || onBridge(s, 20)); t++) s += 6; return s; };
/* 도로 띠의 노견 높이 (지형보다 위에 있을 때 식생이 앉을 면) */
export function stripDrop(d) { return d < 3.62 ? -.018 * d : d < 4.3 ? lerp(-.065, -.12, (d - 3.62) / .68) : d < 5.6 ? lerp(-.12, -.29, (d - 4.3) / 1.3) : lerp(-.29, -1.1, (d - 5.6) / 1.6); }
export function ground(x, z) { let h = height(x, z); if (NR.a < 7.2) h = Math.max(h, R_.y + stripDrop(NR.a)); if (NR.b < 7.2) h = Math.max(h, B_.y + stripDrop(NR.b)); if (mask.rail < 0 && mask.road > 5.3 && !Q_.end) { const a = Math.abs(Q_.lat); h = Math.max(h, Q_.y - .55 - Math.max(0, a - RAIL_TOP) / 1.5); } return h; }
/* 철길 둑이나 자갈 위인지. 바로 앞에서 height를 부른 지점을 본다 */
export const onRail = (r = 0) => mask.rail < r; export const onBallast = () => mask.rail < 0 && Math.abs(Q_.lat) < RAIL_TOP;
/* 포장면 높이: 갈림목에서는 순환 코스의 면을 그대로 쓰고 바깥쪽으로 갈수록 샛길의 면으로 넘어간다 */
const _s1 = {}, _s2 = {};
export function surface(x, z) { const a = nearMain(x, z, _s1), b = nearBranch(x, z, _s2), la = a ? Math.abs(a.lat) : 1e9; if (a && (la <= ROAD_HALF || !b || Math.abs(b.lat) > la)) return a.y + stripDrop(la); const own = b.y + stripDrop(Math.abs(canon(b.s, b.lat))); return la < 9 ? lerp(a.y + stripDrop(ROAD_HALF), own, smooth(ROAD_HALF, 9, la)) : own; }

/* ---------- 철길 ---------- */
// 코스 안쪽 산의 터널에서 나와 도로 위를 건너고(굴다리), 왼쪽 논 너머를 도로와 나란히 달리다가 바깥쪽 산으로 들어간다.
const RS = 4; export const RAIL_TOP = 3.4, CULV = { half: 4.75, ceil: 4.9, slab: .65, len: 5.7 }; // 노반 반폭, 굴다리 안쪽 반폭·높이·상판 두께·반길이
export const rail = [], railX = []; // {x,z,y,tx,tz,s}, 도로와 만나는 곳 {s, i, yaw}
export function nearRail(x, z, o) { if (!railIdx) return null; const i = lookup(railIdx, x, z); if (i < 0) return null; const p = rail[i], dx = x - p.x, dz = z - p.z, ds = dx * p.tx + dz * p.tz; o.lat = dx * -p.tz + dz * p.tx; o.i = i; o.s = p.s + ds; const q = rail[clamp(i + Math.sign(ds), 0, rail.length - 1)]; o.y = lerp(p.y, q.y, Math.min(1, Math.abs(ds) / RS)); o.end = (i === 0 && ds < -12) || (i === rail.length - 1 && ds > 12); return o; }
{
  const P = [[.3215, 190], [.3215, 90], [.322, 0], [.3225, -55], [.330, -118], [.345, -150], [.365, -152], [.385, -150], [.405, -165], [.425, -215], [.445, -320], [.462, -470]].map(([u, l]) => { const p = point(u * LENGTH, l); return [p.x, p.z]; });
  let Q = []; const e = (j) => P[clamp(j, 0, P.length - 1)]; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 40; k++) { const t = k / 40, [a, b, c, d] = [e(i - 1), e(i), e(i + 1), e(i + 2)]; Q.push([0, 1].map((n) => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t))); } Q.push(P[P.length - 1]);
  const even = (Q) => { const C = [0]; for (let i = 1; i < Q.length; i++) C.push(C[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const L = C[C.length - 1], n = Math.round(L / RS), o = []; let j = 0; for (let i = 0; i <= n; i++) { const w = L * i / n; while (j < Q.length - 2 && C[j + 1] < w) j++; const t = (w - C[j]) / (C[j + 1] - C[j] || 1); o.push([lerp(Q[j][0], Q[j + 1][0], t), lerp(Q[j][1], Q[j + 1][1], t)]); } return o; };
  Q = even(Q); for (let k = 0; k < 160; k++) Q = Q.map((p, i) => (i && i < Q.length - 1 ? [0, 1].map((n) => .5 * p[n] + .25 * (Q[i - 1][n] + Q[i + 1][n])) : p)); Q = even(Q);
  const n = Q.length, o = {}, g = []; const tan = (i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (let i = 0; i < n; i++) g.push(height(Q[i][0], Q[i][1]));
  const X = []; for (let i = 1; i < n; i++) { const a = nearMain(Q[i - 1][0], Q[i - 1][1], {}), b = nearMain(Q[i][0], Q[i][1], o); if (a && b && a.lat * b.lat < 0 && Math.abs(a.lat) < 6) X.push([i, b.s, b.y]); }
  // 노반 높이: 도로 위에서는 굴다리 높이를 지키고 그 사이는 완만하게 잇는다
  const up = CULV.ceil + CULV.slab + 1.05, Y = Q.map((_, i) => { let k = 0; while (k < X.length && X[k][0] <= i) k++; const a = X[k - 1], b = X[k]; return (!a ? b[2] : !b ? a[2] : lerp(a[2], b[2], smooth(a[0], b[0], i))) + up; });
  let lo = 0, hi = n - 1; for (let i = X[0][0] - 12; i > 0; i--) if (g[i] > Y[i] + 8.5) { lo = i; break; } for (let i = X[X.length - 1][0] + 30; i < n; i++) if (g[i] > Y[i] + 7.5) { hi = i; break; }
  for (let i = lo; i <= hi; i++) { const [tx, tz] = tan(i); rail.push({ x: Q[i][0], z: Q[i][1], y: Y[i], tx, tz, s: (i - lo) * RS, g: g[i] }); }
  for (const [i, s] of X) { const f = frame(s, {}); railX.push({ s, i: i - lo, yaw: f.yaw, x: f.x, z: f.z, y: f.y, sin: Math.abs(f.tx * rail[i - lo].tz - f.tz * rail[i - lo].tx) }); }
  railIdx = raster((i) => rail[i].x, (i) => rail[i].z, rail.length, 40);
}
/* 굴다리 안쪽이면 1 */
export const underRail = (s, m = 0) => railX.some((c) => Math.abs(s - c.s) < CULV.len + m);
