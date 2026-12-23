// 유튜브 실시간 라이브: 게임을 창 없이 계속 달리게 하고 화면과 소리를 바로 송출한다. 쓰는 법은 LIVE.md
//   node scripts/live.mjs                               송출 시작 (방송 키는 live/key.txt)
//   node scripts/live.mjs --file test.mp4 --minutes 1   유튜브 대신 파일로 저장해 확인
// 선택: --minutes N(N분 뒤 끝), --scene N(장면을 바꾸는 간격, 기본 20분), --headed(창을 띄움)
import { spawn, spawnSync } from 'node:child_process'; import { existsSync, readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const ROOT = new URL('..', import.meta.url).pathname, rest = process.argv.slice(2), E = process.env, MAC = process.platform === 'darwin';
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1] === undefined || rest[i + 1].startsWith('--') ? true : rest[i + 1]; }, say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a), die = (m) => { console.error(m); process.exit(1); }, nap = (ms) => new Promise((r) => setTimeout(r, ms));
const W = +(E.LIVE_W || 1920), H = Math.round(W * 9 / 16), FPS = 30, KBPS = +(E.LIVE_KBPS || 8000), SCENE = +opt('scene', 20) * 60000, FILE = opt('file', ''), END = opt('minutes', 0) ? Date.now() + opt('minutes', 0) * 60000 : Infinity, RENEW = 11.5 * 3600000;
const kf = ROOT + 'live/key.txt', key = (E.YT_KEY || (existsSync(kf) ? readFileSync(kf, 'utf8') : '')).trim(), hide = (s) => key ? s.replaceAll(key, '****') : s; if (!FILE && !key) die('방송 키가 없습니다. live/key.txt에 한 줄로 저장하세요');
const TARGET = FILE || `${E.YT_URL || 'rtmps://a.rtmps.youtube.com/live2'}/${key}`;
{ const r = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }); if (r.error) die('ffmpeg가 없습니다. 맥에서는 brew install ffmpeg'); var HW = MAC && /h264_videotoolbox/.test(r.stdout); }
/* 한 해가 흐르는 순서. [계절, 시간, 날씨] 겨울의 rain은 눈 */
const SHOTS = [['spring', 'morning', 'clear'], ['spring', 'day', 'clear'], ['spring', 'day', 'rain'], ['spring', 'sunset', 'clear'], ['summer', 'morning', 'clear'], ['summer', 'day', 'wind'], ['summer', 'day', 'rain'], ['summer', 'sunset', 'clear'], ['autumn', 'morning', 'clear'], ['autumn', 'day', 'clear'], ['autumn', 'day', 'cloud'], ['autumn', 'sunset', 'clear'], ['winter', 'morning', 'clear'], ['winter', 'day', 'cloud'], ['winter', 'day', 'rain'], ['winter', 'sunset', 'clear']];
let at = Math.max(0, Math.min(SHOTS.length - 1, +opt('from', 1) - 1)), stop = false, srv, browser, page, dead = '', enc = null;

/* 브라우저: 게임을 띄우고 화면·소리 묶음을 만든다 */
async function open(url) {
  await browser?.close().catch(() => {}); dead = ''; const { chromium } = createRequire(import.meta.url)('playwright-core');
  browser = await chromium.launch({ ...(E.CHROME_PATH ? { executablePath: E.CHROME_PATH } : { channel: 'chrome' }), headless: !opt('headed', false), handleSIGINT: false, handleSIGTERM: false, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(MAC ? ['--use-angle=metal'] : E.LIVE_SOFT ? [] : ['--use-angle=vulkan', '--enable-gpu'])] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: 'ko-KR' }); page = await ctx.newPage(); page.on('pageerror', (e) => say('게임 오류', e.message)); page.on('crash', () => { dead = '탭이 멈춤'; }); browser.on('disconnected', () => { dead ||= '브라우저가 꺼짐'; });
  await page.exposeFunction('liveChunk', (id, t) => { if (enc?.id === id && enc.p.stdin.writable) { enc.got = Date.now(); enc.p.stdin.write(Buffer.from(t, 'base64')); } });
  const [sea, time, wx] = SHOTS[at]; await page.goto(`${url}?ratio=${E.LIVE_RATIO || 1}&season=${sea}&time=${time}&weather=${wx}`); await page.waitForFunction(() => window.__game && !document.getElementById('start').hidden, null, { timeout: 180000 });
  const gpu = await page.evaluate(async () => {
    const G = window.__game; G.start(); for (let k = 0; k < 50 && !G.snd.an; k++) await new Promise((r) => setTimeout(r, 100)); G.snd.vol = .8; G.snd.applyVol(); await G.snd.ctx.resume(); const to = G.snd.ctx.createMediaStreamDestination(); G.snd.an.connect(to); const v = document.getElementById('view').captureStream(30), st = new MediaStream([...v.getVideoTracks(), ...to.stream.getAudioTracks()]), type = ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'].find((t) => MediaRecorder.isTypeSupported(t));
    /* 연결이 끊기면 녹화기만 새로 시작한다. 달리던 자리는 이어진다 */ window.liveGo = (id, bps) => { try { window.liveRec?.stop(); } catch { /* 이미 멈춤 */ } const m = window.liveRec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: bps, audioBitsPerSecond: 192000 }); let q = Promise.resolve(); m.ondataavailable = (e) => { if (e.data.size) q = q.then(async () => { const u = new Uint8Array(await e.data.arrayBuffer()); let s = ''; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode(...u.subarray(k, k + 32768)); await window.liveChunk(id, btoa(s)); }); }; window.liveEnd = () => new Promise((r) => { m.onstop = () => q.then(r); m.stop(); }); m.start(500); };
    /* 장면 바꾸기: 계절이 바뀔 때는 노출을 천천히 내렸다가 다시 올린다 */ const dim = (to2, ms) => new Promise((r) => { const a = G.adapt || 1, t0 = performance.now(), f = (t) => { const k = Math.min(1, (t - t0) / ms); G.adapt = a + (to2 - a) * k; k < 1 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
    window.liveShot = async (sea, time, wx) => { for (let n = 0; n < 4 && G.atm.sea !== sea; n++) { await dim(.004, 1600); G.act.sea(); await new Promise((r) => setTimeout(r, 1200)); G.adapt = .004; } G.atm.set(time, false, wx); }; const g = G.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return (x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?') + ' · ' + type; });
  say(gpu); if (/SwiftShader|llvmpipe/i.test(gpu) && !E.LIVE_SOFT) die('GPU를 쓰지 못하고 있습니다. --headed를 붙여 다시 해 보세요');
}

/* 송출: 브라우저가 준 영상을 유튜브 권장 형식(H.264 CBR, 키프레임 2초, AAC)으로 바꿔 보낸다 */
let n = 0; async function link() {
  const vf = `[0:v]fps=${FPS},scale=${W}:${H},setsar=1[v];[1:v]scale=${W}:-1[o];[v][o]overlay=0:0,format=yuv420p[vo];[0:a]aresample=48000:async=1000,volume=${E.LIVE_GAIN || 0}dB,alimiter=limit=0.8:level=0[ao]`, k = KBPS + 'k', b2 = KBPS * 2 + 'k';
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'warning', '-progress', 'pipe:1', '-y', '-thread_queue_size', '2048', '-f', 'matroska', '-i', 'pipe:0', '-i', ROOT + 'brand/live-overlay.png', '-filter_complex', vf, '-map', '[vo]', '-map', '[ao]', ...(HW ? ['-c:v', 'h264_videotoolbox', '-realtime', '1', '-b:v', k, '-maxrate', k, '-bufsize', b2] : ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-b:v', k, '-minrate', k, '-maxrate', k, '-bufsize', b2, '-x264-params', 'nal-hrd=cbr:scenecut=0']), '-profile:v', 'high', '-g', String(FPS * 2), '-bf', '0', '-c:a', 'aac', '-b:a', '160k', '-ac', '2', ...(FILE ? ['-movflags', '+faststart'] : ['-flvflags', 'no_duration_filesize', '-f', 'flv']), TARGET], { detached: true });
  const e = enc = { id: ++n, p, t0: Date.now(), got: Date.now(), beat: Date.now(), pos: '', tail: '', speed: '', over: null }; e.done = new Promise((r) => { p.on('close', (c) => { e.over = c ?? -1; r(); }); }); p.stdin.on('error', () => {}); p.on('error', (x) => { e.tail = x.message; }); p.stderr.on('data', (d) => { e.tail = (e.tail + hide(String(d))).slice(-800); }); p.stdout.on('data', (d) => { const s = String(d), m = [...s.matchAll(/out_time=(\S+)/g)].at(-1)?.[1]; if (m && m !== e.pos) { e.pos = m; e.beat = Date.now(); } e.speed = [...s.matchAll(/speed=\s*(\S+)/g)].at(-1)?.[1] || e.speed; });
  await page.evaluate(([id, bps]) => window.liveGo(id, bps), [e.id, KBPS * 1600]);
}
async function unlink() { const e = enc; if (!e) return; await Promise.race([page.evaluate(() => window.liveEnd()).catch(() => {}), nap(4000)]); e.p.stdin.end(); await Promise.race([e.done, nap(8000)]); if (e.over === null) e.p.kill('SIGKILL'); enc = null; }

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { if (stop) process.exit(1); stop = true; say('방송을 끝내는 중'); });
if (MAC) spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' }); // 맥이 잠들지 않게
const { build, preview } = await import('vite'); if (!E.LIVE_NOBUILD) await build({ root: ROOT, logLevel: 'error' }); srv = await preview({ root: ROOT, logLevel: 'error', preview: { port: 5290, host: '127.0.0.1' } }); const url = E.LIVE_URL || srv.resolvedUrls.local[0];
let wait = 5, born = 0, shot = 0, view = 0, log = 0, f0 = 0, tf = 0, fresh = true;
while (!stop && Date.now() < END) {
  try {
    if (fresh) { await open(url); fresh = false; born = shot = view = Date.now(); await nap(2000); }
    if (!enc) { await link(); log = Date.now(); say(FILE ? '파일로 저장합니다' : '송출을 시작합니다', '·', SHOTS[at].join(' ')); f0 = await page.evaluate(() => window.__game.frames); tf = Date.now(); }
    await nap(1000); const now = Date.now(), e = enc, slow = E.LIVE_SOFT ? 90000 : 30000; if (now - e.t0 > 300000) wait = 5;
    if (dead || now - e.got > slow) { say('게임을 다시 엽니다:', dead || '화면이 멈춤'); fresh = true; await unlink(); continue; }
    if (e.over !== null || now - e.beat > slow) { say(`송출이 끊김 · ${e.tail.trim().split('\n').at(-1) || '응답 없음'} · ${wait}초 뒤 다시 연결`); await unlink(); await nap(wait * 1000); wait = Math.min(60, wait * 2); continue; }
    if (now - born > RENEW) { say('12시간이 되기 전에 게임을 새로 엽니다'); fresh = true; await unlink(); continue; } // 오래 켜 두어 생기는 메모리 누적을 비운다
    if (now - shot > SCENE) { shot = now; at = (at + 1) % SHOTS.length; say('장면', SHOTS[at].join(' ')); await page.evaluate((s) => window.liveShot(...s), SHOTS[at]); }
    if (now - view > SCENE * .43) { view = now; await page.evaluate(() => window.__game.act.cam()); }
    if (now - log > (now - e.t0 < 90000 ? 20000 : 600000)) { log = now; const f = await page.evaluate(() => window.__game.frames), r = (f - f0) / (now - tf) * 1000; f0 = f; tf = now; say(`방송 중 ${e.pos.slice(0, 8)} · 게임 ${r.toFixed(0)} fps · 인코딩 ${e.speed}${r < 29 ? ' · 30 fps에 못 미칩니다' : ''}`); }
  } catch (x) { say('문제 발생, 다시 엽니다:', hide(x.message).split('\n')[0]); fresh = true; try { await unlink(); } catch { enc = null; } await nap(wait * 1000); wait = Math.min(60, wait * 2); }
}
await unlink(); await browser?.close().catch(() => {}); await srv.close(); say('끝'); process.exit(0);
