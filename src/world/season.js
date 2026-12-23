// 계절: 한국 남부 시골의 4월 중순, 7월 하순, 10월, 1월을 기준으로 한 식생·지면 색과 밀도
import * as THREE from 'three';
import { rng } from '../core/noise.js';
const v3 = (a) => new THREE.Vector3(...a), v4 = (a) => new THREE.Vector4(...a);
/* 나무: [잎 색, 남길 잎 비율, 잎 그림(없으면 원래 잎)]. 순서와 이름은 trees.js의 SP를 따른다. maple은 마을 벚나무이자 산벚이다 */
export const SEASONS = {
  spring: { label: '봄', el: 3, trees: { redpine: [[.72, .79, .55], 1], oak: [[1.22, 1.22, .50], .62], zelkova: [[1.18, 1.26, .56], .62], sapling: [[1.22, 1.30, .54], .7], maple: [[1, .87, .90], 1, 'blossom'], ginkgo: [[1.25, 1.36, .56], .55, 'leaf_ash'], larch: [[1.02, 1.24, .55], .85], shrub: [[1, 1, 1], 1, 'blossom'] },
    grass: [1.02, 1.30, .36, .62], dry: [.55, 0], far: [.155, .225, .06], high: { grass: .8, tall: .62, rice: .74, cosmos: .72, reed: .55, daisy: .7 }, riceTo: .21, rice: [.42, .92, .20, .92], petal: [[.92, .70, .035], [.93, .66, .03]], ground: [.98, 1.22, .42, .55], sky: 1 },
  summer: { label: '여름', el: 11, trees: { redpine: [[.60, .69, .48], 1], oak: [[.62, .74, .42], 1], zelkova: [[.64, .79, .42], 1], sapling: [[.70, .86, .44], 1], maple: [[.66, .80, .42], 1, 'leaf_ash'], ginkgo: [[.80, 1.0, .42], 1, 'leaf_ash'], larch: [[.60, .76, .44], 1], shrub: [[.66, .82, .42], 1] },
    grass: [.62, 1.22, .24, .74], dry: [.22, 0], far: [.115, .195, .042], high: { grass: 1.18, tall: 1.16, rice: .92, cosmos: .9, reed: .9, daisy: 1.35 }, riceTo: 9, rice: [.40, 1.0, .15, .96], petal: [[.95, .56, .02], [.93, .92, .88]], ground: [.66, 1.14, .30, .72], sky: 1.12 },
  autumn: { label: '가을', el: 0, trees: {}, grass: [1, 1, 1, 0], dry: [1, 0], far: [.17, .2, .065], high: {}, riceTo: 9, rice: [1, 1, 1, 0], petal: null, ground: [1, 1, 1, 0], sky: 1 },
  winter: { label: '겨울', el: -17, trees: { redpine: [[.60, .56, .50], .62], oak: [[.60, .53, .47], .42, 'twig'], zelkova: [[.58, .52, .48], .46, 'twig'], sapling: [[.64, .56, .48], .5, 'twig'], maple: [[.50, .44, .43], .5, 'twig'], ginkgo: [[.60, .56, .50], .36, 'twig'], larch: [[.68, .56, .44], .6, 'twig'], shrub: [[.62, .54, .44], .7, 'twig'] },
    grass: [1.42, 1.14, .74, .92], dry: [.6, .35], far: [.30, .25, .165], high: { grass: .55, tall: .74, rice: .24, cosmos: 0, reed: .95, daisy: 0 }, riceTo: 9, rice: [1.25, 1.02, .66, .9], petal: null, ground: [1.34, 1.12, .76, .82], sky: .96 },
};
export const SEASON_KEYS = Object.keys(SEASONS);
/* 셰이더가 함께 쓰는 값. uSea는 봄·여름·가을·겨울 중 하나만 1 */
export const S = { uSea: { value: v4([0, 0, 1, 0]) }, uTg: { value: v4([1, 1, 1, 0]) }, uGc: { value: v4([1, 1, 1, 0]) }, uRc: { value: v4([1, 1, 1, 0]) }, uGd: { value: new THREE.Vector2(1, 0) }, uGf: { value: v3([.17, .2, .065]) }, uRt: { value: 9 }, uPa: { value: v4([0, 0, 0, 0]) }, uPb: { value: v4([0, 0, 0, 0]) }, high: Object.fromEntries(['grass', 'tall', 'rice', 'cosmos', 'reed', 'daisy'].map((k) => [k, { value: 1 }])) };
export function applySeason(key) {
  const s = SEASONS[key], i = SEASON_KEYS.indexOf(key); S.uSea.value.set(+(i === 0), +(i === 1), +(i === 2), +(i === 3)); S.uTg.value.set(...s.ground); S.uGc.value.set(...s.grass); S.uRc.value.set(...s.rice); S.uGd.value.set(...s.dry); S.uGf.value.set(...s.far); S.uRt.value = s.riceTo;
  for (const [u, c] of [[S.uPa, 0], [S.uPb, 1]]) u.value.set(...(s.petal ? s.petal[c] : [0, 0, 0]), s.petal ? 1 : 0); for (const k in S.high) S.high[k].value = s.high[k] ?? 1;
}
/** 나무 한 그루의 색 변화 [r, g, b]. k: 그루마다 다른 난수, au: 단풍이 드는 정도, kind: 0 숲, 1 진달래, 2 개나리, 3 메타세쿼이아 */
export function treeTone(key, sp, k, au, kind) {
  const n = SP_NAMES[sp]; let r = .82 + .36 * k, g = .84 + .3 * ((k * 7.3) % 1);
  if (kind === 3 && key === 'autumn') return [2.5 + .5 * k, .86 + .16 * k, .50]; // 메타세쿼이아 단풍
  if (key === 'autumn') { if (au > 0) { r *= 1 + au * 2.6; g *= 1 - au * .15; } return [r, g, Math.min(r, g) * .95]; }
  if (key === 'spring') { if (n === 'shrub') return kind === 1 ? [.92, .36 + .14 * k, .66] : kind === 2 ? [.86, .64 + .1 * k, .07] : [.52 + .2 * k, .66 + .2 * k, .20]; if (n === 'maple') { const w = .9 + .14 * k; return [w, w * (.93 + .07 * ((k * 5.1) % 1)), w * (.95 + .05 * ((k * 5.1) % 1))]; } if (n !== 'redpine') { r *= 1 + .22 * Math.max(0, au); g *= 1 + .1 * Math.max(0, au); } return [r, g, Math.min(r, g) * .95]; }
  if (key === 'winter') { const q = n === 'redpine' ? .84 + .3 * k : .78 + .4 * k; return [q, q, q]; }
  const q = .84 + .3 * k; return [q * (.94 + .12 * ((k * 7.3) % 1)), q, q * .92];
}
const SP_NAMES = ['redpine', 'oak', 'zelkova', 'sapling', 'maple', 'ginkgo', 'larch', 'shrub'];

/* 투명한 화소에도 같은 색을 채워, 멀리서 가장자리가 검게 번지지 않게 한다 */
function leafCanvas(draw, fill) {
  const c = document.createElement('canvas'), W = c.width = c.height = 512, g = c.getContext('2d', { willReadFrequently: true }); draw(g, W, rng(31)); const d = g.getImageData(0, 0, W, W), p = d.data, out = new Uint8Array(p.length);
  for (let i = 0; i < p.length; i += 4) { const a = p[i + 3]; for (let k = 0; k < 3; k++) out[i + k] = a > 8 ? p[i + k] : fill[k]; out[i + 3] = a; }
  const t = new THREE.DataTexture(out, W, W); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** 가지 하나를 그리며 지나간 점을 돌려준다 */
function twigs(g, W, r, col, wide, fork, depth = 3) {
  const pts = []; g.lineCap = 'round'; const go = (x, y, a, len, w, dep) => { let px = x, py = y; const n = 7; for (let i = 1; i <= n; i++) { a += (r() - .5) * .34; const nx = px + Math.cos(a) * len / n, ny = py + Math.sin(a) * len / n; g.strokeStyle = col(r()); g.lineWidth = Math.max(1.7, w * (1 - .5 * i / n)); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); px = nx; py = ny; if (px < 14 || py < 14 || px > W - 14 || py > W - 14) return; pts.push([px, py]); if (dep && i > 1) for (const s of [1, -1]) if (r() < fork) go(px, py, a + s * (.5 + r() * .5), len * (depth < 3 ? .74 - .07 * i : .62 - .05 * i) * (.7 + .5 * r()), w * .58, dep - 1); } };
  for (let i = 0; i < 6; i++) go(W / 2, W / 2, i * 1.047 + r() * .5, W * .47, wide, depth); return pts; // 잎 그림과 같이 가운데서 사방으로 뻗는다
}
export const makeSeasonLeaves = () => ({
  twig: leafCanvas((g, W, r) => twigs(g, W, r, (k) => `rgb(${150 + k * 40 | 0},${132 + k * 36 | 0},${116 + k * 34 | 0})`, 3.4, .4, 2), [160, 142, 126]),
  blossom: leafCanvas((g, W, r) => {
    const pts = twigs(g, W, r, (k) => `rgb(${96 + k * 20 | 0},${74 + k * 16 | 0},${66 + k * 14 | 0})`, 5, .5);
    for (let i = 0; i < 640; i++) { const p = pts[(r() * pts.length) | 0], x = p[0] + (r() - .5) * 44, y = p[1] + (r() - .5) * 44, R = 7.5 + r() * 5, a0 = r() * 6.28, sq = .6 + r() * .4, w = 226 + r() * 29 | 0; g.save(); g.translate(x, y); g.rotate(a0); g.scale(1, sq);
      for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.fillStyle = `rgb(${w},${w - 5 - r() * 12 | 0},${w - 2 - r() * 9 | 0})`; g.beginPath(); g.ellipse(Math.cos(a) * R * .56, Math.sin(a) * R * .56, R * .52, R * .4, a, 0, 6.3); g.fill(); } g.fillStyle = 'rgb(206,150,150)'; g.beginPath(); g.arc(0, 0, R * .17, 0, 6.3); g.fill(); g.restore(); }
  }, [236, 226, 229]),
});
