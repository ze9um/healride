// 외부 파일 없이 합성하는 소리. 모든 층은 setTargetAtTime으로 부드럽게 이어진다
import { pick as picked } from '../core/pick.js';
import { clamp } from '../core/noise.js';
import VOICES from './voices.js';
const RATE = { bell: 22050, thunder: 22050, loopTractor: 22050, dove: 22050, dog: 22050, crow: 22050, geese: 22050, cuckoo: 22050, scops: 22050, mengkong: 22050, duck: 22050, owl: 16000, woodpecker: 22050, loopFrogs: 22050, loopTrain: 22050, loopStream: 22050, horn: 22050, pedal: 22050, inhale: 22050, exhale: 22050, hyu: 22050, flutter: 22050, meow: 22050, rustle: 22050 }, seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** 한 번씩 들리는 소리: [이름, 세기, 다시 들리기까지 최소 초, 나올 확률 가중치(e)].
 *  계절 sp/su/au/wi · snow 눈 내림 · e: f 숲, v 들녘, r 강변, m 마을(0~1) · mor/day/eve 시간대 · rain 비, dry 비 안 옴, wind 바람 */
export const EVENTS = [
  ['tit', .17, 5, (e) => (1 + .3 * e.sp - .3 * e.su) * (e.dry * (1 - .5 * e.wind) * (1.6 * e.f + .4 * e.r + .3 * e.m) * (.5 + e.mor + .6 * e.day))],
  ['bulbul', .15, 9, (e) => (1 + .4 * e.wi) * (e.dry * (1.1 * e.f + .5 * e.m + .3 * e.r) * (.6 + .7 * e.mor))],
  ['magpie', .20, 8, (e) => (e.dry + .15 * e.rain) * (1.3 * e.m + .8 * e.v + .3 * e.r) * (.7 + .5 * e.mor)],
  ['dove', .20, 14, (e) => (e.sp + 1.2 * e.su + .8 * e.au + .2 * e.wi) * (e.dry * (.7 * e.f + .5 * e.v + .4 * e.m) * (.35 + 1.2 * e.mor + .5 * e.eve))],
  ['sparrow', .15, 5, (e) => (e.dry + .2 * e.rain) * (1.5 * e.m + 1 * e.v) * (.8 + .6 * e.mor)],
  ['shrike', .13, 18, (e) => (e.au + .2 * e.wi) * (e.dry * (.8 * e.v + .4 * e.r + .3 * e.m) * (e.mor + .7 * e.day))],
  ['crow', .15, 20, (e) => (e.au + 2.2 * e.wi + .5 * e.sp + .3 * e.su) * ((e.dry + .35 * e.rain) * (.45 * e.f + .4 * e.v) * (.6 + .8 * e.eve))],
  ['pheasant', .18, 40, (e) => (1.7 * e.sp + .5 * e.su + .8 * e.au + .4 * e.wi) * (e.dry * (.6 * e.v + .3 * e.f) * (.3 + 1.1 * e.mor + .4 * e.eve))],
  ['wagtail', .13, 7, (e) => (e.dry + .3 * e.rain) * 1.5 * e.r],
  ['heron', .16, 30, (e) => (1 - .5 * e.wi) * ((.5 * e.r + .15 * e.v) * (.6 + .6 * e.eve))],
  ['geese', .20, 45, (e) => (e.au + 1.2 * e.wi) * (e.dry * (1.2 * e.v + .8 * e.r + .2 * e.m) * (e.eve + .15 * e.mor))],
  ['rooster', .15, 30, (e) => (e.dry + .3 * e.rain) * (1.3 * e.m + .35 * e.v) * (1.4 * e.mor + .15 * e.day)],
  ['dog', .13, 22, (e) => (1 * e.m + .15 * e.v) * (.6 + .6 * e.eve)],
  ['bell', .26, 75, (e) => (.9 * e.f + .3 * e.r) * (e.eve + .7 * e.mor)],
  ['chime', .11, 16, (e) => (.6 * e.m + .15 * e.f) * (.15 + 1.6 * e.wind)],
  ['frog', .17, 3, (e) => (1.2 * e.su + .5 * e.sp + .7 * e.au) * (e.rain * (2.6 * e.v + 1.6 * e.r + 1.2 * e.m + .3 * e.f))],
  ['thunder', .20, 150, (e) => (1.5 * e.su + .3 * e.sp + .6 * e.au) * (.3 * e.rain)],
  ['cuckoo', .19, 16, (e) => (e.su + .7 * e.sp) * e.dry * (1.1 * e.f + .8 * e.v + .6 * e.r + .4 * e.m) * (.7 + .6 * e.mor)],
  ['oriole', .16, 14, (e) => (e.su + .7 * e.sp) * e.dry * (1.2 * e.f + .5 * e.r + .3 * e.m) * (.6 + .6 * e.mor)],
  ['skylark', .13, 12, (e) => (1.6 * e.sp + .3 * e.su) * e.dry * (1.3 * e.v + .4 * e.r) * (e.day + .9 * e.mor + .1 * e.eve)],
  ['scops', .19, 11, (e) => (e.su + e.sp) * e.dry * e.eve * (1.7 * e.f + .7 * e.v + .9 * e.r + .7 * e.m)],
  ['swallow', .13, 9, (e) => (e.su + .9 * e.sp) * e.dry * (1.5 * e.m + .5 * e.v + .3 * e.r) * (1 - .6 * e.eve)],
  ['mengkong', .18, 6, (e) => e.su * e.rain * (2 * e.v + 1 * e.r + 1 * e.m)],
  ['woodpecker', .17, 16, (e) => (e.sp + 1.1 * e.wi + .2 * e.au) * e.dry * (1.2 * e.f + .15 * e.m) * (e.day + e.mor + .1 * e.eve)],
  ['duck', .16, 12, (e) => (1.5 * e.wi + .4 * e.au + .2 * e.sp) * (1.4 * e.r + .15 * e.v)],
  ['owl', .24, 25, (e) => 1.2 * e.wi * e.eve * (1.2 * e.f + .3 * e.r + .3 * e.m)],
];
/** 지금 상황에서 들릴 소리 하나를 고른다. 나올 만한 것이 적으면 조용히 넘긴다 */
export function pick(e, t, last, rnd = Math.random) { let sum = 0; const W = EVENTS.map(([n, , gap, w]) => { const x = t - (last[n] ?? -1e9) < gap * 1.8 ? 0 : Math.max(0, w(e)); sum += x; return x; }); if (rnd() > sum / (sum + .35)) return null; let k = rnd() * sum; for (let i = 0; i < W.length; i++) if (W[i] && (k -= W[i]) <= 0) return EVENTS[i]; return null; }
export const scene = (w, timeKey, rain, wind, sea = 'autumn', snow = 0, grey = 0) => ({ sp: +(sea === 'spring'), su: +(sea === 'summer'), au: +(sea === 'autumn'), wi: +(sea === 'winter'), snow, f: w[0], v: w[1], r: w[2], m: w[3], mor: +(timeKey === 'morning'), day: +(timeKey === 'day'), eve: +(timeKey === 'sunset'), rain, dry: (1 - rain) * (1 - .55 * snow) * (1 - .25 * grey), wind: clamp((wind - 1) / 1.3) * (1 - rain) });
export class Sound {
  constructor() { this.vol = .5; this.muted = false; this.ready = false; this.levels = {}; this.pcm = {}; this.bufs = {}; this.last = {}; this.log = []; this.nextEv = 0; this.wait = Object.keys(VOICES).flatMap((k) => k.startsWith('loop') ? [[k, 0]] : [[k, 0], [k, 1]]).sort((a, b) => a[1] - b[1]); }
  /** 출발 화면이 떠 있는 동안 소리를 하나씩 만들어 둔다 */
  prepare() { const step = () => { const j = this.wait.shift(); if (!j) return; const [k, n] = j, sr = RATE[k] || 32000, d = VOICES[k](sr, seeded(1234 + n * 777 + k.length * 91)); (this.pcm[k] ||= []).push([sr, d]); if (this.ready) this.hook(k); setTimeout(step, 40); }; setTimeout(step, 200); }
  hook(k) { for (const [sr, d] of this.pcm[k].splice(0)) { const b = this.ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); (this.bufs[k] ||= []).push(b); if (k.startsWith('loop')) { const L = this.L, out = L[{ loopNight: 'night', loopMeadow: 'meadow', loopCicada: 'cicada', loopDrops: 'drops', loopTractor: 'tractor', loopFrogs: 'frogs', loopMaemi: 'maemi', loopMalmae: 'malmae', loopTrain: 'train', loopLeaves: 'twigs', loopStream: 'stream' }[k]]; for (const [rate, pan] of k === 'loopTractor' ? [[1, .6]] : k === 'loopTrain' ? [[1, 0]] : [[1, -.65], [.94, .65]]) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; this.chain(this.loop(b, rate), p, out); } } } }
  async start() { if (this.ready) { if (this.ctx.state !== 'running') await this.ctx.resume(); return; } const c = this.ctx = picked.ctx || new (window.AudioContext || window.webkitAudioContext)(); this.ready = true; this.build(c); if (c.state !== 'running') await c.resume().catch(() => {}); }
  noise(c, sec, kind) { const n = (c.sampleRate * sec) | 0, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0, p0 = 0, p1 = 0, p2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } else if (kind === 'pink') { p0 = .99765 * p0 + w * .099; p1 = .963 * p1 + w * .2965; p2 = .57 * p2 + w * 1.0527; d[i] = (p0 + p1 + p2 + w * .1848) * .16; } else d[i] = w; } const f = Math.min(4000, n >> 3); for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * Math.sqrt(t) + d[n - f + i] * Math.sqrt(1 - t); } } b.usable = (n - Math.min(4000, n >> 3)) / c.sampleRate; return b; }
  loop(buf, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = buf.usable || buf.duration; s.playbackRate.value = rate; s.start(0, Math.random() * buf.duration * .8); return s; }
  filt(type, f, q = .7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  chain(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }
  build(c) {
    this.master = this.gain(0); this.an = c.createAnalyser(); this.an.fftSize = 2048; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; this.chain(this.master, comp, this.an, c.destination); this.applyVol();
    const ir = c.createBuffer(2, c.sampleRate * 1.9, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (.55 - .42 * t); d[i] = lp * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1); } } this.rev = c.createConvolver(); this.rev.buffer = ir; this.revG = this.gain(.5); this.chain(this.rev, this.revG, this.master);
    const white = this.noise(c, 5, 'white'), pink = this.noise(c, 7, 'pink'), brown = this.noise(c, 6, 'brown'); const L = (this.L = {});
    // 바람: 귀에 스치는 저역 + 속도에 따라 열리는 고역
    { const f = this.filt('bandpass', 320, .5), h = this.filt('highshelf', 1800); h.gain.value = -10; L.wind = this.gain(); this.windF = f; this.chain(this.loop(pink), f, h, L.wind, this.master); const l = this.filt('lowpass', 170); L.rumble = this.gain(); this.chain(this.loop(brown, .8), l, L.rumble, this.master); }
    // 숲과 풀을 스치는 바람
    { const f = this.filt('bandpass', 2600, .45); L.leaves = this.gain(); this.chain(this.loop(pink, 1.1), f, L.leaves, this.master); L.leaves.connect(this.rev); }
    // 타이어 구름음: 아스팔트 골재의 거친 결
    { const f = this.filt('bandpass', 620, .8), g = this.filt('peaking', 240, 1); g.gain.value = 6; L.tire = this.gain(); this.tireF = f; this.tireR = this.gain(); this.chain(L.tire, this.tireR, this.rev); this.tireS = this.loop(white, .7); this.chain(this.tireS, f, g, L.tire, this.master); }
    // 프리허브: 한 바퀴 분량의 딸깍임을 버퍼로 만들고 재생 속도로 회전수를 따른다
    { const T = 36, per = .02, n = (c.sampleRate * per * T) | 0, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let k = 0; k < T; k++) { const o = Math.round((k + (Math.random() - .5) * .05) * per * c.sampleRate), a = .75 + .25 * Math.random(); for (let i = 0; i < 420 && o + i < n; i++) if (o + i >= 0) { const t = i / c.sampleRate; d[o + i] += a * (Math.sin(6.283 * 3350 * t) * Math.exp(-t * 1500) * .6 + Math.sin(6.283 * 5400 * t + 1) * Math.exp(-t * 2300) * .4 + (Math.random() - .5) * Math.exp(-t * 3200) * .9 + Math.sin(6.283 * 1250 * t) * Math.exp(-t * 900) * .25); } } this.hub = c.createBufferSource(); this.hub.buffer = b; this.hub.loop = true; this.hub.start(); L.hub = this.gain(); this.chain(this.hub, this.filt('highpass', 900), L.hub, this.master); }
    // 체인: 페달링 때만 아주 작게
    { const f = this.filt('bandpass', 3100, 2.2); L.chain = this.gain(); const am = this.gain(.5), lfo = c.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 26; const lg = this.gain(.5); lfo.connect(lg); lg.connect(am.gain); lfo.start(); this.chainL = lfo; this.chain(this.loop(white), f, am, L.chain, this.master); }
    // 강물: 세 대역의 흐름 + 불규칙한 방울
    { L.river = this.gain(); for (const [f, q, g, r] of [[420, .6, .8, .7], [1150, .8, .5, 1], [3400, .7, .16, 1.2]]) { const a = this.gain(g); this.chain(this.loop(pink, r), this.filt('bandpass', f, q), a, L.river); } this.pan = c.createStereoPanner(); this.pan.pan.value = .45; this.chain(L.river, this.pan, this.master); L.stream = this.gain(); this.chain(L.stream, this.filt('lowpass', 5200), this.pan); }
    // 풀벌레·매미·빗방울·경운기: 만들어 둔 반복 소리. 먼 소리는 고역을 깎고 울림을 섞는다
    for (const [k, lp, rv] of [['night', 9000, .5], ['meadow', 9500, .25], ['cicada', 8000, .7], ['drops', 7000, .1], ['tractor', 900, .6], ['frogs', 5200, .35], ['maemi', 8500, .45], ['malmae', 7500, .5], ['train', 3800, .35], ['twigs', 7500, .3]]) { L[k] = this.gain(); const f = this.filt('lowpass', lp); this.chain(L[k], f, this.master); const g = this.gain(rv); this.chain(f, g, this.rev); }
    // 비: 넓게 깔리는 빗소리 + 숲에서는 잎에 부딪는 낮은 결 + 젖은 노면을 가르는 물소리
    { L.rain = this.gain(); this.chain(this.loop(white), this.filt('highpass', 1600), this.filt('lowpass', 4800), L.rain, this.master); L.canopy = this.gain(); this.chain(this.loop(pink, .9), this.filt('bandpass', 900, .5), L.canopy, this.master); L.spray = this.gain(); this.chain(this.loop(white, 1.1), this.filt('bandpass', 3600, .6), L.spray, this.master); }
    // 바람 부는 날: 벼와 억새의 마른 결, 전깃줄 우는 소리
    { L.reed = this.gain(); const f = (this.reedF = this.filt('bandpass', 4200, .8)); this.chain(this.loop(white, .9), f, L.reed, this.master); L.wire = this.gain(); this.wireF = [[210, 38, 1], [316, 46, .6], [427, 52, .35]].map(([fr, q, g]) => { const b = this.filt('bandpass', fr, q); this.chain(this.loop(pink), b, this.gain(g * 6), L.wire); return [b, fr]; }); L.wire.connect(this.master); L.wire.connect(this.rev); }
    L.birds = this.gain(1); L.birds.connect(this.master); const bs = this.gain(.9); L.birds.connect(bs); bs.connect(this.rev); this.nextEv = c.currentTime + 1; for (const k in this.pcm) this.hook(k);
  }
  /** 거리감을 주어 한 번 울린다 */
  shot(ev, t) { const [k, g] = ev, B = this.bufs[k]; if (!B) return false; const c = this.ctx, s = c.createBufferSource(), far = Math.random(), big = k === 'bell' || k === 'thunder' || k === 'geese'; s.buffer = B[Math.random() * B.length | 0]; s.playbackRate.value = k === 'bell' ? 1 : .95 + Math.random() * .1; const lp = this.filt('lowpass', big ? 3500 : 9000 - 5500 * far), a = this.gain(g * (big ? 1 : 1 - .65 * far)), p = c.createStereoPanner(); p.pan.value = (Math.random() * 1.6 - .8) * (big ? .5 : 1); this.chain(s, lp, a, p, this.L.birds); s.start(t); s.onended = () => p.disconnect(); this.last[k] = t; this.log.push([k, +t.toFixed(1)]); if (this.log.length > 60) this.log.shift(); return true; }
  /** 길에서 만난 동물이 내는 소리. dx, dz는 라이더에서 본 위치, yaw는 진행 방향 */
  spot(k, g, dx, dz, yaw, rate = 1) { if (!this.ready || !this.bufs[k]) return; const t = this.ctx.currentTime, d = Math.hypot(dx, dz) || 1, f = this.filt('lowpass', 12000 / (1 + d / 25)), w = this.gain(Math.min(.6, d / 60)); this.close(k, g / (1 + Math.pow(d / 22, 1.6)), rate * (.95 + Math.random() * .1), t, clamp((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(d, 6), -1, 1) * .8, [f, w]); }
  ring() { if (this.ready) this.close('ring', .17, 1, this.ctx.currentTime, .05); }
  /** 라이더 몸 가까이에서 나는 소리 */
  close(k, g, rate, t, pan = 0, far = null) { const B = this.bufs[k]; if (!B || g < .001) return; const s = this.ctx.createBufferSource(), a = this.gain(g), p = this.ctx.createStereoPanner(); s.buffer = B[Math.random() * B.length | 0]; s.playbackRate.value = rate; p.pan.value = pan; if (far) { this.chain(s, far[0], a, p, this.master); this.chain(a, far[1], this.rev); } else this.chain(s, a, p, this.master); s.start(t); s.onended = () => { p.disconnect(); if (far) far[1].disconnect(); }; this.last[k] = t; (this.count ||= {})[k] = (this.count[k] || 0) + 1; }
  /** 페달 밟는 소리와 숨. 힘과 오르막에 따라 숨이 서서히 차오르고, 내리막에서 페달을 멈추면 한숨 돌린다 */
  body(r, t) {
    const dt = Math.min(.5, Math.max(0, t - (this.bt ?? t))), g = r.f.grade, on = r.cadence > 1, B = (this.bd ||= { x: .1, peak: 0, next: t + 1, out: false, half: 0, rest: 0, hyu: -1e9 }); this.bt = t; const load = on ? clamp(.12 + .42 * r.effort + Math.max(0, g) * 9) : 0;
    B.x += (Math.max(.08, load) - B.x) * (1 - Math.exp(-dt / (load > B.x ? 9 : 13))); B.peak = Math.max(B.x, B.peak - dt * .012); const v = r.kind === 'm' ? .84 : 1;
    const h = Math.floor(r.phase / Math.PI); if (h !== B.half) { B.half = h; if (on) this.close('pedal', .022 + .105 * load, .88 + .16 * Math.random() - .12 * load, t, h % 2 ? .12 : -.12); }
    B.rest = !on && r.v > 3 && g < -.012 ? B.rest + dt : 0; if (B.rest > .9 && B.peak > .42 && t - B.hyu > 25) { B.hyu = t; B.peak = B.x *= .6; this.close('hyu', .13, v * (.97 + Math.random() * .06), t); B.next = t + 2.3; B.out = false; }
    if (t > B.next) { const per = 60 / (15 + 27 * B.x); this.close(B.out ? 'exhale' : 'inhale', /* 평지의 잔잔한 숨은 넣지 않는다. 몇 초마다 부푸는 잡음이라 파도 소리로 들린다 */ .11 * Math.pow(clamp((B.x - .4) / .6, 0, 1), 1.1) * (B.out ? 1 : .7), v * (.86 + .3 * B.x + Math.random() * .05), t); B.next = t + per * (B.out ? .56 : .44); B.out = !B.out; }
    this.levels.exert = B.x; this.levels.load = load;
  }
  /** 열차: 가까울수록 커지고, 산에서 나올 때 멀리서 기적을 울린다 */
  rail(tr) { if (!this.ready) return; const t = this.ctx.currentTime, k = tr.run ? Math.pow(clamp(1 - (tr.dist - 6) / 260), 2.2) : 0; this.levels.train = k * .5; this.L.train.gain.setTargetAtTime(k * .5, t, .25); if (tr.horn && this.bufs.horn) { const s = this.ctx.createBufferSource(), a = this.gain(.11), f = this.filt('lowpass', 1700), w = this.gain(1.2); s.buffer = this.bufs.horn[0]; this.chain(s, f, a, this.master); this.chain(a, w, this.rev); s.start(t); s.onended = () => a.disconnect(); this.last.horn = t; } }
  /* 일시정지: 소리를 줄인 뒤 오디오 장치까지 멈춘다 */
  pause(on) { this.halt = on; clearTimeout(this.haltT); if (!this.ready) return; this.applyVol(); if (on) this.haltT = setTimeout(() => { if (this.halt) this.ctx.suspend(); }, 400); else this.ctx.resume().catch(() => {}); }
  applyVol() { if (this.master) this.master.gain.setTargetAtTime(this.muted || this.halt ? 0 : this.vol * this.vol * 1.2, this.ctx.currentTime, .08); }
  update(r, w, timeKey, riverDist, wx = 'clear', windN = 1, rain = 0, sea = 'autumn', snow = 0) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, L = this.L, S = (k, v, tc = .18) => { this.levels[k] = v; L[k].gain.setTargetAtTime(v, t, tc); }, v = r.v, q = clamp(v / 13), e = scene(w, timeKey, rain, windN, sea, snow, +(wx === 'cloud')), hush = 1 - .35 * snow, near = riverDist < 1e6 ? Math.pow(clamp(1 - (riverDist - 8) / 85), 2) : 0;
    /* 바람은 주기 없이 흔들린다. 일정한 주기로 부풀면 파도 소리로 들린다 */ const B = (this.br ||= { v: .5, to: .5, at: 0, t }), bd = clamp(t - B.t, 0, .5); B.t = t; if (t > B.at) { B.to = Math.random(); B.at = t + 1.2 + Math.random() * 5; } B.v += (B.to - B.v) * (1 - Math.exp(-bd / 1.4));
    const gust = .9 + .1 * B.v, blow = e.wind * (.5 + .4 * B.v), calm = 1 - .45 * e.wind;
    S('wind', .004 + Math.pow(q, 1.5) * .13 * gust + .060 * blow, .35); S('rumble', Math.pow(q, 1.8) * .075 * gust + .028 * blow, .35); this.windF.frequency.setTargetAtTime(260 + 700 * q + 120 * blow, t, .4);
    { const k = (1 - .5 * rain) * (1 - .6 * e.wi - .25 * e.sp) * hush; S('leaves', (.002 + .010 * e.f + (.05 * e.f + .022 * e.v + .02 * e.m) * blow) * k, .8); S('twigs', (.02 + .10 * e.f + .03 * e.v + .03 * e.m) * (.7 + .5 * B.v) * (1 + 1.2 * blow) * k, .8); } S('reed', (.0025 + .020 * blow) * (e.v + .7 * e.r + .3 * e.m) * e.dry * (e.au + .8 * e.wi + .5 * e.su + .3 * e.sp), .6); this.reedF.frequency.setTargetAtTime(3400 + 1800 * blow, t, .5); S('wire', (.012 + .006 * e.wi) * Math.max(blow, .16 * e.wi) * (e.m + .6 * e.v + .4 * e.r), .8); for (const [b, f] of this.wireF) b.frequency.setTargetAtTime(f * (.92 + .16 * blow), t, .8);
    S('tire', Math.pow(q, 1.15) * .11 * (r.rough ? 2.1 : 1) * (1 - .35 * rain) * (1 - .3 * snow), .12); this.tireF.frequency.setTargetAtTime(420 + 760 * q, t, .15); this.tireS.playbackRate.setTargetAtTime(.45 + .6 * q, t, .15); S('spray', rain * Math.pow(q, 1.3) * .026, .15);
    S('rain', rain * (.0045 + .0015 * (e.v + e.r + e.m)), .8); S('canopy', rain * (.012 + .028 * e.f), .8); S('drops', rain * (.024 + .016 * e.f), .8);
    const on = r.coasting ? 1 : 0; S('hub', on * (.040 + .040 * q), on ? .05 : .03); this.hub.playbackRate.setTargetAtTime(clamp(v / 2.12 * 36 * .02, .05, 6), t, .06); S('chain', r.cadence > .5 ? .009 + .013 * r.effort : 0, .08); this.chainL.frequency.setTargetAtTime(clamp(r.cadence * 5.4, 6, 60), t, .1);
    this.tireR.gain.setTargetAtTime(r.under ? 1.6 : 0, t, .12); this.body(r, t);
    S('river', near * (.13 + .05 * rain) * (1 - .4 * e.wi), .5); S('stream', near * .34 * (1 - .4 * e.wi), .5); // 비가 오면 물이 분다
    S('night', (.010 + .055 * e.eve + .022 * e.mor + .02 * rain * (e.eve + .3)) * (.5 * e.f + .9 * e.v + .7 * e.r + .7 * e.m) * calm * (1 - .55 * rain) * (e.au + .55 * e.su), 1); S('meadow', (e.au + .6 * e.su) * e.dry * calm * (e.day + .45 * e.mor + .1 * e.eve) * .052 * (e.v + .6 * e.r + .5 * e.m + .1 * e.f), 1); S('cicada', e.au * e.dry * calm * (e.day + .25 * e.eve) * .034 * (e.f + .25 * e.r + .2 * e.m), 1);
    S('maemi', e.su * e.dry * calm * (e.day + .75 * e.mor + .15 * e.eve) * .046 * (e.f + .75 * e.m + .5 * e.r + .35 * e.v), 1); S('malmae', e.su * e.dry * calm * (e.day + .1 * e.mor + .25 * e.eve) * .024 * (.6 * e.f + e.m + .5 * e.r + .3 * e.v), 1.5);
    S('frogs', (e.sp + .8 * e.su) * (.9 * e.eve + .10 * e.mor + .04 * e.day + .45 * rain * (1 - .6 * e.eve)) * .085 * (e.v + .5 * e.r + .45 * e.m + .06 * e.f), 1.2);
    S('tractor', (1 - .9 * e.wi) * e.dry * (e.day + .7 * e.mor) * (.055 * e.v + .02 * e.m) * clamp(Math.sin(t * .085) * 2.2 - .3), 2); this.revG.gain.setTargetAtTime(.22 + .45 * e.f, t, .8);
    if (t > this.nextEv) { const ev = pick(e, t, this.last); if (ev) this.shot(ev, t + .05); this.nextEv = t + 6 + Math.random() * 10; /* 한 번 울면 한동안 조용하다 */ }
  }
  rms() { if (!this.ready) return 0; const b = new Float32Array(2048); this.an.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; return Math.sqrt(s / b.length); }
}
