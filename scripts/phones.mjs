// 폰 화면 크기별로 버튼이 화면 밖으로 나가거나 겹치는지 본다: node scripts/phones.mjs [ko|en] [사진 폴더]
import { createServer } from 'vite'; import { createRequire } from 'node:module';
let pw; try { pw = await import('playwright-core'); } catch { pw = createRequire('/')('playwright'); }
const lang = process.argv[2] || 'ko', out = process.argv[3];
// 이름, 가로, 세로, 위 여백(카메라·시계), 아래 여백(홈 막대)
const P = [['iPhone SE 1', 320, 568, 0, 0], ['iPhone SE', 375, 667, 0, 0], ['SE 사파리', 375, 548, 0, 0], ['iPhone 13 mini', 375, 812, 50, 34], ['iPhone 16', 393, 852, 59, 34], ['iPhone 16 사파리', 393, 660, 0, 0], ['iPhone 16 홈화면', 393, 852, 59, 34, 1], ['iPhone Air', 420, 912, 68, 34], ['iPhone 16 Pro Max', 440, 956, 62, 34], ['갤럭시 S24', 360, 780, 32, 0], ['갤럭시 S24 크롬', 360, 664, 0, 0], ['갤럭시 S24 Ultra', 412, 915, 36, 24], ['픽셀 9', 412, 923, 50, 24], ['보급형', 360, 640, 0, 0], ['폴드 접음', 344, 882, 34, 24], ['폴드 펼침', 768, 884, 30, 24], ['플립', 412, 1004, 38, 24]];
const srv = await createServer({ server: { port: +process.env.PORT || 5230, host: '127.0.0.1' }, logLevel: 'error' }); await srv.listen();
const b = await pw.chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); let bad = 0;
const run = async (stage) => { const c = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, locale: lang === 'en' ? 'en-US' : 'ko-KR' }), p = await c.newPage(), cdp = await c.newCDPSession(p);
  p.on('pageerror', (e) => { bad++; console.log('ERR', e.message); }); await p.goto(`http://127.0.0.1:${+process.env.PORT || 5230}/?ratio=.35&lang=${lang}&course=country`); await p.waitForSelector('#start:not([hidden])');
  if (stage === '주행') { await p.tap('#go'); await p.waitForFunction(() => window.__game && !document.getElementById('hud').hidden, null, { timeout: 80000 }); await p.evaluate(() => { __game.paused = true; const s = document.createElement('style'); s.textContent = '#fork{opacity:1!important}#fade{display:none}#note{display:none}'; document.head.append(s); }); }
  for (const [n, w, h, t, m, home] of P) for (const land of [0, 1]) { const W = land ? h : w, H = land ? w : h, tag = `${n}${land ? ' 가로' : ''}`; await p.setViewportSize({ width: W, height: H });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: land ? { top: 0, left: t, right: t, bottom: m ? 21 : 0 } : { top: t, bottom: m, left: 0, right: 0 } });
    await p.evaluate(([on, f]) => { const r = document.documentElement; r.style.setProperty('--full', f + 'px'); r.classList.toggle('home', on); dispatchEvent(new Event('resize')); }, [!!home, H]); await p.waitForTimeout(90);
    const r = await p.evaluate(([W, H, T, L, B, stage, home]) => { const sel = stage === '주행' ? ['#fork', '#b-full', '#touch button', '.read', '.ctl button'] : ['#lang button', '#out a', '#start h1 img', '#course button', '#how li', '#go'], E = [];
      for (const s of sel) document.querySelectorAll(s).forEach((e) => { const q = e.getBoundingClientRect(), v = getComputedStyle(e); if (q.width > 2 && v.display !== 'none' && v.visibility !== 'hidden') E.push([e.id || e.dataset.k || (s + ' ' + e.textContent.trim().slice(0, 6)), q.left, q.top, q.right, q.bottom]); });
      const o = [], full = document.getElementById('view').getBoundingClientRect(); if (Math.abs(full.width - W) > 1 || Math.abs(full.height - H) > 1) o.push(`화면을 못 채움 ${full.width}×${full.height}`);
      const st = document.getElementById('start'), scroll = stage !== '주행' && st.scrollHeight > st.clientHeight + 1 && getComputedStyle(st).overflowY === 'auto';
      for (const a of E) { if (a[1] < L - .5 || a[3] > W - L + .5 || a[2] < T - .5 || (!scroll && a[4] > H - (B ? 8 : 0) + .5)) o.push(`${a[0]} 밖으로 (${a.slice(1).map(Math.round)})`); }
      for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const a = E[i], c = E[j], x = Math.min(a[3], c[3]) - Math.max(a[1], c[1]), y = Math.min(a[4], c[4]) - Math.max(a[2], c[2]); if (x > 1.5 && y > 1.5) o.push(`${a[0]} × ${c[0]} 겹침 ${Math.round(x)}×${Math.round(y)}`); } return o; }, [W, H, land ? 0 : t, land ? t : 0, m, stage, home]);
    if (r.length) { bad++; console.log(`[${stage}] ${tag} ${W}×${H}: ${r.join(' | ')}`); }
    if (out) await p.screenshot({ path: `${out}/${stage === '주행' ? 'r' : 's'}_${P.findIndex((q) => q[0] === n)}_${land}.png`, timeout: 60000 }); }
  await c.close(); };
try { await Promise.all([run('시작'), run('주행')]); } catch (e) { bad++; console.log('ERR', e.message.slice(0, 300)); }
console.log(bad ? `문제 ${bad}건` : `폰 ${P.length}종 세로·가로 모두 통과 (${lang})`); await b.close(); await srv.close(); process.exit(bad ? 1 : 0);
