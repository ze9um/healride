// 산에 가린 물체 거르기: 카메라에서 사방으로 땅 높이를 훑어 방향·거리별 능선 각도를 적어 두고, 그 아래로 완전히 숨는 것은 그리지 않는다.
const N = 128, K = 36, D0 = 60, G = 1.115, C = 16, dist = Array.from({ length: K }, (_, k) => D0 * G ** k);
export class Horizon {
  /** hs(x, z): 8 m 격자 땅 높이. 가리는 쪽은 칸 안의 가장 낮은 값으로 낮춰 잡는다 */
  constructor(world, hs) {
    this.w = world; const n = this.n = world / C, q = new Float32Array((n * 2 + 1) ** 2), m = n * 2 + 1; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) q[j * m + i] = hs(i, j);
    this.g = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 1e9; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) v = Math.min(v, q[(j * 2 + b) * m + i * 2 + a]); this.g[j * n + i] = v; }
    this.t = new Float32Array(N * K); this.x = 1e9; this.y = 0; this.z = 0; this.ver = 0; this.on = true;
  }
  update(p) {
    if (Math.abs(p.x - this.x) + Math.abs(p.z - this.z) < 6 && Math.abs(p.y - this.y) < 1.5) return; this.x = p.x; this.y = p.y; this.z = p.z; this.ver++; const { g, n, t, w } = this, e = p.y + 3;
    for (let b = 0; b < N; b++) { const a = b / N * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); let top = -9; for (let k = 0; k < K; k++) { const d = dist[k], i = Math.floor((p.x + s * d + w / 2) / C), j = Math.floor((p.z + c * d + w / 2) / C); if (i >= 0 && j >= 0 && i < n && j < n) { const v = (g[j * n + i] - e) / (d + C); if (v > top) top = v; } t[b * K + k] = top; } }
  }
  /** 중심 (x, z), 반지름 r, 꼭대기 top인 물체가 능선 뒤에 완전히 숨는가 */
  hides(x, z, r, top) {
    if (!this.on) return false; const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), near = d - r - 6; if (near < 160) return false; const k = Math.min(K - 1, Math.floor(Math.log(near / D0) / Math.log(G))), up = top - this.y + 3, v = up / (up > 0 ? near : d + r), half = Math.asin(Math.min(1, (r + 6) / d)), a = Math.atan2(dx, dz) / (Math.PI * 2) * N, h = half / (Math.PI * 2) * N;
    for (let b = Math.floor(a - h); b <= Math.ceil(a + h); b++) if (this.t[((b % N + N) % N) * K + k] <= v + .004) return false; return true;
  }
}
