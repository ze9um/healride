import { tr, isEn } from './ui/lang.js';
import * as THREE from 'three';
import { Pace } from './core/pace.js';
import { loadAssets, T } from './core/assets.js';
import { Night } from './render/night.js';
import { Atmosphere, U, TIMES, TIME_KEYS, WEATHER, WEATHER_KEYS } from './render/atmosphere.js';
import { weatherName } from './render/atmosphere.js';
import { SEASONS, SEASON_KEYS, applySeason } from './world/season.js';
import { flip, branches, branchOf, underRail, halfAt } from './world/route.js';
import { buildRail, Train } from './world/rail.js';
import { Weather } from './render/weather.js';
import { FarShade, BikeShade } from './render/shade.js';
import { loadSimp } from './render/rig.js';
import { Post } from './render/post.js'; import { Stereo, Panes } from './render/stereo.js';
import { REAL, SOY, LENGTH, N, SECTIONS, sectionWeights, sectionIndex, nearRiver, loadDem, ground, height, mask, grade } from './world/route.js';
import { Terrain } from './world/terrain.js';
import { buildRoad, buildWater } from './world/road.js';
import { Props } from './world/props.js';
import { Forest } from './world/trees.js';
import { Grass } from './world/grass.js';
import { Bike } from './ride/bike.js';
import { Ride } from './ride/ride.js';
import { CamRig } from './ride/camera.js';
import { Sound, scene as situation } from './audio/sound.js';
import { Life } from './life/life.js';

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), canvas = $('view');
const tick = () => new Promise((r) => setTimeout(r));
const prog = (t, k) => { $('loadt').textContent = tr(t); $('loadb').style.width = (k * 100).toFixed(0) + '%'; };
const inp = { up: false, down: false, left: false, right: false };

const wantF = () => { let k = q.get('rider'); try { k ||= localStorage.getItem('r731.who'); } catch { /* 저장이 막힌 환경 */ } return k !== 'm'; }; // 기본은 여성, 달리는 중 바꾼 것은 기억한다
async function boot() {
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { prog('이 브라우저에서 WebGL 2를 켤 수 없습니다. 하드웨어 가속을 켜고 새로고침하세요', 0); return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  const samples = q.has('aa') ? +q.get('aa') : matchMedia('(pointer:coarse)').matches ? 0 : 2, scene = new THREE.Scene(), post = new Post(renderer, samples, matchMedia('(pointer:coarse)').matches);
  await loadDem(import.meta.env.BASE_URL + 'tex/dem_gurye.png'); const slim = matchMedia('(pointer:coarse)').matches ? loadSimp() : null; await loadAssets(renderer, (k) => prog('아스팔트가 마르길 기다리는 중', k * .25)); await slim; await document.fonts.load('700 40px "Pretendard Variable"', '솔재들말물안리읍내고개마을느티나무골버스정류장시간표교내 0123456789:.kmSoljaeDuMrniEgw/h-').catch(() => {});
  const atm = new Atmosphere(scene, renderer); atm.setNoise(T.noise); atm.set(TIMES[q.get('time')] ? q.get('time') : 'day', true, WEATHER[q.get('weather')] ? q.get('weather') : 'clear'); const weather = new Weather(scene, post), sbs = new Stereo(renderer, post, weather, matchMedia('(pointer:coarse)').matches);
  const terrain = new Terrain(); scene.add(terrain.group); await terrain.build(async (k) => { prog(REAL ? (SOY ? '춘천에서 강을 담아 오는 중' : '춘천에서 호수를 담아 오는 중') : '구례에서 산을 빌려 오는 중', .25 + k * .4); await tick(); });
  const uiam = REAL ? await import('./world/uiamscene.js') : null; if (uiam) uiam.ways(scene); else { buildRoad(scene); buildWater(scene); } prog('이장님께 인사드리는 중', .68); await tick();
  const props = uiam ? new uiam.UiamProps(scene, atm) : new Props(scene, atm); if (!uiam) buildRail(scene, terrain, props); prog('나무를 한 그루씩 심는 중, 허리가 조금 아픕니다', .76); await tick();
  const forest = new Forest(scene, renderer); props.clear.foot = (x, z, r) => { props.side = true; const v = props.clear(x, z, r); props.side = false; return v; }; forest.plantRoadside(props.clear); const grass = new Grass(scene, 1); if (matchMedia('(pointer:coarse)').matches) { grass.reach = .42; grass.tier.value = .35; } const ride = new Ride(+(q.get('s') || .012) * LENGTH); ride.phase = 0; prog('풀벌레에게 자리를 안내하는 중', .84); await tick();
  forest.hz = terrain.hz; if (matchMedia('(pointer:coarse)').matches) forest.leavesLast(); props.seal(); scene.traverse((o) => { if (!o.isMesh && !o.isGroup && !o.isLine) return; if (o.matrixAutoUpdate) o.updateMatrix(); o.matrixAutoUpdate = false; }); scene.updateMatrixWorld(true); scene.matrixAutoUpdate = false; /* 풍경은 움직이지 않으니 매 프레임 행렬을 다시 곱하지 않는다 */
  terrain.prewarm(ride.x, ride.z); forest.prewarm(ride.x, ride.z); grass.prewarm(ride.x, ride.z); prog('타이어에 바람 넣는 중', .94); await tick();
  const train = uiam ? props.traffic : new Train(scene), bike = new Bike(scene, atm, wantF() ? 'f' : 'm'), farShade = new FarShade(renderer, forest), bikeShade = new BikeShade(renderer), rig = new CamRig(canvas, 1), snd = new Sound(), fade = $('fade'), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), look = new THREE.Vector3(), w = [0, 0, 0, 0], rv = {}, life = new Life(scene, forest, props, snd), night = new Night(scene, props.lamps);
  /* 화면 해상도는 기기 크기에 맞춰 상한까지 고정하고, 내부 렌더 비율(scale)만 성능에 따라 바꾼다 */
  const phone = matchMedia('(pointer:coarse)').matches, LIM = phone ? { px: 1.1e6, side: 1920, dpr: 3 } : { px: 3.7e6, side: 2560, dpr: 2 }, fixed = q.has('ratio'), S0 = phone ? .78 : devicePixelRatio > 1.3 ? .8 : 1, S1 = phone ? .85 : 1, SMIN = .45;
  let ratio = +(q.get('ratio') || 0), scale = q.has('scale') ? +q.get('scale') : fixed ? 1 : S0, auto = !fixed && !q.has('scale'), W = 0, H = 0, dirty = true, asked = 0, D = 0, OW = 4, OH = 4;
  const EW = () => sbs.on ? OW >> 1 : OW, inner = () => { for (const p of sbs.on ? [post, sbs.post2] : [post]) p.inner(Math.max(2, Math.round(EW() * scale)), Math.max(2, Math.round(OH * scale))); };
  const resize = () => { W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; D = devicePixelRatio; const r = fixed || G.fix ? ratio : Math.min(devicePixelRatio, LIM.dpr, Math.sqrt(LIM.px * (sbs.on ? 1.15 : 1) / (W * H)), (sbs.on ? 3840 : LIM.side) / Math.max(W, H)); ratio = r; OW = Math.max(2, Math.round(W * r)); if (sbs.on) OW &= ~1; OH = Math.max(2, Math.round(H * r)); renderer.setPixelRatio(1); renderer.setScissorTest(false); renderer.setSize(OW, OH, false); (sbs.on ? sbs : post).size(EW(), OH, Math.max(2, Math.round(EW() * scale)), Math.max(2, Math.round(OH * scale))); rig.cam.aspect = W / H * (sbs.on && !sbs.half ? .5 : 1); rig.cam.updateProjectionMatrix(); dirty = false; };
  const ask = () => { asked = performance.now(); dirty = true; }; addEventListener('resize', ask); /* 실제 변경은 다음 프레임을 그리기 직전에 한다 */
  const G = { dir: null, ride, rig, atm, forest, grass, props, scene, renderer, snd, post, bike, train, life, LENGTH, N, branches, frames: 0, cpu: 0, paused: false, maxDt: .25, ground, height, mask, THREE, terrain, farShade, sbs }; resize();

  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  /* 갈림길 안내: 입구 앞 220 m부터 남은 거리와 함께. 자동 운전 중이면 끄라고 알려 준다 */
  let started = false, forkOn = null; const forkText = () => { // [길 이름, 남은 거리, 방법]
    const n = ride.ahead(); if (!n || (ride.auto && ride.open > 3)) return ''; const m = Math.ceil((n.x + 25) / 10) * 10, far = m > 25 ? (isEn() ? `in ${m} m` : m + ' m 앞') : '', name = isEn() ? n.b.eng : n.b.name, tap = !sbs.on && matchMedia('(pointer:coarse)').matches;
    if (!ride.auto) return [name, far || tr('지금 오른쪽으로'), ''].join('|');
    return [name, far, tr(ride.want ? (tap ? '들어갑니다. 다시 누르면 취소' : '들어갑니다. ← 키로 취소') : (tap ? '여기를 누르면 들어가요' : '→ 키를 누르면 들어가요'))].join('|'); };
  $('fork').onclick = (e) => { e.currentTarget.blur(); const n = ride.ahead(); if (ride.auto && n) { ride.want = ride.want ? null : n.b; hudT = 0; } };
  /* HUD */
  const set = (id, t, on) => { const b = $(id); b.lastElementChild.textContent = tr(t); b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', !!on); };
  /* 빗길·눈길 안전 안내: 날씨가 바뀔 때 잠깐만 보인다 */
  const SAFE = { 비: '실제 빗길은 미끄러워 위험해요. 속도를 줄이고 브레이크는 미리 잡으세요', 눈: '실제 눈길과 빙판길은 매우 위험해요. 이런 날에는 자전거를 쉬게 해 주세요' }; let safeK = '', safeT = 0;
  const warn = () => { const k = SAFE[weatherName(atm.wx, atm.sea)] || ''; if (!started || k === safeK) return; safeK = k; const e = $('safe'); clearTimeout(safeT); if (!k) { e.classList.remove('on'); return; } e.textContent = tr(k); e.classList.add('on'); safeT = setTimeout(() => e.classList.remove('on'), 5000); };
  const paint = () => { warn(); set('b-auto', ride.auto ? '자동 운전 켜짐' : '자동 운전 꺼짐', ride.auto); set('b-cam', rig.fp ? '1인칭' : '3인칭', rig.fp); set('b-time', TIMES[atm.key].label); set('b-wx', weatherName(atm.wx, atm.sea)); set('b-sea', SEASONS[atm.sea].label); set('b-mute', snd.muted ? '소리 꺼짐' : '소리', snd.muted); set('b-who', bike.kind === 'f' ? '여성' : '남성'); };
  const mem = { get(k) { try { return localStorage.getItem('r731.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('r731.' + k, v); } catch { /* 저장이 막힌 환경 */ } } }, pick = (k) => { bike.setRider(k); mem.set('who', k); paint(); };
  { const v = parseFloat(mem.get('vol')); if (v >= 0 && v <= 1) { snd.vol = v; $('vol').value = v * 100; } }
  /* 계절은 나무 그림까지 다시 굽느라 한두 프레임이 걸린다. 화면을 잠깐 어둡게 한 사이에 바꾼다 */
  const season = (k) => { applySeason(k); forest.setSeason(k); bike.dress(k === 'winter'); document.body.classList.toggle('snow', k === 'winter'); grass.last.x = 1e9; atm.set(atm.key, true, atm.wx, k); post.reset = true; G.adapt = 0; }; let turning = 0;
  const act = { sea() { if (turning) return; const k = SEASON_KEYS[(SEASON_KEYS.indexOf(atm.sea) + 1) % 4]; mem.set('sea', k); atm.sea = k; turning = 1; fade.classList.add('on'); setTimeout(() => { season(k); requestAnimationFrame(() => requestAnimationFrame(() => { fade.classList.remove('on'); turning = 0; })); }, still ? 0 : 260); }, auto() { ride.auto = !ride.auto; }, cam() { rig.fp = !rig.fp; rig.snap = true; post.reset = true; }, time() { atm.set(TIME_KEYS[(TIME_KEYS.indexOf(atm.key) + 1) % TIME_KEYS.length]); }, wx() { atm.set(atm.key, false, WEATHER_KEYS[(WEATHER_KEYS.indexOf(atm.wx) + 1) % 4]); }, mute() { snd.muted = !snd.muted; snd.applyVol(); }, bell() { life.bell(); }, who() { if (turning) return; const k = bike.kind === 'f' ? 'm' : 'f'; if (bike.riders[k]) { pick(k); return; } /* 처음 바꿀 때만 몸을 새로 빚는다. 그동안 화면을 잠깐 어둡게 한다 */ turning = 1; fade.classList.add('on'); setTimeout(() => { pick(k); paint(); requestAnimationFrame(() => requestAnimationFrame(() => { fade.classList.remove('on'); turning = 0; })); }, 260); } }; G.act = Object.fromEntries(Object.entries(act).map(([k, f]) => [k, () => { f(); paint(); }]));
  for (const k of ['auto', 'cam', 'time', 'mute', 'who', 'wx', 'sea']) $('b-' + k).onclick = (e) => { G.act[k](); e.currentTarget.blur(); }; $('vol').oninput = (e) => { snd.vol = e.target.value / 100; mem.set('vol', snd.vol); if (snd.muted && snd.vol > 0) snd.muted = false; snd.applyVol(); paint(); }; $('vol').onchange = (e) => e.target.blur();
  /* 전체 화면: 브라우저가 허락하는 곳에서만 버튼이 보인다 */
  const doc = document, full = () => { if (doc.fullscreenElement || doc.webkitFullscreenElement) (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); else { const e = doc.documentElement, r = (e.requestFullscreen || e.webkitRequestFullscreen).call(e); r?.catch?.(() => { $('b-full').hidden = true; }); } }, canFull = !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled); $('b-full').hidden = !canFull; $('b-full').onclick = (e) => { full(); e.currentTarget.blur(); };
  /* 입체 화면: AR 안경의 3D 모드(좌우 나란히)용. 버튼은 숨고 키보드로 조작한다 */
  const panes = new Panes([document.querySelector('.read'), $('fork'), $('safe'), $('note'), $('info')]); { const v = parseFloat(mem.get('sg')); if (v >= .2 && v <= 2) sbs.gain = v; sbs.swap = mem.get('sx') === '1'; sbs.half = q.get('sbs') === 'half'; }
  const wide = () => innerWidth / innerHeight > 2.6, tip = () => note(!sbs.on ? '' : wide() ? '입체 화면 · V 끄기 · [ ] 입체감 · X 좌우 바꾸기' : '이제 안경을 3D 모드로 바꾸세요 · V 끄기', 7000); let was = false; // 안경이 3D 모드가 되면 화면이 두 배로 넓어진다
  addEventListener('resize', () => { if (matchMedia('(pointer:coarse)').matches) return; const w = wide(); if (sbs.on && w && !was) tip(); was = w; });
  /* 폰: 안경에 폰 화면이 그대로 비친다. 안경이 좌우 절반씩을 늘려 보여 주는지는 기종마다 달라서 두 비율을 차례로 바꿔 본다. 켠 동안에는 화면이 꺼지지 않게 한다 */
  const hand = matchMedia('(pointer:coarse)').matches; let awake = null; const wake = async (on) => { try { if (on) { awake ||= await navigator.wakeLock?.request('screen'); awake?.addEventListener('release', () => { awake = null; }, { once: true }); } else { await awake?.release(); awake = null; } } catch { awake = null; } }; addEventListener('visibilitychange', () => { if (sbs.on && document.visibilityState === 'visible') wake(true); });
  const tipHand = () => note(!sbs.on ? '' : innerWidth < innerHeight ? '폰을 가로로 눕히세요' : sbs.half ? '입체 화면 1 · 위쪽을 누르면 다른 비율' : '입체 화면 2 · 위쪽을 누르면 끄기', 6000); if (hand) addEventListener('resize', () => { if (sbs.on) tipHand(); });
  const sbsHand = () => { if (!sbs.on) { sbs.half = true; sbs.set(true); if (canFull && !doc.fullscreenElement) { const r = doc.documentElement.requestFullscreen?.(); r?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } } else if (sbs.half) sbs.half = false; else { sbs.set(false); screen.orientation?.unlock?.(); } wake(sbs.on); rig.calm = sbs.on; rig.snap = true; resize(); post.reset = true; panes.set(sbs.on, sbs.half); tipHand(); };
  act.sbs = () => { if (!started) return; if (hand) return sbsHand(); sbs.set(!sbs.on); rig.calm = sbs.on; rig.snap = true; resize(); post.reset = true; panes.set(sbs.on, sbs.half); was = wide(); tip(); }; G.act.sbs = act.sbs; $('b-3d').onclick = (e) => { act.sbs(); e.currentTarget.blur(); };
  act.gain = (k) => { sbs.gain = Math.round(Math.max(.2, Math.min(2, sbs.gain + k)) * 10) / 10; mem.set('sg', sbs.gain); note(`${tr('입체감')} ${Math.round(sbs.gain * 100)}%`, 1200); }; act.swap = () => { sbs.swap = !sbs.swap; mem.set('sx', +sbs.swap); note('좌우 바꿈', 1200); };
  const KEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyD: 'right' };
  addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; // A는 자동 운전 토글이라 Q가 왼쪽 조향을 대신한다. 주행 키는 자동 운전을 끄지 않고 거들기만 한다
    if (e.code === 'KeyQ') inp.left = true; const k = KEY[e.code]; if (e.code === 'Space' && started) e.preventDefault(); if (k && started) { inp[k] = true; e.preventDefault(); } if (e.repeat) return; if (e.code === 'Space' && started) { e.preventDefault(); act.bell(); } if (e.code === 'KeyA') G.act.auto(); if (e.code === 'KeyC') G.act.cam(); if (e.code === 'KeyT') G.act.time(); if (e.code === 'KeyM') G.act.mute(); if (e.code === 'KeyG') G.act.who(); if (e.code === 'KeyR') G.act.wx(); if (e.code === 'KeyE') G.act.sea(); if (e.code === 'KeyF' && canFull) full(); if (e.code === 'KeyV') act.sbs(); if (sbs.on) { if (e.code === 'BracketLeft') act.gain(-.1); if (e.code === 'BracketRight') act.gain(.1); if (e.code === 'KeyX') act.swap(); } });
  addEventListener('keyup', (e) => { if (e.code === 'KeyQ') inp.left = false; const k = KEY[e.code]; if (k) inp[k] = false; }); addEventListener('blur', () => { for (const k in inp) inp[k] = false; });
  for (const e of [canvas, $('touch')]) e.addEventListener('contextmenu', (x) => x.preventDefault()); /* 길게 누르기 메뉴가 조향을 끊지 않게 */ const coarse = matchMedia('(pointer:coarse)').matches; for (const b of document.querySelectorAll('#touch button')) { const k = b.dataset.k; if (k === 'bell') { b.onpointerdown = () => act.bell(); continue; } b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); inp[k] = true; }; b.onpointerup = b.onpointercancel = () => { inp[k] = false; }; }

  /* 화면을 눌러 조작하기: 가운데를 누르면 멈춤/재생, 길게 누르면 화면 표시 숨김, 위쪽을 누르면 성능 정보. 끌면 둘러보기라 반응하지 않는다 */
  let still2 = false, bare = false, noteT = 0; const note = (t, ms = 0) => { const e = $('note'); clearTimeout(noteT); if (t) e.textContent = tr(t); e.classList.toggle('on', !!t); if (t && ms) noteT = setTimeout(() => e.classList.remove('on'), ms); };
  act.pause = () => { if (!started) return; still2 = !still2; G.still = still2; snd.pause(still2); note(still2 ? '일시정지' : '', bare ? 1200 : 0); };
  act.bare = () => { if (!started) return; bare = !bare; document.body.classList.toggle('bare', bare); if (bare) note(tap() ? '가운데를 길게 누르면 다시 보여요' : '가운데를 길게 클릭하면 다시 보여요', 2000); else note(still2 ? '일시정지' : ''); };
  act.stats = () => { if (started) { $('info').hidden = !$('info').hidden; st.t = st.n = st.w = 0; } }; const tap = () => matchMedia('(pointer:coarse)').matches; for (const k of ['pause', 'bare', 'stats']) G.act[k] = act[k];
  { let d = null; const end = () => { if (d) clearTimeout(d.t); d = null; };
    canvas.addEventListener('pointerdown', (e) => { if (d) { end(); return; } if (!started || !e.isPrimary || e.button > 1) return; const x = sbs.on ? e.clientX * 2 / innerWidth % 1 : e.clientX / innerWidth, y = e.clientY / innerHeight, mid = e.button === 1 || (x > .25 && x < .75 && y > .2 && y < .75), top = e.button === 0 && y < .14; if (!mid && !top) return; d = { x: e.clientX, y: e.clientY, mid, at: e.timeStamp }; const me = d; if (mid) d.t = setTimeout(() => requestAnimationFrame(() => { if (d === me) { d = null; act.bare(); } }), 600); /* 밀린 입력이 먼저 처리되도록 한 프레임 기다린다 */ });
    canvas.addEventListener('pointermove', (e) => { if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) end(); });
    canvas.addEventListener('pointerup', (e) => { if (!d) return; const { mid, at } = d, long = e.timeStamp - at > 600; end(); if (mid) (long ? act.bare : act.pause)(); else if (!long) (sbs.on && hand ? act.sbs : act.stats)(); }); canvas.addEventListener('pointercancel', end); canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); /* 휠 클릭의 자동 스크롤 막기 */ }
  const st = { t: 0, n: 0, w: 0 }, info = (raw) => { if ($('info').hidden || bench || raw > .5) return; st.t += raw; st.n++; st.w = Math.max(st.w, raw); if (st.t < .5) return; const r = G.res(), i = G.info; $('rows').innerHTML = [['프레임', `${(st.n / st.t).toFixed(0)} fps`], ['평균 / 최대', `${(st.t / st.n * 1000).toFixed(1)} / ${(st.w * 1000).toFixed(1)} ms`], ['CPU', `${G.cpu.toFixed(1)} ms`], ['화면', r.out.join('×')], ['내부', `${r.inner.join('×')} (${Math.round(r.scale * 100)}%)`], ['단계', G.hot ? tr('발열 절약 (30 fps)') : `${lv + 1} / ${LAST + 1}`], ['그리기', i.calls + (isEn() ? '' : '회')], ['삼각형', isEn() ? `${(i.tris / 1e6).toFixed(2)}M` : `${(i.tris / 1e4).toFixed(0)}만`], ['버전', __VERSION__]].map(([a, b]) => `<dt>${tr(a)}</dt><dd>${b}</dd>`).join(''); st.t = st.n = st.w = 0; };

  const hz = new Pace(55);
  let last = 0, hudT = 0, tilt = 0, ema = 16, slow = 0, fast = 0;
  const frameFn = (dt, sim = true) => {
    const t0 = performance.now(); sectionWeights(ride.s, w); if (sim) ride.step(dt, inp); if (sim) { train.update(dt, ride); life.update(dt, ride, situation(w, atm.key, atm.rain, U.uWind.value, atm.sea, atm.fall, +(atm.wx === 'cloud'))); } bike.fwd = rig.fwd; bike.lite = phone || G.low; bike.update(sim ? dt : 0, { ...ride, v: ride.v }, rig.fp, rig.fp || rig.zoom < .8); ride.phase = bike.phase; if (sim) G.dir?.update(dt); rig.update(dt, ride, rig.snap); rig.snap = false; const cam = rig.cam; cam.getWorldDirection(look); const hl = Math.hypot(look.x, look.z) || 1;
    const wt = still2 ? 0 : dt; atm.update(wt, rig.fp ? cam.position : bike.root.position, look.x / hl, look.z / hl); terrain.update(cam.position.x, cam.position.z, cam.position); props.cull(cam.position, terrain.hz); farShade.update(bike.root.position, look.x / hl, look.z / hl); bikeShade.update(bike.root, bike.shade); fr.setFromProjectionMatrix(pm.copy(cam.projectionMatrix).scale(look.set(sbs.on ? .92 : 1, 1, 1)).multiply(cam.matrixWorldInverse)); forest.update(cam, fr, U.uSunDir.value); grass.update(cam, fr);
    night.update(dt, cam, bike, ride, grade(ride.s), w, atm.rain); post.focus.copy(bike.root.position); weather.update(wt, cam, atm, w);
    // 숲에서는 눈이 어둠에 적응하듯 노출을 연다
    renderer.info.reset(); { const k = 1 - Math.exp(-dt * .8), g = 1 + .3 * w[0] * (atm.key === 'day' ? 1 : .6); G.adapt = G.adapt ? G.adapt + (g - G.adapt) * k : g; atm.exposure *= G.adapt; } post.blurOn = !still; if (sbs.on) sbs.render(scene, cam, atm, dt, rig.fp); else post.render(scene, cam, atm, dt); panes.sync(); G.info = { ...post.info, tex: renderer.info.memory.textures, geo: renderer.info.memory.geometries }; G.frames++;
    const v = nearRiver(ride.x, ride.z, rv); ride.kind = bike.kind; ride.under = underRail(ride.s); snd.rail(train); if (!still2) snd.update(ride, w, atm.key, v ? Math.abs(v.d) : 1e9, atm.wx, U.uWind.value, atm.rain, atm.sea, atm.fall);
    { const g = grade(ride.s) * 100; tilt += (g - tilt) * (1 - Math.exp(-dt * 4)); $('tilt').setAttribute('transform', `rotate(${(-Math.max(-9, Math.min(9, tilt)) * 4).toFixed(1)} 32 32)`); } // 1%를 4도로 과장해 보인다
    if ((hudT -= dt) <= 0) { hudT = .2; { const t = forkText(), e = $('fork'); if (t !== forkOn) { forkOn = t; if (t) t.split('|').forEach((x, i) => { e.querySelectorAll('b,span,small')[i].textContent = x; }); e.classList.toggle('on', !!t); e.classList.toggle('go', !!ride.want); e.disabled = !t || !ride.auto; } } const g = grade(ride.s) * 100; $('kmh').textContent = (ride.v * 3.6).toFixed(0); $('grade').textContent = (Math.abs(g) < .5 ? '0' : (g > 0 ? '+' : '−') + Math.abs(g).toFixed(0)) + '%'; $('dial').setAttribute('aria-label', tr('경사') + ' ' + $('grade').textContent); $('km').textContent = (ride.dist / 1000).toFixed(2) + ' km'; if (rig.fp) bike.screen(ride.v * 3.6, ride.dist / 1000); }
    G.cpu = G.cpu * .9 + (performance.now() - t0) * .1;
  };
  G.frame = frameFn; G.jump = (u, o = {}) => { ride.s = o.br !== undefined ? branches[o.br].base + u * branches[o.br].len : o.rev ? flip(u * LENGTH) : u * LENGTH; ride.dist = 0; ride.lat = o.lat ?? Ride.lane(halfAt(ride.s)); ride.psi = 0; ride.si = 0; ride.off = 0; ride.steer = 0; ride.lean = 0; ride.v = o.v ?? 6.5; ride.place(); rig.fp = !!o.fp; rig.look.ty = rig.look.yaw = o.yaw || 0; rig.look.tp = rig.look.pitch = o.pitch || 0; rig.look.idle = o.yaw || o.pitch ? -1e9 : 9; rig.snap = true; post.reset = true; if (o.sea && o.sea !== forest.season) season(o.sea); if (o.time || o.wx) atm.set(o.time || atm.key, true, o.wx || atm.wx); ride.auto = o.auto ?? true; paint(); G.adapt = 0; terrain.prewarm(ride.x, ride.z); forest.prewarm(ride.x, ride.z); grass.prewarm(ride.x, ride.z); };
  G.setRatio = (r) => { ratio = r; scale = 1; G.fix = true; auto = false; resize(); }; G.setScale = (k) => { scale = k; auto = false; inner(); }; G.tune = (ms, sec) => { auto = true; let k = 0; const log = []; for (let t = 0; t < sec;) { const d = ms(scale, G.low, G.hot) / 1000; tune(d); t += d; if (scale !== k) log.push([+t.toFixed(0), +(k = scale).toFixed(2)]); } auto = false; return log; }; G.res = () => ({ css: [W, H], out: [OW, OH], inner: [post.iw, post.ih], scale: +scale.toFixed(2), auto }); G.section = () => SECTIONS[sectionIndex(ride.s)];
  // 품질 자동 조절: 2초씩 재서 느리면 단계를 내리고, 여유가 이어지면 하나 올려 본다. 단계마다 [내부 비율, 화면 화소 상한, 풀 범위]를 함께 바꿔 무엇이 병목이든 가벼워진다
  const STEPS = phone ? [[.84, 1.05e6, .6], [.8, 1.05e6, .5], [.77, 1.05e6, .42], [.75, .98e6, .34], [.76, .88e6, .28], [.78, .76e6, .28]] /* 폰의 짐은 화면 전체를 다시 훑는 마무리 계산이다. 내부 해상도는 지키고 화면 크기를 줄인다 */ : [[1, 3.7e6, 1], [.85, 3.7e6, 1], [.72, 3.2e6, .8], [.62, 2.6e6, .65], [.55, 1.9e6, .5], [.5, 1.4e6, .42]], LAST = STEPS.length - 1;
  let lv = phone ? 2 : S0 < 1 ? 1 : 0; { const k = parseInt(mem.get('lv')); if (phone && k >= 0 && k <= LAST) lv = k; } /* 지난번에 맞았던 단계에서 시작한다 */ const tn = { hot: 0, rest: 0, cool: 60, t: -2, n: 0, sum: 0, good: 0, wait: 6, up: false };
  const step = (k) => { lv = Math.max(0, Math.min(LAST, k)); const [a, px, g] = STEPS[lv]; scale = a; grass.reach = g; if (phone) { grass.tierTo = Math.min(.35, g); mem.set('lv', lv); } G.low = lv >= 3; if (LIM.px !== px) { LIM.px = px; resize(); } else inner(); for (const p of [post, sbs.post2]) p?.aa(!phone && lv < 3 ? samples : 0); grass.last.x = 1e9; tn.t = -.6; tn.n = tn.sum = 0; };
  /* 발열 절약: 폰이 뜨거워지면 가장 가벼운 단계도 60 fps를 못 지키고 들쭉날쭉해진다. 부담을 더 덜고 30 fps로 고르게 달리다가, 식을 시간을 준 뒤 다시 올려 본다 */
  const heat = (on) => { G.hot = on; hz.aim(on ? 28 : 55); atm.shEvery = on ? 6 : 3; bikeShade.every = on ? 3 : 2; const [a, , g] = STEPS[lv]; scale = on ? .64 : a; grass.reach = on ? .18 : g; inner(); tn.t = -.8; tn.n = tn.sum = tn.hot = tn.good = 0; tn.rest = tn.cool; };
  const tune = (raw) => {
    if (G.hot) { if ((tn.rest -= Math.min(raw, .1)) <= 0) { tn.cool = Math.min(300, tn.cool * 2); heat(false); } return; }
    if ((tn.t += raw) < 0 || raw > .12) return; tn.sum += Math.min(raw, .08); tn.n++; if (tn.t < 2 || tn.n < 12) return;
    const ms = tn.sum / tn.n * 1000; tn.t = tn.n = tn.sum = 0; G.ms = ms;
    /* 60 Hz 화면에서는 조금만 느려도 33 ms로 떨어진다. 절전 모드로 오해해 화질을 되돌리지 않고, 느리면 가장 가벼운 단계에 머문다 */
    if (ms > 19.5) { tn.good = 0; if (tn.up) { tn.up = false; tn.wait = Math.min(120, tn.wait * 3); step(lv + 1); } else if (lv < LAST) step(lv + (ms > 27 ? 2 : 1)); else if (phone && ms > 24) { if (++tn.hot >= 3) heat(true); } else tn.hot = 0; }
    else { tn.up = false; if (ms < 17.6 && lv > 0 && (tn.good += 2) >= tn.wait) { tn.good = 0; tn.up = true; step(lv - 1); } }
  };
  if (phone && auto) { step(lv); grass.tier.value = grass.tierTo; }
  /* 기기에서 직접 재기: 한 가지씩 끄고 프레임 시간을 비교한다. 성능 정보의 "정밀 측정"으로 연다 */
  let bench = null; const mute = (list) => { for (const o of list) o.traverse((m) => { m.layers.disableAll(); }); return () => { for (const o of list) o.traverse((m) => m.layers.enable(0)); }; };
  const pickM = (f) => { const a = []; scene.traverse((m) => { if (m.isMesh && f(m)) a.push(m); }); return a; }, treeM = () => [forest.imp, ...forest.types.flatMap((t) => [t.S.bark, t.S.leaf, ...t.lods.flatMap((l) => [l.bark, l.leaf])])];
  const CASES = [['내부 해상도 절반', () => { const k = scale; scale = k * .7; inner(); return () => { scale = k; inner(); }; }], ['화면 해상도 절반', () => { const p = LIM.px, k = scale; LIM.px = OW * OH / 2; scale = Math.min(1, k * 1.414); resize(); return () => { LIM.px = p; scale = k; resize(); }; }],
    ['그림자 끔', () => { atm.shOff = true; return () => { atm.shOff = false; }; }], ['풀 끔', () => mute(grass.types.map((t) => t.m))], ['나무 끔', () => mute(treeM())], ['땅 끔', () => mute([terrain.group])], ['자전거 끔', () => mute([bike.root])], ['나머지 물체 끔', () => { const no = new Set([...grass.types.map((t) => t.m), ...treeM()]); terrain.group.traverse((m) => no.add(m)); bike.root.traverse((m) => no.add(m)); return mute(pickM((m) => !no.has(m))); }], ['모든 물체 끔', () => mute(scene.children.filter((o) => !o.isLight))], ['다중 샘플 ' + (phone ? '켬' : '끔'), () => { const k = post.main.samples; post.aa(k ? 0 : 2); return () => post.aa(k); }]].flatMap((c) => [['기준', () => () => {}], c]).concat([['기준', () => () => {}]]);
  act.bench = () => { if (bench || !started) return; const was = [auto, still2]; still2 = true; snd.pause(true); note(''); auto = false; bench = { i: -1, n: 0, sum: 0, out: [], undo: null, done() { [auto, still2] = was; G.still = still2; snd.pause(still2); if (still2) note('일시정지'); bench = null; $('info').hidden = false; const o = this.out, base = o.filter((_, i) => !(i & 1)).map((x) => x[1]), row = (a, b) => `<dt>${tr(a)}</dt><dd>${b}</dd>`; $('rows').innerHTML = row('기준', `${base[0].toFixed(1)} → ${base.at(-1).toFixed(1)} ms`) + o.map(([a, b], i) => { if (!(i & 1)) return ''; const d = b - (o[i - 1][1] + o[i + 1][1]) / 2; return row(a, `${b.toFixed(1)} (${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)})`); }).join('') + `<dt>${tr('해상도')}</dt><dd>${G.res().out.join('×')} · ${G.res().inner.join('×')}</dd>`; st.t = -1e9; $('bench').textContent = tr('닫기'); } }; $('bench').textContent = tr('재는 중'); }; G.act.bench = act.bench;
  $('bench').onclick = (e) => { e.currentTarget.blur(); if ($('bench').textContent === tr('닫기')) { $('bench').textContent = tr('정밀 측정'); st.t = st.n = st.w = 0; } else act.bench(); };
  const benchTick = (raw) => { const b = bench; if (!b) return; if (b.i >= 0 && b.n++ >= (G.benchN ? 1 : 10)) { b.sum += raw; if (b.sum < .9 && b.n < 70 || b.n < (G.benchN || 16)) return; b.out.push([CASES[b.i][0], b.sum / (b.n - (G.benchN ? 1 : 10)) * 1000]); } else if (b.i >= 0) return; b.undo?.(); b.n = b.sum = 0; if (++b.i >= CASES.length) { b.undo = null; b.done(); return; } b.undo = CASES[b.i][1](); $('bench').textContent = `${tr('재는 중')} ${b.i + 1}/${CASES.length}`; };
  /* 120 Hz 폰에서는 두 번에 한 번만 그린다. 화면 주기를 재서 55 fps 이상 남을 때만 나눈다 */
  const skip = (now) => ((phone || G.cap) && !bench ? hz.skip(now) : false); G.hz = hz;
  const loop = (now) => {
    requestAnimationFrame(loop); if (G.paused) { last = now; return; } if (skip(now)) return; const raw = last ? (now - last) / 1000 : .016; last = now;
    if (dirty && now - asked > 160) { if (Math.abs(canvas.clientWidth - W) + Math.abs(canvas.clientHeight - H) > 1 || devicePixelRatio !== D) resize(); dirty = false; } // 주소창이 움직이는 동안은 기다린다
    if (auto && started && document.visibilityState === 'visible') tune(raw); G.ratio = ratio * scale; benchTick(raw); info(raw); frameFn(Math.min(raw, G.maxDt), started && !still2);
  };
  { const k = q.get('season') || mem.get('sea'); if (SEASONS[k] && k !== 'autumn') { atm.sea = k; season(k); } }
  { const o = renderer.getRenderTarget(); renderer.setRenderTarget(post.main); if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, rig.cam).catch(() => {}); else renderer.compile(scene, rig.cam); renderer.setRenderTarget(o); } /* 나중에 나타날 재질도 미리 컴파일해 달리다가 끊기지 않게 한다 */ paint(); prog('해를 알맞은 높이에 거는 중', .97); await tick(); frameFn(.016, false); prog('다 왔습니다. 헬멧 끈을 조여 주세요', 1); await tick(); frameFn(.016, false);
  snd.prepare(); life.ready(); addEventListener('pointerdown', () => { if (snd.ready && !snd.halt && snd.ctx.state !== 'running') snd.ctx.resume().catch(() => {}); }); // 불러오는 사이 멈춘 소리는 다음에 닿을 때 켠다
  for (let i = 0; i < 12; i++) { frameFn(.016, false); await new Promise(requestAnimationFrame); } /* 처음 몇 프레임의 준비 작업은 불러오는 화면 뒤에서 끝낸다 */ started = true; warn(); $('load').classList.add('off'); $('touch').hidden = !coarse; $('hud').hidden = false; canvas.focus(); snd.start().catch(() => {}); if (q.has('sbs')) act.sbs(); requestAnimationFrame(loop); window.__game = G;
}
boot().catch((e) => { console.error(e); prog('불러오지 못했습니다. 새로고침해 주세요', 0); });
