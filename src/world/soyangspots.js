// 소양강 코스에서 만나는 것: 강을 건너는 다리 네 곳, 소양2교 둘레의 명소, 강변 쉼터. 다리의 자리와 길이는 지도 자료를 따른다
import * as THREE from 'three';
import { Local, canvasTex } from './props.js';
import { data as D, HALF, nearMain, nearCar, gapR } from './uiam.js';
import { frame, height, ground, point, LENGTH } from './route.js';
import { arch, maiden, soyang } from './uiamspots.js';
import { PAVED } from '../core/course.js';
import { lerp, smooth } from '../core/noise.js';

const CON = '#a3a196', DK = '#8b887d', AS = '#4c4e50', STL = '#b4b9b9', q = {}, f = {};
/* 표지판이 알리는 곳 [이름, 거리]와 표지판 자리 */
export const SPAN = { goal: [['소양1교', 377], ['소양3교', 3250], ['솔밭', 6420], ['소양6교', 7268], ['윗샘밭교', 8809], ['신북사거리', 11700], ['우두강둑길', 14340], ['소양3교', 14948], ['소양2교', 17418], ['소양강 처녀상', LENGTH]], signs: [160, 1700, 3480, 5400, 7760, 9500, 10500, 12900, 14600, 16200] };
/* w 폭, up: 길에서 올려다보이는 높이(0이면 길과 같은 높이에서 만난다), east: 동쪽 끝만 길과 같은 높이, ext: 땅 위로 더 이어지는 길이, gap 교각 간격, hue 강철 거더 빛깔 */
const KINDS = [['Soyang 1', { w: 9, up: 0, gap: 22, old: true }], ['Soyang 3', { w: 11, up: 5.4, east: true, ext: 130, gap: 38, hue: '#8f3a30' }], ['Soyang 6', { w: 10.5, up: 6.6, ext: 260, gap: 42, hue: '#3f6b4f' }], ['', { w: 13, up: 6.2, ext: 200, gap: 40, hue: '#3d6388' }]];
const kind = (n) => KINDS.find(([k]) => n.startsWith(k))[1];
/** 다리 하나. 길과 같은 높이로 만나는 다리는 난간이 끊기는 자리를 P.junc에 남긴다 */
function span(P, [name, x0, z0, x1, z1]) {
  const o = kind(name), l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, yaw = Math.atan2(-ux, -uz), xz = (t) => [x0 + ux * t, z0 + uz * t], hit = [];
  for (let t = -60; t < l + 60; t++) { const [x, z] = xz(t), m = nearMain(x, z, q); if (m && Math.abs(m.lat) < 1) { const s = m.s, y = m.y; if (!hit.length || t - hit[hit.length - 1].t > 20) hit.push({ t, s, y }); } }
  if (hit.length < 2) return; const [a, b] = [hit[0], hit[hit.length - 1]], ext = o.ext || 0, flat = (t) => !o.up || (o.east && xz(t)[0] > -900), fa = flat(a.t), fb = flat(b.t); let t0 = fa ? a.t + HALF + .1 : a.t - ext, t1 = fb ? b.t - HALF - .1 : b.t + ext, top;
  const gy = (t) => { const [x, z] = xz(t); return Math.max(.5, ground(x, z)); };
  if (o.east) { const g = fa ? b : a, k = fa ? a : b, hi = g.y + o.up, tg = fa ? t1 : t0, eg = gy(tg) + .2; top = (t) => Math.max(fa === t < g.t || t === g.t ? 0 : gy(t) + .15, lerp(lerp(k.y - .06, hi, smooth(k.t, lerp(k.t, g.t, .85), t)), eg, smooth(g.t + (fa ? 25 : -25), tg, t))); }
  else if (o.up) { const e0 = gy(t0), e1 = gy(t1); top = (t) => { const u = smooth(t0, a.t - 30, t), v = smooth(t1, b.t + 30, t), d = Math.max(a.y, b.y) + o.up + 1.2 * (1 - ((t - (a.t + b.t) / 2) / ((b.t - a.t) / 2)) ** 2); return Math.max(gy(t) + .15, lerp(e0 + .2, lerp(e1 + .2, Math.max(d, a.y + o.up), v), u)); }; }
  else { top = (t) => { const k = (t - t0) / (t1 - t0); return lerp(a.y, b.y, k) - .06 + 1.5 * Math.sin(Math.PI * k) ** 2 * smooth(0, .12, k) * smooth(1, .88, k); }; }
  for (const h of [a, b]) if (flat(h.t)) P.junc.push([h.s, o.w / 2 + 1.4]);
  const n = Math.ceil((t1 - t0) / 12), S = (t1 - t0) / n;
  /* 난간은 자전거길 앞에서 멈춘다. 길이 비스듬히 지나면 양쪽 끝나는 자리가 다르다 */ const stop = (d, h, k) => { if (!flat(h.t)) return k > 0 ? t0 : t1; const side = (t, e) => { const [x, z] = xz(t), m = nearMain(x - uz * e, z + ux * e, q); return m ? m.lat : 0; }, g = Math.sign(side(h.t + k * 14, 0)), e = d * (o.w / 2 + .22); let t = h.t + k * 14; for (let i = 0; i < 120 && side(t, e) * g > HALF + .55; i++) t -= k * .25; return t; }, ends = [-1, 1].map((d) => [stop(d, a, 1), stop(d, b, -1)]);
  for (let i = 0; i < n; i++) { const t = t0 + (i + .5) * S, y0 = top(t - S / 2), y1 = top(t + S / 2), y = (y0 + y1) / 2, R = Math.atan2(y1 - y0, S), [x, z] = xz(t), L = new Local(P.bag, x, y, z, yaw), N = S + .12, low = y - gy(t) < 1.2 && o.up; P.foot.push([x, z, o.w / 2 + 1]);
    L.box(AS, 0, -.1, 0, o.w, .2, N, R); L.box('#c9a53c', 0, .012, 0, .14, .02, N, R); if (o.w > 9.5) for (const d of [-1, 1]) L.box('#d5d6d1', d * (o.w / 2 - 1.1), .012, 0, .12, .02, N, R);
    L.box(DK, 0, -.55, 0, o.w + .9, .7, N, R); if (!low) for (const d of o.w > 9.5 ? [-3.6, 0, 3.6] : [-2.8, 2.8]) L.box(o.hue || CON, d, -1.7, 0, o.old ? .7 : 1.5, 1.7, N, R); if (low) L.box('#77766a', 0, -2.4, 0, o.w + 2.6, 3.4, N, R);
    if (y - gy(t) < .9) PAVED.push([x, z, ux, uz, S / 2 + .2, o.w / 2 + .6]);
    for (const d of [-1, 1]) { const e = d * (o.w / 2 + .22), [ea, eb] = ends[d > 0 ? 1 : 0], ta = Math.max(t - S / 2, ea), tb = Math.min(t + S / 2, eb), N = tb - ta + .12, dz = t - (ta + tb) / 2, dy = -dz * Math.sin(R), cut = N < S; if (tb - ta < .3) continue;
      if (o.old) { L.box('#b0ab9c', e, .98 + dy, dz, .34, .2, N, R); L.box('#a5a091', e, .1 + dy, dz, .34, .3, N, R); for (let k = 0; k < 8; k++) if (!cut || Math.abs((k - 3.5) * S / 8 - dz) < N / 2) L.box('#aaa596', e, .54, (k - 3.5) * S / 8, .2, .7, .34); } // 옛 다리의 콘크리트 난간
      else { L.box('#a5a298', e, .22 + dy, dz, .36, .62, N, R); for (const h of [.82, 1.14]) L.box(STL, e, h + dy, dz, .08, .1, N, R); for (const k of [-.33, 0, .33]) if (!cut || Math.abs(k * S - dz) < N / 2) L.box(STL, e, .8, k * S, .1, .8, .1); }
      if (i % 3 === 1) { L.cyl('#c9cdcc', d * (o.w / 2 + .1), 4.4, 0, .08, 8.6); L.box('#c9cdcc', d * (o.w / 2 - .9), 8.6, 0, 2.1, .09, .12); L.box('#eceeeb', d * (o.w / 2 - 1.9), 8.55, 0, .6, .1, .26); } } }
  for (let t = t0 + o.gap / 2; t < t1 - 6; t += o.gap) { const [x, z] = xz(t), m = nearMain(x, z, q), y = top(t), g = height(x, z) - 1.5; if (m && Math.abs(m.lat) < 6) continue; const c = nearCar(x, z, f); if (c && Math.abs(c.lat) < 6.5) continue; if (y - g < 3.2) continue; const L = new Local(P.bag, x, 0, z, yaw), w = o.w / 2 - 1.6;
    L.box(CON, 0, y - 3.1, 0, o.w + .4, 1.2, 2); if (o.old) for (const d of [-w, 0, w]) L.cyl('#969284', d, (y - 3.5 + g) / 2, 0, .62, y - 3.5 - g); else for (const d of [-w * .7, w * .7]) L.cyl('#9b988c', d, (y - 3.6 + g) / 2, 0, 1.05, y - 3.6 - g); }
  for (const h of [a, b]) if (flat(h.t)) { const c = gapR(h.s), p = frame(h.s, {}), L = new Local(P.bag, p.x, p.y, p.z, p.yaw), w = Math.max(.6, (c - HALF) * 2 + .5); if (c < 9) { { const k = HALF + w / 2 - .1; PAVED.push([p.x + p.rx * k, p.z + p.rz * k, p.rx, p.rz, w / 2 + .2, o.w / 2 + .7]); } const v = nearCar(p.x + p.rx * 7, p.z + p.rz * 7, {}), dy = v ? v.y - p.y : 0; L.box(AS, HALF + w / 2 - .1, -.2 + dy / 2, 0, w, .3, o.w + 1, 0, 0, Math.atan2(dy, w)); } for (let k = -3; k <= 3; k++) L.box('#dcddd8', 0, .014, k * o.w / 8, HALF * 1.9, .02, .5); } // 자전거길 위의 횡단 표시와 차도로 이어지는 바닥
}
export function cross(P) { P.junc = []; for (const b of D.over) span(P, b); }

/* 강변 쉼터 */
function rest(P) {
  const at = (s, lat) => { const p = point(s, lat, {}), g = frame(s, {}), L = new Local(P.bag, p.x, ground(p.x, p.z), p.z, g.yaw); P.foot.push([p.x, p.z, 1.6]); return L; };
  for (const s of [1240, 2380, 4150, 6300, 8240, 10380, 11900, 14480, 15300, 16500, 16900]) { const L = at(s, -4.6), side = -1; L.box('#6d4a34', 0, .46, 0, .46, .07, 1.7); L.box('#6d4a34', -side * .24, .78, 0, .06, .34, 1.7, 0, 0, side * .18); for (const d of [-.65, .65]) L.box('#55595a', 0, .22, d, .4, .44, .07); }
  for (const s of [2060, 5480, 10640, 15650]) { const L = at(s, -8.2); P.foot[P.foot.length - 1][2] = 3.4; L.box('#a5a298', 0, -.3, 0, 4.4, .9, 4.4); for (const a of [-1.7, 1.7]) for (const b of [-1.7, 1.7]) L.cyl('#6d4a34', a, 1.4, b, .11, 2.6); L.put(new THREE.ConeGeometry(1, 1, 4), '#4b5254', 0, 3.4, 0, 0, Math.PI / 4, 0, 3.7, 1.5, 3.7); L.box('#6d4a34', 1.2, .58, 0, .44, .08, 3); L.box('#6d4a34', -1.2, .58, 0, .44, .08, 3); } // 정자
}
/* 솔밭의 초승달 조형물과 우두산 데크 앞 속도 안내판 */
function marks(P) {
  { const p = point(6560, -9.5, {}), g = frame(6560, {}), L = new Local(P.bag, p.x, ground(p.x, p.z), p.z, g.yaw + .5); P.foot.push([p.x, p.z, 2.6]); L.box('#a5a298', 0, .1, 0, 2.6, .4, 1.4); for (let k = 0; k < 18; k++) { const u = -2.2 + k / 17 * 4.4, w = .12 + .42 * Math.cos(u / 2.2 * 1.5); L.box('#d9c06a', Math.cos(u) * 1.7 * -1 + .3, 2.1 + Math.sin(u) * 1.7, 0, w, .46, .3, 0, 0, -u); } }
  { const p = point(13296, -2.95, {}), g = frame(13296, {}), L = new Local(P.bag, p.x, ground(p.x, p.z), p.z, g.yaw); P.foot.push([p.x, p.z, .8]); L.cyl('#8f9597', 0, 1.35, 0, .035, 2.7); P.hang(L, P.signMesh(canvasTex(256, 340, (c, w, h) => { c.fillStyle = '#f2f3ee'; c.fillRect(0, 0, w, h); c.fillStyle = '#23538f'; c.fillRect(8, 8, w - 16, h - 16); c.fillStyle = '#f2f3ee'; c.textAlign = 'center'; c.font = '600 46px "Pretendard Variable", sans-serif'; c.fillText('제한속도', w / 2, 90); c.font = '700 120px "Pretendard Variable", sans-serif'; c.fillText('10', w / 2, 210); c.font = '600 46px "Pretendard Variable", sans-serif'; c.fillText('km/h', w / 2, 285); }), .6, .8), 0, 2.2, .05); }
}
export function spots(P) { arch(P, 17418); maiden(P, -2767, 1896, { x: -2756, z: 1932, y: 3.8 }); soyang(P, [-2939, 1964], [-2922, 1820]); rest(P); marks(P); }
