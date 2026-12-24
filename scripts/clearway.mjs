// 춘천 코스에서 자전거가 지나는 공간(길 중심에서 1.75 m 안, 높이 0.3~2.3 m)에 들어온 고정물을 찾는다: node scripts/clearway.mjs [soyang|uiam]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire(execSync('npm root -g').toString().trim() + '/x.js')('playwright'); }
const course = process.argv[2] || 'soyang', srv = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }); await srv.listen();
const b = await pw.chromium.launch(), p = await b.newPage({ viewport: { width: 200, height: 120 } }); let bad = 1;
try {
  await p.goto(`${srv.resolvedUrls.local[0]}?auto&course=${course}`); await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const hits = await p.evaluate(async () => {
    const G = window.__game; G.paused = true; const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /world\/uiam\.js/.test(n)), { nearMain } = await import(url);
    let sc = G.scene || G.cam || G.camera; while (sc.parent) sc = sc.parent; sc.updateMatrixWorld(true);
    const V = sc.position.constructor, a = new V(), c = new V(), q = new V(), o = {}, hit = {};
    const run = (P, I, n, mt) => { for (let t = 0; t < n; t += 3) for (let e = 0; e < 3; e++) { const i = t + e, j = t + (e + 1) % 3; a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(mt); c.fromBufferAttribute(P, I ? I.getX(j) : j).applyMatrix4(mt); const L = Math.min(40, Math.ceil(a.distanceTo(c) / .6)); for (let k = 0; k < L; k++) { q.lerpVectors(a, c, k / L); const m = nearMain(q.x, q.z, o); if (!m || Math.abs(m.lat) > 1.75) continue; const h = q.y - m.y; if (h > .3 && h < 2.3 && m.s > 60 && m.s < G.LENGTH - 60) { const s = Math.round(m.s / 10) * 10; hit[s] = (hit[s] || 0) + 1; } } } }; // 자전거 자신(점이 백만 개를 넘는다)과 22060 m의 진입 봉은 뺀다. 이음매 앞뒤 60 m는 거리 계산이 어긋나 뺀다
    sc.traverse((m) => { const g = m.geometry, P = g?.attributes.position; if (!m.isMesh || !P?.array?.length || g.isInstancedBufferGeometry || /^terrain/.test(m.material.customProgramCacheKey?.() || '')) return; if (g.attributes.aJ) return; /* 동물 */ const n = g.index ? g.index.count : P.count; if (!m.isInstancedMesh) return n < 9e5 && run(P, g.index, n, m.matrixWorld); if (m.count > 400 || n > 300) return; const im = m.matrixWorld.clone(), w = im.clone(); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, im); run(P, g.index, n, w.multiplyMatrices(m.matrixWorld, im)); } });
    return Object.entries(hit).filter(([s, n]) => n < 1e6 && !(new URLSearchParams(location.search).get('course') === 'uiam' && +s === 22060));
  });
  bad = hits.length; console.log(course + ':', bad ? '길을 막는 물체 ' + hits.map(([s, n]) => `${s} m(${n})`).join(', ') : '길을 막는 물체 없음');
} finally { await b.close(); await srv.close(); }
process.exit(bad ? 1 : 0);
