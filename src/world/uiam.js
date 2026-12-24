// 춘천 의암호: 실제 순환 자전거길 27 km와 그 둘레의 땅. country.js와 같은 이름의 함수를 내보낸다. 자료는 scripts/bake_uiam.py가 만든다
import D from './uiam.json';
import { snoise, fbm, ridged, clamp, lerp, smooth } from '../core/noise.js';

export const ROAD_HALF = 3.6, DS = 2, SECTIONS = ['숲길', '들녘', '강변', '마을'], WORLD = 12288, RING = WORLD / 2 - 88, HALF = 2.1;
export const data = D, OX = -2038, OZ = 2190; // 처음 만든 8 km 구간의 좌표를 옮기는 값
/* ---------- 중심선 ---------- */
const pairs = (A) => Array.from({ length: A.length / 2 }, (_, i) => [A[i * 2], A[i * 2 + 1]]);
/* 6 m 간격 점을 2 m로 잇는다 */
const cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const fine = (P, q, ring) => { const o = [], m = P.length - 1, g = (i) => P[ring ? (i + m) % m : clamp(i, 0, m)]; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < q; k++) o.push(P[0].map((_, c) => cat(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], k / q))); o.push(P[P.length - 1]); return o; };
const line = fine(pairs(D.path).map((p, i) => [...p, D.py[i]]), 3, true);
export const N = line.length - 1, STEP = (() => { let l = 0; for (let i = 0; i < N; i++) l += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]); return l / N; })(), LENGTH = N * STEP;
/** 점 배열에서 접선·굽음·경사까지 */
function curve(P, step, ring) { const n = P.length, m = n - 1, lo = (i, d) => (ring ? (i - d + m) % m : Math.max(0, i - d)), hi = (i, d) => (ring ? (i + d) % m : Math.min(n - 1, i + d)), c = { n, step, X: new Float64Array(n), Z: new Float64Array(n), Y: new Float64Array(n), TX: new Float64Array(n), TZ: new Float64Array(n), K: new Float64Array(n), G: new Float64Array(n) }; P.forEach(([x, z, y], i) => { c.X[i] = x; c.Z[i] = z; c.Y[i] = y; }); for (let i = 0; i < n; i++) { const a = lo(i, 1), b = hi(i, 1), dx = c.X[b] - c.X[a], dz = c.Z[b] - c.Z[a], l = Math.hypot(dx, dz) || 1; c.TX[i] = dx / l; c.TZ[i] = dz / l; c.G[i] = (c.Y[b] - c.Y[a]) / l; } for (let i = 0; i < n; i++) { const a = lo(i, 3), b = hi(i, 3); c.K[i] = (c.TX[a] * c.TZ[b] - c.TZ[a] * c.TX[b]) / ((ring ? 6 : b - a) * step); } return c; }
const M = curve(line, STEP, true);
export const PX = M.X, PZ = M.Z, PY = M.Y, TX = M.TX, TZ = M.TZ, CURV = M.K, GRADE = M.G;
/* 나란히 가는 차도. 늘 오른쪽에 있고, 자전거길과 함께 큰 다리를 건너기도 한다 */
export const sides = D.side.map((q) => Object.assign(curve(pairs(q.p).map((p, i) => [...p, q.y[i]]), 4), { name: q.name })), [car, old] = sides;

export const branches = [], CROSS = { x: 1e9, z: 1e9, lo: -1e9, hi: -1e9, half: 0, r: 0 }, REV = 400000, isRev = () => false, branchOf = () => null, layer = { s: 0 };
export const wrapS = (s) => { const m = s % LENGTH; return m < 0 ? m + LENGTH : m; }, flip = (s) => s, toMain = (s) => s;
const at = (A, s) => { const f = wrapS(s) / STEP, i = Math.min(N - 1, Math.floor(f)), t = f - i; return A[i] + (A[i + 1] - A[i]) * t; };
export const roadY = (s) => at(PY, s), grade = (s) => at(GRADE, s), curvature = (s) => at(CURV, s);
export function frame(s, o = {}) { o.x = at(PX, s); o.z = at(PZ, s); o.y = at(PY, s); const tx = at(TX, s), tz = at(TZ, s), l = Math.hypot(tx, tz); o.tx = tx / l; o.tz = tz / l; o.rx = -o.tz; o.rz = o.tx; o.grade = at(GRADE, s); o.yaw = Math.atan2(-o.tx, -o.tz); return o; }
export function point(s, lat, o = {}) { frame(s, o); o.x += o.rx * lat; o.z += o.rz * lat; return o; }
const TOWN = [[878, 1318], [8720, 9020], [11716, 17342], [18942, 20040], [26422, 27800], [-400, 418]];
/* 산비탈이 가까우면 숲, 물이 가까우면 강변, 집이 모인 곳은 마을의 소리와 공기를 쓴다 */
export function sectionWeights(s, out = [0, 0, 0, 0]) { s = wrapS(s); let v = 0; for (const [a, b] of TOWN) v = Math.max(v, smooth(a, a + 120, s) * (1 - smooth(b - 120, b, s))); v *= .7; out[0] = .3 * (1 - v); out[1] = 0; out[2] = .7 * (1 - v); out[3] = v; return out; }
export const sectionIndex = (s) => { const w = sectionWeights(s); return w.indexOf(Math.max(...w)); };

/* ---------- 가까운 길 찾기 ---------- */
const CELL = 8, GN = WORLD / CELL;
function raster(X, Z, n, R) { const A = new Int16Array(GN * GN).fill(-1), B = new Float32Array(GN * GN).fill(1e9), r = Math.ceil(R / CELL); for (let i = 0; i < n; i++) { const cx = Math.floor((X[i] + WORLD / 2) / CELL), cz = Math.floor((Z[i] + WORLD / 2) / CELL); for (let b = Math.max(0, cz - r); b <= Math.min(GN - 1, cz + r); b++) for (let a = Math.max(0, cx - r); a <= Math.min(GN - 1, cx + r); a++) { const d = ((a + .5) * CELL - WORLD / 2 - X[i]) ** 2 + ((b + .5) * CELL - WORLD / 2 - Z[i]) ** 2; if (d < R * R && d < B[b * GN + a]) { B[b * GN + a] = d; A[b * GN + a] = i; } } } return A; }
const idxM = raster(M.X, M.Z, M.n - 1, 76), idxS = new Int16Array(GN * GN).fill(-1), idS = new Uint8Array(GN * GN); { const best = new Float32Array(GN * GN).fill(1e9); sides.forEach((c, q) => { const A = raster(c.X, c.Z, c.n, 64); for (let k = 0; k < A.length; k++) { const i = A[k]; if (i < 0) continue; const d = (((k % GN) + .5) * CELL - WORLD / 2 - c.X[i]) ** 2 + ((Math.floor(k / GN) + .5) * CELL - WORLD / 2 - c.Z[i]) ** 2; if (d < best[k]) { best[k] = d; idxS[k] = i; idS[k] = q; } } }); }
const cellAt = (x, z) => { const a = Math.floor((x + WORLD / 2) / CELL), b = Math.floor((z + WORLD / 2) / CELL); return a < 0 || b < 0 || a >= GN || b >= GN ? -1 : b * GN + a; }, look = (A, x, z) => { const k = cellAt(x, z); return k < 0 ? -1 : A[k]; };
function near(C, i, x, z, o, ring) { if (i < 0) return null; const m = C.n - 1; for (let q = 0; q < 3; q++) { const k = Math.round(((x - C.X[i]) * C.TX[i] + (z - C.Z[i]) * C.TZ[i]) / C.step); if (!k) break; i = ring ? (i + k + m) % m : clamp(i + k, 0, m); } const dx = x - C.X[i], dz = z - C.Z[i], ds = dx * C.TX[i] + dz * C.TZ[i]; o.lat = dx * -C.TZ[i] + dz * C.TX[i]; o.s = i * C.step + ds; if (ring) o.s = wrapS(o.s); o.end = !ring && ((i === 0 && ds < -2) || (i === m && ds > 2)) ? Math.abs(ds) : 0; o.y = C.Y[i] + (o.end ? 0 : C.G[i] * ds); if (o.end) o.lat = Math.sign(o.lat || 1) * Math.hypot(o.lat, ds); return o; }
export const nearMain = (x, z, o) => near(M, look(idxM, x, z), x, z, o, true), nearCar = (x, z, o) => { const k = cellAt(x, z); if (k < 0 || idxS[k] < 0) return null; const c = sides[idS[k]]; near(c, idxS[k], x, z, o); o.c = c; o.old = c === old; return o; }, nearBranch = () => null, nearRoad = nearMain, nearDeck = nearMain;
/* 신연교는 자전거길이 따로 없는 차도다. 그 위에서만 길이 넓어진다 */
export const bridges = D.bridges.map(([a, b]) => [a, b]), KIND = D.bridges.map((b) => b[2]); const wideB = D.bridges.find((b) => b[2] === 'road');
export const halfAt = (s) => (s < wideB[0] - 9 || s > wideB[1] + 9) ? HALF : lerp(HALF, ROAD_HALF, smooth(wideB[0] - 2, wideB[0] + 16, s) * (1 - smooth(wideB[1] - 28, wideB[1] + 2, s))), canon = (s, lat) => { const a = Math.abs(lat), h = halfAt(s); return Math.sign(lat) * (a < h ? a * ROAD_HALF / h : a + ROAD_HALF - h); };
/* 차도까지 남는 자리: 자전거길 띠의 오른쪽 섶이 끝나는 곳 (없으면 5.7) */
const g1 = {}, g2 = {};
export const gapR = (s) => { const f = frame(s, g1), c = nearCar(f.x, f.z, g2); return c && !c.end && c.lat < 0 && -c.lat < 17 ? HALF + Math.max(.2, (-c.lat - HALF - ROAD_HALF) / 2) : 5.7 + halfAt(s) - HALF; };
export const gapL = (C, i) => { const c = nearMain(C.X[i], C.Z[i], g2); return c && !c.end && c.lat > 0 && c.lat < 17 ? -(ROAD_HALF + Math.max(.2, (c.lat - HALF - ROAD_HALF) / 2)) : -7.2; };

/* ---------- 물가와 땅 ---------- */
export const RIVER_W = 10.5, river = [], streams = [], nearRiver = () => null;
const FC = 32, FN = WORLD / FC + 1, FD = new Float32Array(FN * FN); { const q = []; for (let i = 0; i < M.n; i += 20) q.push(M.X[i], M.Z[i]); for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const x = i * FC - WORLD / 2, z = j * FC - WORLD / 2; let b = 1e18; for (let k = 0; k < q.length; k += 2) { const d = (x - q[k]) ** 2 + (z - q[k + 1]) ** 2; if (d < b) b = d; } FD[j * FN + i] = Math.sqrt(b); } }
const bil = (A, n, c, x, z) => { const u = clamp((x + WORLD / 2) / c, 0, n - 1.001), v = clamp((z + WORLD / 2) / c, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + n] * (1 - a) + A[k + n + 1] * a) * b; };
export function field(x, z, o) { const d = bil(FD, FN, FC, x, z), r = nearMain(x, z, g1); o.d = r ? Math.abs(r.lat) : d; o.sd = r ? r.lat : d; o.e = 5; o.w0 = .3; o.w1 = 0; o.w2 = .7; o.w3 = 0; return o; }
export const PAD = { a: 0, w: 46, h: 27, c: 1, s: 0 }, paddyAt = () => null;
export const mask = { forest: 0, paddy: 0, rock: 0, gravel: 0, road: 1e9, rail: 1e9, river: 1e9, lat: 0, s: 0, wy: 0, car: 1e9, w: [.3, 0, .7, 0] };
const GH = { n: 0 }, SH = { n: 0 }, FAR = { n: 0, half: 16000 };
const pixels = async (url) => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'), n = c.width = c.height = im.width, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return [g.getImageData(0, 0, n, n).data, n]; };
export async function loadDem() {
  const u = import.meta.env.BASE_URL + 'uiam/'; const [[a, n], [b, m], [c, k]] = await Promise.all(['ground', 'shore', 'far'].map((f) => pixels(u + f + '.png')));
  GH.n = n; GH.A = new Float32Array(n * n); for (let i = 0; i < n * n; i++) GH.A[i] = (a[i * 4] * 256 + a[i * 4 + 1]) / 40 - D.wl;
  SH.n = m; SH.A = new Int8Array(m * m); SH.C = new Uint8Array(m * m); SH.G = new Uint8Array(m * m); SH.R = new Uint8Array(m * m); /* A는 0.5 m, R은 1/255 단위 */ for (let i = 0; i < m * m; i++) { SH.A[i] = b[i * 4] - 128; const t = Math.round(b[i * 4 + 1] / 30); SH.C[i] = t === 1 ? 1 : 0; SH.R[i] = b[i * 4 + 2]; SH.G[i] = t === 4 || t === 5 ? 1 : 0; }
  FAR.n = k; FAR.A = new Float32Array(k * k); for (let i = 0; i < k * k; i++) FAR.A[i] = (c[i * 4] * 256 + c[i * 4 + 1]) / 20 - 100 - D.wl;
}
/* 3차 B-스플라인: 격자 각이 보이지 않는다 */
const W3 = (t) => [(1 - t) ** 3 / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6];
const spl = (G, half, x, z) => { const n = G.n, u = clamp((x / half + 1) * .5) * (n - 1), v = clamp((z / half + 1) * .5) * (n - 1), i = Math.floor(u), j = Math.floor(v), a = W3(u - i), b = W3(v - j); let h = 0; for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += a[p] * b[q] * G.A[clamp(j + q - 1, 0, n - 1) * n + clamp(i + p - 1, 0, n - 1)]; return h; };
export const dem = (x, z) => (FAR.n ? spl(FAR, FAR.half, x, z) : 0);
/** 물가까지의 거리(m). 물 위는 음수. 64 m까지만 잰다 */
export const shore = (x, z) => (SH.n ? bil(SH.A, SH.n, 8, x, z) / 2 : 60);
export const DAM = 4862; // 이 남쪽의 물은 댐 아래로 흐르는 강이다
export const lakes = { low: -15.5 };
const R_ = {}, C_ = {};
export function height(x, z) {
  const inn = Math.max(Math.abs(x), Math.abs(z)), k = smooth(WORLD / 2 - 420, WORLD / 2 - 60, inn), r = nearMain(x, z, R_), c = nearCar(x, z, C_); let h, forest, gravel = 0, sd = 64;
  if (k < 1) {
    sd = shore(x, z); const jag = snoise(x * .05, z * .05) * 1.4 + snoise(x * .19, z * .19) * .5, wl = z > DAM ? lakes.low : 0; let g = spl(GH, WORLD / 2, x, z);
    /* 표고 자료는 16 m 간격이라 물가에서 뭉개진다. 물가선 자료로 둑과 바닥을 다시 세운다 */
    if (sd + jag < 0) { h = wl - .5 - Math.min(4, -(sd + jag) * .16); forest = 0; gravel = 1 - smooth(2, 7, -sd); }
    else { const e = sd + jag, bank = wl + .25 + 1.5 * (1 - Math.exp(-e / 2.5)) + e * .10; h = lerp(bank, Math.max(g, wl + 1.8), smooth(8, 46, e)); gravel = (1 - smooth(.6, 3.2, e)) * .9; forest = 1; const tw = bil(SH.G, SH.n, 8, x, z); if (tw > .3) gravel = Math.max(gravel, smooth(.5, .95, tw) * smooth(.0, .5, snoise(x * .02 + 9, z * .02) + .25) * .62); /* 마을의 마당과 공터 */ const pv = bil(SH.R, SH.n, 8, x, z) / 255; if (pv > .08) gravel = Math.max(gravel, smooth(.08, .42, pv) * .95); /* 지도에 있는 찻길과 주차장 */ }
    const up = Math.max(0, h - 9); if (up > 0) h += smooth(0, 60, up) * ((ridged(x * .0052 + 1.7, z * .0052 + 8, 3) - .42) * 30 + snoise(x * .017, z * .017) * 3 + snoise(x * .06, z * .06) * 1.3);
    h += snoise(x * .07, z * .07) * .14 * smooth(3, 12, sd);
    if (forest) { const q = snoise(x * .03, z * .03) * 5; forest = bil(SH.C, SH.n, 8, x + q, z + q); mask.town = bil(SH.G, SH.n, 8, x, z); forest = Math.max(forest, smooth(10, 20, h) * (1 - smooth(200, 280, bil(FD, FN, FC, x, z)))); /* 위성 분류가 성겨 비어 보이는 길가 비탈은 사진대로 숲이다 */ if (forest < .4 && bil(SH.R, SH.n, 8, x, z) / 255 < .05) forest = Math.max(forest, smooth(.30, .42, snoise(x * .017 + 31, z * .017 + 7)) * .7); /* 들판 사이의 작은 숲 */ }
  } else { h = 0; forest = 1; mask.town = 0; }
  if (k > 0) { let f = dem(x, z); const water = f < 2.5 ? 1 : 0; if (water) f = z > DAM ? lakes.low - 2 : -2; else if (f > 40) f += (ridged(x * .0023 + 1.7, z * .0023 + 8, 3) - .42) * 40; h = lerp(h, f, k); forest = lerp(forest, water ? 0 : smooth(8, 26, f), k); }
  if (r && !r.end && r.lat < 0 && sd > 0) h = lerp(h, Math.min(h, r.y + .7 + snoise(x * .04, z * .04) * .5), 1 - smooth(58, 72, -r.lat)); // 길과 호수 사이는 낮은 둔치다. 표고 자료가 산비탈에 끌려 올라간 것을 누른다
  let d = 1e9, dc = 1e9; const m = r ? canon(r.s, Math.abs(r.lat)) : 1e9; if (c) dc = Math.abs(c.lat);
  const br = r && !r.end ? bridgeAt(r.s) : 0, bc = r && c && dc < 40 && Math.abs(r.lat) < 40 ? sideBridgeAt(r.s) : 0; // bc: 차도도 함께 다리를 건너는 곳
  if (r || c) { // 길 자리를 깎고 돋운다. 산 쪽은 가파르게 깎아 낸 바위 비탈이 남는다
    const a = r ? Math.max(0, Math.abs(r.lat) - HALF - 1.6) : 1e9, b = c ? Math.max(0, dc - ROAD_HALF - 1.6) : 1e9, y = !c || (r && a < b) ? r.y : !r ? c.y : c.y, e = Math.min(a, b), cut = h > y ? .95 : .62; const w1 = smooth(0, 1, 1); let t = h;
    const lim = y - .3 + e * (h > y ? cut * w1 + smooth(6, 30, e) * 1.6 : 0); if (h > y - .3) t = Math.min(h, lim + snoise(x * .11, z * .11) * Math.min(1.6, e * .18)); else t = Math.max(h, y - .3 - e * cut);
    { const k = b < a ? bc : br; if (k < 1) h = lerp(t, h, k); }
    if (m < 5.05) h = Math.min(h, r.y - .95); else if (m < 5.6) h = Math.min(h, r.y - .3); if (dc < 5.05) h = Math.min(h, c.y - .95); else if (dc < 5.6) h = Math.min(h, c.y - .3);
    /* 데크 옆의 산비탈도 비스듬히 깎는다. 가장자리에서 바로 자르면 높은 벽이 선다 */ const cutAt = (y, d, b) => { const u = Math.max(0, d - 5.6); if (h > y - 1.6) h = lerp(h, Math.min(h, y - 1.6 + u * 1.15 + smooth(5, 26, u) * u * .9 + snoise(x * .13, z * .13) * Math.min(1.7, u * .35) + snoise(x * .31, z * .31) * Math.min(.6, u * .15)), b); }; if (br > 0 && m < 90) cutAt(r.y, m, br); if (bc > 0 && dc < 90) cutAt(c.y, dc, bc);
    d = Math.min(m, dc); if (d < 7) forest = 0; if (e < 2) gravel = Math.min(gravel, .2);
  } else d = bil(FD, FN, FC, x, z);
  mask.forest = clamp(forest); mask.paddy = 0; mask.gravel = clamp(gravel); mask.rock = 0; mask.road = d; mask.car = dc; mask.rail = 1e9; mask.river = sd; mask.lat = r ? r.lat : d; mask.s = r ? r.s : 0; mask.wy = z > DAM ? lakes.low : 0; return h;
}
/* ---------- 다리와 데크 ---------- */
const over = (L, s) => { for (const [a, b] of L) if (s > a - 4 && s < b + 4) return smooth(a - 4, a + 3, s) * (1 - smooth(b - 3, b + 4, s)); return 0; }, sideB = bridges.filter((_, k) => KIND[k] === 'side');
export const bridgeAt = (s) => over(bridges, wrapS(s)), sideBridgeAt = (s) => over(sideB, wrapS(s));
/* 길바닥과 난간은 라이딩 영상에서 구간마다 확인한 모습이다. 바닥: 3 회색 아스팔트, 4 붉은 포장, 5 가로 널판 */
/* 8.2 km 뒤쪽은 라이딩 영상의 시각을 거리로 바꿔 잡은 것이라 몇십 m 다를 수 있다 */
const within = (s, L) => L.some(([a, b]) => s > a && s < b), pick = (s, L) => { for (const [e, v] of L) if (s < e) return v; }, RED = [[1958, 2338], [5186, 5824]], PLANK = [[390, 506], [1234, 1292], [6172, 6322], [6552, 6712], [7268, 8042], [9006, 9726], [11182, 11442], [14784, 14850], [22062, 23142]];
/* 길바닥: 1 차도 겸용 다리, 2.7 파란 선 없는 아스팔트, 3 아스팔트, 4 붉은 포장, 4.3 파란 선 없는 붉은 포장, 5 널판 */
export const surfAt = (s) => (s > wideB[0] && s < wideB[1] ? 1 : within(s, PLANK) ? 5 : within(s, RED) ? 4 : s > 16324 && s < 16836 ? 4.3 : s > 8042 && s < 23142 ? 2.7 : 3);
const RAILS = [[8120, 'dark'], [9000, null], [9732, 'dark'], [11178, null], [11446, 'dark'], [11966, 'brown'], [12942, null], [13092, 'white'], [14784, 'pole'], [14850, 'brown'], [16318, 'pole'], [16842, 'white'], [17942, 'pipe'], [20080, 'rope'], [20730, 'silver'], [21148, 'blue'], [21258, null], [22058, 'blue'], [23146, 'flat'], [1e9, 'blue']];
export const railAt = (s) => (s > wideB[0] - 3 && s < wideB[1] + 3 ? null : s > wideB[1] ? pick(s, RAILS) : within(s, PLANK) ? 'brown' : s > 4385 && s < 4514 ? 'blue3' : s > 4230 && s < 5190 ? 'black' : 'blue');
/* 시내 호숫가에서는 물 쪽에 적갈색 보행로가 나란히 간다. 소양강 둑길은 양옆이 흰 경계석이다 */
export const WALK = [[13098, 14778], [14856, 15934]], walkAt = (s) => within(s, WALK), CURB = [[16882, 20070]];
/* 줄지어 선 나무: [시작, 끝, 횡거리, 나무, 간격, 크기] */
export const AVENUES = [[8720, 8990, 7.6, 'larch', 7, 1], [9768, 10168, 8, 'larch', 7, 1], [10438, 10718, -4.4, 'ginkgo', 8, .55], [11996, 12916, 5.2, 'zelkova', 11, 1], [12002, 12916, -5.6, 'oak', 12, .95], [13102, 14754, -6.6, 'maple', 10, 1], [13104, 14754, 5.4, 'zelkova', 9, .9], [14884, 15954, 7.2, 'maple', 9, .75], [17962, 20040, 4.9, 'maple', 9, 1.1], [17968, 20040, -5.4, 'maple', 10, 1.05], [21278, 22038, -6.2, 'zelkova', 10, .95], [23166, 26402, -6.4, 'maple', 11, 1.1], [26442, 26818, 6.6, 'larch', 6.5, 1]];
/* 옛경춘로 차도를 덮은 낙석 방지 터널 두 곳. 신연교에서 잰 시간으로 자리를 옮겼다 */
export const GALLERY = [[6192, 6312, 'post'], [6576, 6684, 'arch']], inGallery = (s, m = 0) => GALLERY.some(([a, b]) => s > a - m && s < b + m);
export const onBridge = (s, m = 0) => (s = wrapS(s), bridges.some(([a, b]) => s > a - m && s < b + m));
export const ditches = new Map(), DITCH = { a: 4.36, b: 4.98, wall: .1, deep: .42 }, ditchAt = () => 0, STOPS = [], stopAt = (u) => u * LENGTH;
export function stripDrop(d) { return d < 3.62 ? -.018 * d : d < 4.3 ? lerp(-.065, -.12, (d - 3.62) / .68) : d < 5.6 ? lerp(-.12, -.29, (d - 4.3) / 1.3) : lerp(-.29, -1.1, (d - 5.6) / 1.6); }
export function ground(x, z) { let h = height(x, z); const r = look(idxM, x, z) >= 0 ? R_ : null, c = look(idxS, x, z) >= 0 ? C_ : null; if (r && !r.end) { const a = canon(r.s, Math.abs(r.lat)); if (a < 7.2 && (a < 4.3 || !onBridge(r.s))) h = Math.max(h, r.y + stripDrop(a)); } if (c && !c.end && Math.abs(c.lat) < 7.2 && !(r && Math.abs(c.lat) > 4.3 && sideBridgeAt(r.s) > 0)) h = Math.max(h, c.y + stripDrop(Math.abs(c.lat))); return h; }
const s1 = {}; export function surface(x, z) { const a = nearMain(x, z, s1); return a ? a.y + stripDrop(canon(a.s, Math.abs(a.lat))) : ground(x, z); }
/* ---------- 이 코스에 없는 것: 철길 ---------- */
export const RAIL_TOP = 3.4, CULV = { half: 4.75, ceil: 4.9, slab: .65, len: 5.7 }, rail = [], railX = [], nearRail = () => null, onRail = () => false, onBallast = () => false, underRail = () => false;
