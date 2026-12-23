// 거리별 단순화: 정점은 그대로 두고 색인만 덧붙여, 그릴 때 쓸 구간(drawRange)을 고른다.
/** cell 크기의 칸마다 정점 하나로 모은 단계를 더한다. keepN: 법선 방향이 다르면 따로 남겨 얇은 물체를 지킨다 */
export function addLevel(g, cell, keepN = true) {
  const P = g.attributes.position.array, N = g.attributes.normal?.array, n = P.length / 3, L = g.userData.lv ||= [[0, g.index.count]], src = g.index.array, id = new Int32Array(n), map = new Map(), q = (v) => (v > .5 ? 2 : v < -.5 ? 0 : 1); let m = 0;
  g.computeBoundingBox(); const b = g.boundingBox.min, D = 65536;
  for (let i = 0; i < n; i++) { const a = i * 3, k = (Math.floor((P[a] - b.x) / cell) * D + Math.floor((P[a + 2] - b.z) / cell)) * 1024 * 27 + Math.min(1023, Math.floor((P[a + 1] - b.y) / cell)) * 27 + (keepN && N ? q(N[a]) * 9 + q(N[a + 1]) * 3 + q(N[a + 2]) : 0); let c = map.get(k); if (c === undefined) map.set(k, c = m++); id[i] = c; }
  const s = new Float64Array(m * 4), best = new Float64Array(m).fill(1e18), rep = new Int32Array(m);
  for (let i = 0; i < n; i++) { const a = i * 3, c = id[i] * 4; s[c] += P[a]; s[c + 1] += P[a + 1]; s[c + 2] += P[a + 2]; s[c + 3]++; }
  for (let i = 0; i < n; i++) { const a = i * 3, j = id[i], c = j * 4, w = s[c + 3], d = (P[a] - s[c] / w) ** 2 + (P[a + 1] - s[c + 1] / w) ** 2 + (P[a + 2] - s[c + 2] / w) ** 2; if (d < best[j]) { best[j] = d; rep[j] = i; } }
  const out = []; for (let i = 0; i < L[0][1]; i += 3) { const x = id[src[i]], y = id[src[i + 1]], z = id[src[i + 2]]; if (x !== y && y !== z && x !== z) out.push(rep[x], rep[y], rep[z]); }
  return addIndex(g, out);
}
export function addIndex(g, extra) {
  const L = g.userData.lv ||= [[0, g.index.count]], old = g.index.array, all = new old.constructor(old.length + extra.length); all.set(old); all.set(extra, old.length);
  const at = g.index.clone(); at.array = all; at.count = all.length; g.setIndex(at); L.push([old.length, extra.length]); g.setDrawRange(...L[0]); return g;
}
/** pick(카메라)는 화면용 단계, sh는 그림자용 단계, count()는 그림자에 넣을 인스턴스 수 */
export function useLods(m, pick, sh = 0, count = null) {
  const g = m.geometry, L = g.userData.lv || [[0, g.index.count]], at = (i) => { const r = L[Math.min(L.length - 1, i)]; g.setDrawRange(r[0], r[1]); }; let c0 = 0;
  m.onBeforeRender = (r, s, cam) => at(pick ? pick(cam) : 0);
  m.onBeforeShadow = () => { at(sh); if (count) { c0 = m.count; m.count = count(); } };
  m.onAfterShadow = () => { at(0); if (count) m.count = c0; };
  return m;
}
