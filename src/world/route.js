// 순환 코스: 도로 중심선 / 표고 / 구간 / 하천, 그리고 지형 높이 함수
import { snoise, fbm, ridged, clamp, lerp, smooth, hash2 } from '../core/noise.js';

export const ROAD_HALF = 3.6;      // 포장 반폭 (차로 3.0 m x 2 + 길어깨)
export const DS = 2;
export const SECTIONS = ['숲길', '들녘', '강변', '마을'];
export const WORLD = 4096;

/* ---------- 중심선 ---------- */
// 8자 코스. (0,0)에서 길이 위아래로 엇갈리고, 동쪽 고리는 시계 방향, 서쪽 고리는 반시계 방향으로 돈다.
const TAU = Math.PI * 2;
const KNOT = [[0, 0], [330, -250], [640, -470], [900, -700], [1230, -790], [1500, -640], [1640, -380], [1560, -150], [1290, -90], [1190, 30], [1330, 140], [1560, 170], [1650, 310], [1520, 440], [1270, 420], [1130, 540], [960, 690], [700, 640], [480, 430], [250, 220], [0, 0], [-260, -230], [-520, -430], [-820, -470], [-1080, -620], [-1390, -600], [-1590, -360], [-1530, -60], [-1640, 220], [-1500, 520], [-1200, 600], [-1010, 770], [-720, 720], [-520, 500], [-270, 220]];
const cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/* 점들을 지나는 매끈한 선을 촘촘한 점으로. closed가 아니면 양 끝에서 멈춘다 */
const spline = (P, closed, q = 40) => { const m = P.length, o = [], g = (i) => (closed ? P[(i + m) % m] : P[Math.max(0, Math.min(m - 1, i))]); for (let i = 0; i < (closed ? m : m - 1); i++) for (let k = 0; k < q; k++) { const t = k / q; o.push(P[0].map((_, c) => cat(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], t))); } o.push(closed ? o[0].slice() : P[m - 1].slice()); return o; };
const evenly = (Q, ds) => { const C = [0]; for (let i = 1; i < Q.length; i++) C.push(C[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const L = C[C.length - 1], n = Math.round(L / ds), o = []; let j = 0; for (let i = 0; i <= n; i++) { const w = L * i / n; while (j < Q.length - 2 && C[j + 1] < w) j++; const t = (w - C[j]) / (C[j + 1] - C[j] || 1); o.push(Q[j].map((v, c) => lerp(v, Q[j + 1][c], t))); } return [o, L]; };
export const LENGTH = 10000, N = Math.round(LENGTH / DS), STEP = LENGTH / N;
let base = evenly(spline(KNOT, true, 200), 1)[0]; for (let z = 0; z < 3; z++) { const q = base.slice(0, -1), m = q.length, R = 28; let a = 0, b = 0; for (let d = -R; d <= R; d++) { a += q[(d + m) % m][0]; b += q[(d + m) % m][1]; } base = q.map((_, i) => { const v = [a / (2 * R + 1), b / (2 * R + 1)], p = q[(i + R + 1) % m], o = q[(i - R + m) % m]; a += p[0] - o[0]; b += p[1] - o[1]; return v; }); base.push(base[0].slice()); }
{ const k = LENGTH / evenly(base, 2)[1]; base = evenly(base.map((p) => [p[0] * k, p[1] * k]), DS)[0]; }
/* 앞쪽 N칸은 순환 코스, 그 뒤는 샛길. 샛길의 s는 BR_BASE부터 시작해 순환 코스의 s와 겹치지 않는다 */
const BR_BASE = 40000, ROOM = N + 5000, arr = () => new Float64Array(ROOM);
export const PX = arr(), PZ = arr(), PY = arr(), TX = arr(), TZ = arr(), CURV = arr(), GRADE = arr();
export const branches = []; // {name, s0, s1, base, end, off, n, step, keys}
/* 두 길이 엇갈리는 곳: lo는 아래로 지나는 길, hi는 다리로 건너는 길의 s */
export const CROSS = { x: 0, z: 0, lo: 0, hi: 0, half: 21, r: 135 };
const EL = [[0, 14], [.45, 20], [1.1, 38], [1.7, 62], [2.05, 71], [2.5, 57], [3.1, 33], [3.55, 21], [4.1, 25], [4.55, 18], [4.95, 23], [5.35, 22.3], [5.95, 10], [6.5, 13], [7.1, 8.5], [7.6, 9], [8.2, 18], [8.75, 27], [9.2, 17], [9.6, 20], [10, 14]]; // 거리 km, 표고 m
{
  for (let i = 0; i < N; i++) { PX[i] = base[i][0]; PZ[i] = base[i][1]; }
  let best = 1e9, h = 0, l = 0; for (let i = Math.round(N * .5); i < N * .57; i++) for (let j = -40; j < 40; j++) { const k = (j + N) % N, d = Math.hypot(PX[i] - PX[k], PZ[i] - PZ[k]); if (d < best) { best = d; h = i; l = k; } } Object.assign(CROSS, { x: (PX[h] + PX[l]) / 2, z: (PZ[h] + PZ[l]) / 2, lo: l * STEP, hi: h * STEP });
  const tmp = new Float64Array(N), away = (i, k) => { const d = Math.abs(i - k); return Math.min(d, N - d) * STEP; };
  for (let i = 0; i < N; i++) {
    const u = i / N, km = u * LENGTH / 1000; let k = 0; while (EL[k + 1][0] < km) k++;
    tmp[i] = lerp(EL[k][1], EL[k + 1][1], smooth(EL[k][0], EL[k + 1][0], km)) + (.75 * Math.sin(u * TAU * 31) + .35 * Math.sin(u * TAU * 57)) * smooth(60, 260, Math.min(away(i, h), away(i, l)));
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
/* 거꾸로 달릴 때의 s는 REV부터 시작한다. 같은 도로를 뒤에서부터 읽으므로 주행 코드는 늘 s가 늘어나는 쪽으로만 달린다 */
export const REV = 400000, isRev = (s) => s > REV - 8000;
const loop = (s) => ((s % LENGTH) + LENGTH) % LENGTH, branchOf = (s) => (s < BR_BASE * .5 || isRev(s) ? null : branches[Math.round(s / BR_BASE) - 1]);
export const flip = (s) => (isRev(s) ? loop(LENGTH - (s - REV)) : REV + loop(LENGTH - s)), toMain = (s) => (isRev(s) ? flip(s) : s);
const wide = (s) => (isRev(s) ? REV + loop(s - REV) : loop(s));
/* 샛길 끝을 지나면 순환 코스로, 샛길 앞을 돌아보면 갈림목 앞으로 이어진다 */
const wrapS = (s) => { const b = branchOf(s); return !b ? wide(s) : s < b.base ? wide(b.s0 + s - b.base) : s >= b.end ? wide(b.s1 + s - b.end) : s; };
const at = (A, s) => { s = wrapS(s); let g = 1; if (isRev(s)) { s = flip(s); if (A !== PX && A !== PY && A !== PZ) g = -1; } const b = branchOf(s), f = b ? (s - b.base) / b.step : s / STEP, k = Math.floor(f), t = f - k, i = b ? b.off + Math.min(k, b.n - 1) : k % N, j = b ? b.off + Math.min(k + 1, b.n - 1) : (k + 1) % N; return g * (A[i] + (A[j] - A[i]) * t); };
export { branchOf };
export { wrapS };
export const roadY = (s) => at(PY, s), grade = (s) => at(GRADE, s), curvature = (s) => at(CURV, s);
export function frame(s, o = {}) { // 위치, 접선, 오른쪽 벡터
  o.x = at(PX, s); o.z = at(PZ, s); o.y = at(PY, s); let tx = at(TX, s), tz = at(TZ, s); const l = Math.hypot(tx, tz);
  o.tx = tx / l; o.tz = tz / l; o.rx = -o.tz; o.rz = o.tx; o.grade = at(GRADE, s); o.yaw = Math.atan2(-o.tx, -o.tz); return o;
}
export function point(s, lat, o = {}) { frame(s, o); o.x += o.rx * lat; o.z += o.rz * lat; return o; }

/* ---------- 구간 가중치 ---------- */
const SEC = [[0, [.1, .5, 0, .4]], [.3, [1, 0, 0, 0]], [2.75, [1, 0, 0, 0]], [3.35, [0, 1, 0, 0]], [5.55, [0, 1, 0, 0]], [5.95, [0, 0, 1, 0]], [7.62, [0, 0, 1, 0]], [7.95, [0, 0, 0, 1]], [9.7, [0, 0, 0, 1]], [10, [.1, .5, 0, .4]]]; // 거리 km, [숲길, 들녘, 강변, 마을]
export function sectionWeights(s, out = [0, 0, 0, 0]) {
  const b = branchOf(s = wrapS(s)); if (b) { const t = (s - b.base) / (b.end - b.base); let k = 0; while (k < b.keys.length - 2 && b.keys[k + 1][0] < t) k++; const [t0, w0] = b.keys[k], [t1, w1] = b.keys[k + 1], q = smooth(t0, t1, t); for (let i = 0; i < 4; i++) out[i] = lerp(w0[i], w1[i], q); return out; }
  const km = toMain(s) / 1000; let k = 0; while (k < SEC.length - 2 && SEC[k + 1][0] < km) k++; const [t0, w0] = SEC[k], [t1, w1] = SEC[k + 1], q = smooth(t0, t1, km); for (let i = 0; i < 4; i++) out[i] = lerp(w0[i], w1[i], q);
  const t = out[0] + out[1] + out[2] + out[3]; for (let k = 0; k < 4; k++) out[k] /= t; return out;
}
export const sectionIndex = (s) => { const w = sectionWeights(s); return w.indexOf(Math.max(...w)); };

/* ---------- 하천 ---------- */
export const RIVER_W = 10.5; // 수면 반폭
/* 큰 하천은 서쪽 고리의 바깥(진행 방향 오른쪽)을 따라 흐르고, 개울 하나가 고리 안쪽 산에서 내려와 도로 밑을 지나 합쳐진다 */
export const river = [], streams = []; // {x,z,y,t,u,w,end}: w는 수면 반폭. streams는 물줄기마다 [처음, 끝] 번호
{
  const L = (km, lat, y) => { const p = point(km * 1000, lat); return [p.x, p.z, y, km / 10]; };
  const flow = (keys, w) => {
    const i0 = river.length, Q = evenly(spline(keys, false, 40), 4)[0]; let t = 0, last = null;
    for (const [x, z, y, u] of Q) { if (last) t += Math.hypot(x - last.x, z - last.z); river.push(last = { x, z, y, u, t, w }); }
    const i1 = river.length - 1; streams.push([i0, i1]); river[i0].end = river[i1].end = true;
    for (let i = i0 + 1; i <= i1; i++) river[i].y = Math.min(river[i].y, river[i - 1].y);
    for (let i = i0; i <= i1; i++) { const a = river[Math.max(i0, i - 1)], b = river[Math.min(i1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); river[i].tx = (b.x - a.x) / l; river[i].tz = (b.z - a.z) / l; }
  };
  flow([[-170, -1010, 13, .58], [-420, -850, 10.5, .59], [-640, -690, 8, .60], L(6.26, 62, 6), L(6.42, 40, 5.4), L(6.58, 34, 5.0), L(6.74, 38, 4.7), L(6.9, 33, 4.4), L(7.06, 36, 4.1), L(7.22, 32, 3.9), L(7.38, 37, 3.6), L(7.52, 42, 3.4), L(7.66, 60, 3.1), [-1745, 190, 2.8, .78], [-1860, 330, 2.4, .79], [-2030, 410, 2, .80]], RIVER_W);
  const j = L(6.36, 44, 5.6); flow([[-700, 40, 21, .63], [-800, -110, 16, .63], [-770, -270, 11.5, .63], L(6.36, -60, 8.4), L(6.36, 0, 7.2), j], 4.2);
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
  const i = lookup(roadIdx, x, z); return i < 0 ? null : fromIdx(i, x, z, o);
}
function fromIdx(i, x, z, o) {
  for (let it = 0; it < 2; it++) { const ds = (x - PX[i]) * TX[i] + (z - PZ[i]) * TZ[i], k = Math.round(ds / STEP); if (!k) break; i = (i + k + N) % N; }
  const dx = x - PX[i], dz = z - PZ[i], ds = dx * TX[i] + dz * TZ[i];
  o.lat = dx * -TZ[i] + dz * TX[i]; o.s = loop(i * STEP + ds); o.y = PY[i] + GRADE[i] * ds; return o;
}

/* 엇갈리는 곳에서는 두 길을 따로 찾는다. up: 다리 위의 길 */
const inCross = (x, z) => Math.hypot(x - CROSS.x, z - CROSS.z) < CROSS.r;
export function nearDeck(x, z, up, o) { const s = up ? CROSS.hi : CROSS.lo, i = Math.round(s / STEP) % N, ds = (x - PX[i]) * TX[i] + (z - PZ[i]) * TZ[i]; return fromIdx((i + Math.round(ds / STEP) + N) % N, x, z, o); }
const span = (a, b) => { const d = Math.abs(loop(a) - loop(b)); return Math.min(d, LENGTH - d); };
/* 지금 달리는 층. 다리 밑을 지날 때 카메라와 자전거가 다리 위로 올라가지 않게 한다 */
export const layer = { s: 0 }; const upper = () => span(toMain(layer.s), CROSS.hi) < span(toMain(layer.s), CROSS.lo);
const lift = (s) => { const d = span(s, CROSS.hi); return d > 230 ? 0 : (roadY(CROSS.hi) - roadY(CROSS.lo) - .6) * (1 - smooth(50, 230, d)); }; // 다리로 올라가는 둑의 높이

/* ---------- 갈림길 ---------- */
// 순환 코스의 오른쪽(안쪽)으로 완만하게 갈라져 나갔다가 같은 쪽에서 다시 합쳐진다.
// 갈라지는 곳과 합쳐지는 곳은 중심선이 접하므로 좌표를 갈아타도 자전거가 튀지 않는다.
const FORK_R = 340, FORK_X = 116; // 벌어지는 반지름, 순환 코스를 기준으로 그리는 길이
function calm(c, R = 100) { let best = 1e9, s = c; for (let d = -R; d <= R; d += 10) { let k = 0; for (let e = -30; e < 120; e += 8) k = Math.max(k, Math.abs(curvature(c + d + e))); if (k < best - 1e-5) { best = k; s = c + d; } } return wrapS(s); }
/* km0에서 오른쪽으로 갈라져 km1에서 합쳐진다. rev0·rev1: 그 끝이 거꾸로 달리는 쪽에 붙는다. left: 왼쪽에서 합쳐진다. mid: 가운데를 지날 점들, half: 포장 반폭 */
function addBranch({ name, eng, km0, km1, rev0, rev1, left, R = FORK_R, X = FORK_X, ys, keys, mid, half = ROAD_HALF, find, link, turn = 52 }) {
  const dom = (km, rev) => (rev ? flip(km * 1000) : km * 1000), s0 = calm(dom(km0, rev0), find), s1 = wrapS(calm(dom(km1, rev1), find) + (link ? 0 : 90)), P = [], sd = left ? -1 : 1;
  for (let x = 0; x <= X; x += 4) { const p = point(s0 + x, x * x / (2 * R)); P.push([p.x, p.z]); }
  if (mid) P.push(...mid); else { // 되돌림길: 오른쪽으로 크게 돌고, 곧게 가다가, 왼쪽으로 돌아 나란히 붙는다
    const end = [point(s1 - X, sd * X * X / (2 * R)), point(s1 - X + 4, sd * (X - 4) ** 2 / (2 * R))], n = P.length, u = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, A = P[n - 1], ta = u(P[n - 2], A), B = [end[0].x, end[0].z], tb = u(B, [end[1].x, end[1].z]), r = turn;
    const ca = [A[0] - ta[1] * r, A[1] + ta[0] * r], cb = [B[0] + tb[1] * r, B[1] - tb[0] * r], dx = cb[0] - ca[0], dz = cb[1] - ca[1], D = Math.hypot(dx, dz), be = Math.atan2(dz, dx) + Math.asin(2 * r / D), T = [Math.cos(be), Math.sin(be)], a0 = Math.atan2(A[1] - ca[1], A[0] - ca[0]), b1 = Math.atan2(B[1] - cb[1], B[0] - cb[0]), pos = (v) => ((v % TAU) + TAU) % TAU;
    const sa = pos(be - Math.PI / 2 - a0), eb = be + Math.PI / 2, sb = pos(eb - b1); for (let t = 5 / r; t < sa; t += 5 / r) P.push([ca[0] + r * Math.cos(a0 + t), ca[1] + r * Math.sin(a0 + t)]);
    const p0 = [ca[0] + r * T[1], ca[1] - r * T[0]], p1 = [cb[0] - r * T[1], cb[1] + r * T[0]], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); for (let t = 5; t < L; t += 5) P.push([lerp(p0[0], p1[0], t / L), lerp(p0[1], p1[1], t / L)]); for (let t = 0; t < sb - 4 / r; t += 5 / r) P.push([cb[0] + r * Math.cos(eb - t), cb[1] + r * Math.sin(eb - t)]);
  }
  for (let x = X; x >= 0; x -= 4) { const p = point(s1 - x, sd * x * x / (2 * R)); P.push([p.x, p.z]); }
  // 구심 캣멀롬 → 등간격 → 양 끝을 뺀 가운데만 평활
  const D = [], T = [0]; for (let i = 1; i < P.length; i++) T.push(T[i - 1] + Math.sqrt(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])));
  for (let i = 0; i < P.length - 1; i++) { const g = (j) => P[clamp(j, 0, P.length - 1)], tt = (j) => (j < 0 ? T[0] - (T[1] - T[0]) : j >= P.length ? T[P.length - 1] + T[P.length - 1] - T[P.length - 2] : T[j]), e = (j) => (j < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : j >= P.length ? [2 * g(j)[0] - P[P.length - 2][0], 2 * g(j)[1] - P[P.length - 2][1]] : P[j]), c = [-1, 0, 1, 2].map((o) => e(i + o)), h = [-1, 0, 1, 2].map((o) => tt(i + o)), n = Math.max(4, Math.ceil(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) / .5));
    for (let q = 0; q < n; q++) { const t = lerp(h[1], h[2], q / n), L = (p0, p1, t0, t1) => [0, 1].map((d) => p0[d] + (p1[d] - p0[d]) * (t - t0) / (t1 - t0)), a1 = L(c[0], c[1], h[0], h[1]), a2 = L(c[1], c[2], h[1], h[2]), a3 = L(c[2], c[3], h[2], h[3]), b1 = L(a1, a2, h[0], h[2]), b2 = L(a2, a3, h[1], h[3]); D.push(L(b1, b2, h[1], h[2])); } }
  D.push(P[P.length - 1]); const even = (Q) => { const C = [0]; for (let i = 1; i < Q.length; i++) C.push(C[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const L = C[C.length - 1], n = Math.round(L / DS) + 1, o = []; let j = 0; for (let i = 0; i < n; i++) { const w = L * i / (n - 1); while (j < Q.length - 2 && C[j + 1] < w) j++; const t = (w - C[j]) / (C[j + 1] - C[j]); o.push([lerp(Q[j][0], Q[j + 1][0], t), lerp(Q[j][1], Q[j + 1][1], t)]); } return [o, L]; };
  let [Q, L] = even(D); for (let pass = 0; pass < (link ? 60 : 130); pass++) Q = Q.map((p, i) => { const e = Math.min(i, Q.length - 1 - i) * DS, w = smooth(X * .2, X * 1.6, e) * .5; return !w ? p : [0, 1].map((d) => p[d] + w * (.5 * (Q[Math.max(0, i - 3)][d] + Q[Math.min(Q.length - 1, i + 3)][d]) - p[d])); }); [Q, L] = even(Q);
  const n = Q.length, off = branches.reduce((v, q) => q.off + q.n, N), base = BR_BASE * (branches.length + 1), step = L / (n - 1); if (off + n > ROOM) throw new Error('샛길이 너무 깁니다');
  const o = {}, yb = new Float64Array(n), w = new Float64Array(n); let Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); let j = 0; while (j < ys.length - 2 && ys[j + 1][0] < t) j++; const y0 = ys[j][1] ?? roadY(j ? s1 : s0), y1 = ys[j + 1][1] ?? roadY(s1); Y[i] = lerp(y0, y1, smooth(ys[j][0], ys[j + 1][0], t)) + .5 * Math.sin(t * 40); const e = i < n / 2 ? i * step : (n - 1 - i) * step, r = e < 220 ? nearMain(Q[i][0], Q[i][1], o) : null; w[i] = r ? 1 - smooth(9, 46, Math.abs(r.lat)) : 0; yb[i] = r ? r.y : 0; }
  for (let pass = 0; pass < 4; pass++) { for (let i = 0; i < n; i++) Y[i] = lerp(Y[i], yb[i], w[i]); const S = Y.slice(), R = 14; for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let d = -R; d <= R; d++) { v += S[clamp(i + d, 0, n - 1)]; c++; } Y[i] = v / c; } } // 갈림목에서는 순환 코스와 같은 높이
  for (let i = 0; i < n; i++) { const e = 1 - smooth(9, 16, w[i] > 0 ? Math.abs(nearMain(Q[i][0], Q[i][1], o).lat) : 99); PX[off + i] = Q[i][0]; PZ[off + i] = Q[i][1]; PY[off + i] = lerp(Y[i], yb[i], e); }
  for (let i = 0; i < n; i++) { const p = off + Math.max(0, i - 1), q = off + Math.min(n - 1, i + 1), dx = PX[q] - PX[p], dz = PZ[q] - PZ[p], l = Math.hypot(dx, dz); TX[off + i] = dx / l; TZ[off + i] = dz / l; GRADE[off + i] = (PY[q] - PY[p]) / l; }
  for (const [i, s] of [[off, s0], [off + n - 1, s1]]) { frame(s, o); TX[i] = o.tx; TZ[i] = o.tz; GRADE[i] = o.grade; }
  for (let i = 0; i < n; i++) { const p = off + Math.max(0, i - 2), q = off + Math.min(n - 1, i + 2); CURV[off + i] = (TX[p] * TZ[q] - TZ[p] * TX[q]) / ((q - p) * step); }
  const w0 = sectionWeights(s0), w1 = sectionWeights(s1); branches.push({ name, eng, half, link, s0, s1, base, end: base + L, off, n, step, len: L, keys: [[0, w0], ...keys, [1, w1]] });
}
const F1 = [1, 0, 0, 0], V1 = [0, 1, 0, 0], W1 = [0, 0, 1, 0], T1 = [0, 0, 0, 1];
addBranch({ name: '옛고개길', eng: 'Yetgogae-gil', km0: 1.1, km1: 4.38, mid: [[1122, -716], [1128, -655], [1092, -592], [1030, -470], [965, -320], [958, -120], [885, 80], [945, 270], [918, 450], [906, 560], [890, 630]], ys: [[0, null], [.14, 43], [.42, 56], [.92, 21], [1, null]], keys: [[.08, F1], [.55, F1], [.72, V1], [.92, V1]] });
addBranch({ name: '가로수길', eng: 'Garosu-gil', km0: 8.05, km1: 9.38, find: 10, mid: [[-1500, 760], [-1360, 880], [-1160, 945], [-920, 960], [-690, 890], [-540, 740]], ys: [[0, null], [.15, 20], [.45, 25], [.72, 19], [.92, 19], [1, null]], keys: [[.12, V1], [.86, V1], [.95, T1]] });
{ // 강변 자전거길: 하천을 다리로 건너 맞은편 둔치를 달리고, 다시 다리로 건너온다
  const mid = [[-700, -640], [-800, -700]]; for (const p of river) { if (p.w < 9 || p.u < .655 || p.u > .752 || Math.round(p.t / 4) % 16) continue; const o = 25 + 2.6 * Math.sin(p.t * .011) + 1.4 * Math.sin(p.t * .027 + 1); mid.push([p.x - p.tz * o, p.z + p.tx * o]); }
  mid.push([-1598, -45], [-1617, 20], [-1624, 80]); addBranch({ name: '강변 자전거길', eng: 'Riverside Bike Path', km0: 5.98, km1: 7.79, find: 20, half: 2.1, mid, ys: [[0, null], [.22, 10.5], [.36, 7.6], [.78, 6], [.88, 8.2], [1, null]], keys: [[.10, W1], [.86, W1], [.95, T1]] });
}
/* 되돌림길: 동쪽은 바른 방향에서 거꾸로, 서쪽은 거꾸로에서 바른 방향으로 이어 준다 */
addBranch({ name: '되돌림길', eng: 'Return Rd', km0: .27, km1: 4.86, rev1: true, left: true, link: 1, R: 160, X: 72, find: 30, ys: [[0, null], [.5, 21], [1, null]], keys: [[.2, F1], [.5, V1]] });
addBranch({ name: '되돌림길', eng: 'Return Rd', km0: 9.72, km1: 5.74, rev0: true, left: true, link: -1, R: 160, X: 72, find: 30, ys: [[0, null], [.5, 19], [1, null]], keys: [[.3, V1], [.8, V1]] });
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
  if (p.end) d = Math.sign(d) * Math.hypot(dx, dz); if (p.w < RIVER_W) { const a = Math.abs(d); d = Math.sign(d) * (a < p.w ? a * RIVER_W / p.w : a + RIVER_W - p.w); } // 좁은 개울도 큰 하천과 같은 규칙으로 다루도록 물가에서의 거리를 맞춘다
  o.d = d; o.y = p.y; o.i = i; return o;
}

/* ---------- 넓은 영역 필드 (16 m 격자): 기준 표고, 도로까지 부호 거리, 구간 가중치 ---------- */
const M = 300, bx = [], bz = [], by = [], bw = [], bside = [], btx = [], btz = [], BS = LENGTH / M;
const bAll = (s) => { const f = frame(s); bx.push(f.x); bz.push(f.z); by.push(f.y - (s < LENGTH ? lift(s) : 0)); btx.push(f.tx); btz.push(f.tz); bw.push(sectionWeights(s, [0, 0, 0, 0])); };
for (let i = 0; i < M; i++) bAll(i * BS);
for (const b of branches) for (let s = b.base + 60; s < b.end - 60; s += BS) bAll(s);
const MA = bx.length;
function brute(x, z, o) {
  let W = 0, E = 0, w0 = 0, w1 = 0, w2 = 0, w3 = 0, best = 1e18, bi = 0, G = 0, Z = 0; // 왼쪽·오른쪽은 순환 코스만 보고 가까울수록 무겁게 섞는다. 두 고리의 도는 방향이 달라 안팎으로는 나눌 수 없다
  for (let i = 0; i < MA; i++) {
    const dx = x - bx[i], dz = z - bz[i], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = i; }
    const q = 1 / (d2 + 1200), w = q * q; W += w; E += w * by[i]; const b = bw[i]; w0 += w * b[0]; w1 += w * b[1]; w2 += w * b[2]; w3 += w * b[3]; if (i < M) { Z += w; G += dx * -btz[i] + dz * btx[i] > 0 ? w : -w; }
  }
  const dx = x - bx[bi], dz = z - bz[bi], ds = dx * btx[bi] + dz * btz[bi];
  o.e = E / W; o.d = Math.sqrt(Math.max(0, best - Math.min(ds * ds, BS * BS * .25))); o.w0 = w0 / W; o.w1 = w1 / W; o.w2 = w2 / W; o.w3 = w3 / W; o.sd = clamp(1.6 * G / Z, -1, 1); return o;
}
const FC = 16, FNN = WORLD / FC + 1, FA = new Float32Array(FNN * FNN * 7);
{ const o = {}; let k = 0; for (let j = 0; j < FNN; j++) for (let i = 0; i < FNN; i++) { brute(i * FC - HALF, j * FC - HALF, o); FA[k++] = o.e; FA[k++] = o.d; FA[k++] = o.w0; FA[k++] = o.w1; FA[k++] = o.w2; FA[k++] = o.w3; FA[k++] = o.sd; } }
export function field(x, z, o) {
  const fx = (x + HALF) / FC, fz = (z + HALF) / FC, i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= FNN - 1 || j >= FNN - 1) return brute(x, z, o);
  const u = fx - i, v = fz - j, a = (j * FNN + i) * 7, b = a + 7, c = a + FNN * 7, d = c + 7, wa = (1 - u) * (1 - v), wb = u * (1 - v), wc = (1 - u) * v, wd = u * v;
  const g = (k) => FA[a + k] * wa + FA[b + k] * wb + FA[c + k] * wc + FA[d + k] * wd;
  o.e = g(0); o.d = g(1); o.w0 = g(2); o.w1 = g(3); o.w2 = g(4); o.w3 = g(5); o.sd = g(6); return o;
}

/* ---------- 논 ---------- */
export const PAD = { a: 0.42, w: 46, h: 27 }; PAD.c = Math.cos(PAD.a); PAD.s = Math.sin(PAD.a);
const _pf = {}, _pr = {}, _pv = {}, padCache = new Map();
function paddyCell(cx, cz) { // 셀 중심에서 논 여부와 높이를 정한다
  const key = cx * 4096 + cz; let c = padCache.get(key); if (c !== undefined) return c;
  const gx = (cx + .5) * PAD.w, gz = (cz + .5) * PAD.h, x = gx * PAD.c - gz * PAD.s, z = gx * PAD.s + gz * PAD.c;
  field(x, z, _pf); const d = Math.abs(_pf.d), w = _pf.w1 + _pf.w3 * .55 + (_pf.sd > 0 ? _pf.w2 * .75 : 0);
  const far = _pf.w1 * 190 + _pf.w3 * 95 + _pf.w2 * 100; let ok = w > .5 && d < far && d > 24;
  const rv = nearRiver(x, z, _pv); if (rv && Math.abs(rv.d) < 38) ok = false;
  if (_pf.w0 > .14 || (_pf.sd < 0 && _pf.w2 > .3)) ok = false; if (ok && _pf.w3 > .4 && hash2(cx, cz) < .45) ok = false;
  c = ok ? { h: Math.round((_pf.e - 1.25 + clamp((d - 30) / 160) * 2.2) / .35) * .35, r: hash2(cx * 3 + 1, cz * 7 + 5) } : null;
  if (rv && c) c.h = Math.max(c.h, rv.y + 1.6); padCache.set(key, c); return c;
}
export function paddyAt(x, z, o) {
  const gx = x * PAD.c + z * PAD.s, gz = -x * PAD.s + z * PAD.c, cx = Math.floor(gx / PAD.w), cz = Math.floor(gz / PAD.h), c = paddyCell(cx, cz);
  if (!c) return null; const u = gx - cx * PAD.w, v = gz - cz * PAD.h; o.h = c.h; o.r = c.r; o.edge = Math.min(u, PAD.w - u, v, PAD.h - v); o.v = v; return o;
}

/* ---------- 지형 높이 ---------- */
const XL = {}, XU = {}, F_ = {}, R_ = {}, B_ = {}, V_ = {}, D_ = {}, Q_ = {}; let railIdx = null;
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
  const xc = inCross(x, z) ? [nearDeck(x, z, false, XL), nearDeck(x, z, true, XU)] : null; if (xc) Object.assign(R_, Math.abs(XL.lat) < Math.abs(XU.lat) ? XL : XU);
  const d1 = r1 ? Math.abs(r1.lat) : 1e9, d2 = r2 ? Math.abs(canon(r2.s, r2.lat)) : 1e9, r = d2 < d1 ? r2 : r1, d = r ? Math.min(d1, d2) : Math.abs(f.d), lat = r === r1 && r1 ? r1.lat : f.sd < 0 ? -d : d, both = r1 && r2, ws = [f.w0, f.w1, f.w2, f.w3]; NR.a = d1; NR.b = d2;
  const wx = snoise(x * .0011 + 3, z * .0011) * 130, wz = snoise(x * .0011, z * .0011 + 7) * 130;
  const rg = ridged((x + wx) * .00082 + 5, (z + wz) * .00082 + 2, 5);
  const jitter = snoise(x * .012, z * .012) * 10; let hills = 0, fm = 0;
  for (let k = 0; k < 4; k++) {
    if (ws[k] < .004) continue; const p = HP[k], D0 = lerp(p[0], p[1], .5 + .5 * (r === r1 && r1 ? lerp(Math.sign(r1.lat), f.sd, smooth(20, 60, d1)) : f.sd)), q = Math.max(0, d - D0 - (D0 > 50 ? jitter * 1.6 : 0));
    const foot = D0 < 20 ? 9 * (1 - Math.exp(-q / 16)) * (.55 + .45 * snoise(x * .006 + 9, z * .006)) : 0;
    hills += ws[k] * (foot + p[2] * (1 - Math.exp(-q / p[3])) * (1 - Math.exp(-q / 60)) * (.16 + 1.05 * rg)); fm += ws[k] * smooth(-3, 6, d - D0 - (D0 > 50 ? jitter * 1.6 : jitter * .25));
  }
  const rr = Math.hypot(x, z), far = smooth(1650, 2900, rr) * smooth(80, 600, f.d); let up = 0; if (far > 0) { up = dem(x, z); hills = lerp(hills, up, far); fm = lerp(fm, smooth(10, 34, up), far); }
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
  if (xc) { // 다리로 엇갈리는 곳: 윗길의 둑을 쌓고, 아랫길 쪽으로는 비탈로 깎아 낸다
    const dl = Math.abs(XL.lat), du = Math.abs(XU.lat), w = 7 + 9 * (1 - f.w0); h = lerp(XU.y - .3, h, smooth(5.6, 5.6 + w + lift(XU.s) * 2.2, du)); h = Math.min(h, XL.y - .3 + Math.max(0, dl - 6.4) / 1.35);
    h = lerp(XL.y - .3, h, smooth(5.6, 5.6 + w * .6, dl)); if (du < 5.05) h = Math.min(h, XU.y - .95 - 1.2 * bridgeAt(XU.s)); else if (du < 5.6) h = Math.min(h, XU.y - .3); if (dl < 5.05) h = Math.min(h, XL.y - .95); if (d < 7) { forest = 0; paddy = 0; } mask.s = r1.s;
  } else if (r) {
    let ry = r.y; if (both) { const q1 = 1 / (d1 * d1 + .5) ** 2, q2 = 1 / (d2 * d2 + .5) ** 2; ry = (r1.y * q1 + r2.y * q2) / (q1 + q2); }
    const base = ry - .3, bridge = bridgeAt(r.s);
    const w = 7 + 9 * (1 - f.w0), t = smooth(5.6, 5.6 + w + (r === r1 ? lift(r.s) * 2.2 : 0), d); let nr = lerp(base, h, t);
    if (d < 5.05) nr = r.y - .95; else if (d < 5.6) nr = Math.min(nr, base); if (both) { const o = r === r1 ? r2 : r1, e = Math.max(d1, d2); if (e < 5) nr = Math.min(nr, o.y - .95); else if (e < 5.6) nr = Math.min(nr, o.y - .3); }
    if (bridge > 0) h = Math.min(lerp(nr, Math.min(h, r.y - 1.6), bridge), nr); else h = nr;
    if (d < 7) { forest = 0; paddy = 0; }
    mask.s = r.s;
  }
  const q = railIdx && nearRail(x, z, Q_); mask.rail = 1e9;
  if (q && !q.end) { const a = Math.abs(q.lat), toe = RAIL_TOP + .6 + Math.max(0, q.y - .55 - h) * 1.5; mask.rail = a - toe; if (mask.road > 9) h = Math.min(h, q.y - .75 + Math.max(0, a - 5) * .8); if (a < toe + 5) forest = 0; if (a < toe + 1.2) paddy = 0; }
  if (xc) R_.y = (upper() ? XU : XL).y, NR.a = Math.abs((upper() ? XU : XL).lat);
  mask.forest = clamp(forest); mask.paddy = paddy; mask.gravel = gravel; mask.rock = rock; mask.road = d; mask.lat = r ? r.lat : lat; mask.wy = v ? v.y : -1e9; mask.w = ws; return h;
}

/* ---------- 다리 구간 ---------- */
export const bridges = [];
{
  for (const P of [{ off: 0, n: N, step: STEP, base: 0 }, ...branches]) { let cur = null; for (let i = 0; i < P.n; i++) { const v = nearRiver(PX[P.off + i], PZ[P.off + i], V_), on = v && Math.abs(v.d) < RIVER_W + 7; if (on && !cur) cur = [P.base + i * P.step]; if (!on && cur) { cur.push(P.base + i * P.step); bridges.push(cur); cur = null; } } }
  bridges.push([CROSS.hi - CROSS.half, CROSS.hi + CROSS.half]);
}
export function bridgeAt(s) { s = toMain(s); for (const [a, b] of bridges) if (s > a - 4 && s < b + 4) return smooth(a - 4, a + 3, s) * (1 - smooth(b - 3, b + 4, s)); return 0; }
export const onBridge = (s, m = 0) => (s = toMain(s), bridges.some(([a, b]) => s > a - m && s < b + m));
/* ---------- 배수로 ---------- */
// 길섶의 콘크리트 U형 측구. 길마다 도로 띠의 줄 단위로 0 없음, 1 열림, 2 덮개(집·논으로 들어가는 자리)를 적어 둔다. 값은 road.js가 채운다
export const ditches = new Map(), DITCH = { a: 4.36, b: 4.98, wall: .1, deep: .42 };
export function ditchAt(s, lat) { let w = wrapS(s); if (isRev(w)) { w = flip(w); lat = -lat; } const b = branchOf(w), D = ditches.get(b ? b.base : 0); if (!D) return 0; return D[lat < 0 ? 0 : 1][Math.round((w - (b ? b.base : 0)) / D.step)] || 0; }
export const STOPS = [[.82, '솔재마을'], [.913, '느티나무골'], [.405, '들말']], stopAt = (u) => { let s = u * LENGTH; for (let t = 0; t < 40 && (Math.abs(CURV[Math.round(s / STEP) % N]) > .006 || onBridge(s, 20)); t++) s += 6; return s; };
/* 도로 띠의 노견 높이 (지형보다 위에 있을 때 식생이 앉을 면) */
export function stripDrop(d) { return d < 3.62 ? -.018 * d : d < 4.3 ? lerp(-.065, -.12, (d - 3.62) / .68) : d < 5.6 ? lerp(-.12, -.29, (d - 4.3) / 1.3) : lerp(-.29, -1.1, (d - 5.6) / 1.6); }
export function ground(x, z) { let h = height(x, z); if (NR.a < 7.2) h = Math.max(h, R_.y + stripDrop(NR.a)); if (NR.b < 7.2) h = Math.max(h, B_.y + stripDrop(NR.b)); if (mask.rail < 0 && mask.road > 5.3 && !Q_.end) { const a = Math.abs(Q_.lat); h = Math.max(h, Q_.y - .55 - Math.max(0, a - RAIL_TOP) / 1.5); } return h; }
/* 철길 둑이나 자갈 위인지. 바로 앞에서 height를 부른 지점을 본다 */
export const onRail = (r = 0) => mask.rail < r; export const onBallast = () => mask.rail < 0 && Math.abs(Q_.lat) < RAIL_TOP;
/* 포장면 높이: 갈림목에서는 순환 코스의 면을 그대로 쓰고 바깥쪽으로 갈수록 샛길의 면으로 넘어간다 */
const _s1 = {}, _s2 = {};
export function surface(x, z) { if (inCross(x, z)) { const a = nearDeck(x, z, upper(), _s1); return a.y + stripDrop(Math.abs(a.lat)); } const a = nearMain(x, z, _s1), b = nearBranch(x, z, _s2), la = a ? Math.abs(a.lat) : 1e9; if (a && (la <= ROAD_HALF || !b || Math.abs(b.lat) > la)) return a.y + stripDrop(la); const own = b.y + stripDrop(Math.abs(canon(b.s, b.lat))); return la < 9 ? lerp(a.y + stripDrop(ROAD_HALF), own, smooth(ROAD_HALF, 9, la)) : own; }

/* ---------- 철길 ---------- */
// 코스 안쪽 산의 터널에서 나와 도로 위를 건너고(굴다리), 왼쪽 논 너머를 도로와 나란히 달리다가 바깥쪽 산으로 들어간다.
const RS = 4; export const RAIL_TOP = 3.4, CULV = { half: 4.75, ceil: 4.9, slab: .65, len: 5.7 }; // 노반 반폭, 굴다리 안쪽 반폭·높이·상판 두께·반길이
export const rail = [], railX = []; // {x,z,y,tx,tz,s}, 도로와 만나는 곳 {s, i, yaw}
export function nearRail(x, z, o) { if (!railIdx) return null; const i = lookup(railIdx, x, z); if (i < 0) return null; const p = rail[i], dx = x - p.x, dz = z - p.z, ds = dx * p.tx + dz * p.tz; o.lat = dx * -p.tz + dz * p.tx; o.i = i; o.s = p.s + ds; const q = rail[clamp(i + Math.sign(ds), 0, rail.length - 1)]; o.y = lerp(p.y, q.y, Math.min(1, Math.abs(ds) / RS)); o.end = (i === 0 && ds < -12) || (i === rail.length - 1 && ds > 12); return o; }
{
  const at = (km, l) => { const p = point(km * 1000, l); return [p.x, p.z]; }, P = [[700, 90], [625, 205], [540, 300], at(4.74, 60), at(4.74, 0), at(4.735, -55), at(4.65, -112), at(4.5, -136), at(4.35, -140), at(4.2, -150), at(4.05, -190), [1420, 860], [1640, 960]];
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
export const underRail = (s, m = 0) => (s = toMain(s), railX.some((c) => Math.abs(s - c.s) < CULV.len + m) || (s < LENGTH && span(s, CROSS.lo) < CULV.len + m));
