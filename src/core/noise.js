// 시드 고정 난수 + 2D 심플렉스 노이즈
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash2 = (x, y) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const P = new Uint8Array(512), GX = new Float32Array(512), GY = new Float32Array(512);
{
  const r = rng(20261), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) { P[i] = p[i & 255]; const a = (P[i] / 256) * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
}
const F = 0.5 * (Math.sqrt(3) - 1), G = (3 - Math.sqrt(3)) / 6;
export function snoise(x, y) {
  const s = (x + y) * F, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G;
  const x0 = x - i + t, y0 = y - j + t, i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
  const x1 = x0 - i1 + G, y1 = y0 - j1 + G, x2 = x0 - 1 + 2 * G, y2 = y0 - 1 + 2 * G;
  const ii = i & 255, jj = j & 255;
  let n = 0, k, q;
  k = 0.5 - x0 * x0 - y0 * y0; if (k > 0) { q = P[ii + P[jj]]; k *= k; n += k * k * (GX[q] * x0 + GY[q] * y0); }
  k = 0.5 - x1 * x1 - y1 * y1; if (k > 0) { q = P[ii + i1 + P[jj + j1]]; k *= k; n += k * k * (GX[q] * x1 + GY[q] * y1); }
  k = 0.5 - x2 * x2 - y2 * y2; if (k > 0) { q = P[ii + 1 + P[jj + 1]]; k *= k; n += k * k * (GX[q] * x2 + GY[q] * y2); }
  return n * 99;
}
export function fbm(x, y, o = 4) {
  let a = 0.5, s = 0;
  for (let i = 0; i < o; i++) { s += a * snoise(x, y); x = x * 2.03 + 17.3; y = y * 2.03 - 9.1; a *= 0.5; }
  return s;
}
// 능선 노이즈 0..1 (산줄기)
export function ridged(x, y, o = 5) {
  let a = 0.5, s = 0, w = 1;
  for (let i = 0; i < o; i++) {
    const q = snoise(x, y); let n = 1.045 - Math.sqrt(q * q + .012); n = n * n * w; w = Math.min(1, n * 1.6);
    s += a * n; x = x * 2.07 + 31.7; y = y * 2.07 + 11.9; a *= 0.4;
  }
  return s;
}
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
