// 한국 시골의 사철 소리를 표본 단위로 합성한다. 외부 음원은 쓰지 않는다.
// 각 함수는 (표본율, 난수)를 받아 Float32Array를 돌려준다. 원음의 음높이·박자·거친 정도를 따른다.
const TAU = 6.283185307;
const env = (t, a, d, r) => t < 0 || t > d ? 0 : Math.min(1, t / a) * Math.min(1, (d - t) / r);
class Pad {
  constructor(sr, sec) { this.sr = sr; this.d = new Float32Array(Math.ceil(sr * sec)); }
  /** 배음을 가진 소리. f(u): 음높이, h: 배음 세기, rough: 목쉰 떨림 [Hz, 깊이], br: 숨소리 */
  tone(t0, dur, f, amp, { h = [1], a = .008, r = .03, rough, br = 0, jit = 0, shape } = {}, rnd = Math.random) { const { sr, d } = this, n = Math.floor(dur * sr), o = Math.floor(t0 * sr); let ph = 0, j = 0, lp = 0; for (let i = 0; i < n && o + i < d.length; i++) { const t = i / sr, u = t / dur; if (jit && i % 48 === 0) j += (rnd() - .5) * jit - j * .12; const fr = f(u) * (1 + j); ph += TAU * fr / sr; let v = 0; for (let k = 0; k < h.length; k++) if (h[k] && fr * (k + 1) < sr * .45) v += h[k] * Math.sin(ph * (k + 1)); if (br) { lp += ((rnd() * 2 - 1) - lp) * .5; v += br * lp * (.6 + .4 * Math.sin(ph)); } if (rough) v *= 1 - rough[1] * (.5 + .5 * Math.sin(TAU * rough[0] * t)); d[o + i] += v * amp * env(t, a, dur, r) * (shape ? shape(u) : 1); } return this; }
  /** 공명 필터를 거친 잡음 */
  noise(t0, dur, fc, q, amp, { a = .004, r = .03, am, f2 } = {}, rnd = Math.random) { const { sr, d } = this, n = Math.floor(dur * sr), o = Math.floor(t0 * sr); let y1 = 0, y2 = 0; for (let i = 0; i < n && o + i < d.length; i++) { const t = i / sr, w = TAU * (f2 ? fc + (f2 - fc) * t / dur : fc) / sr, R = 1 - w / (2 * q), y = (1 - R) * (rnd() * 2 - 1) * 2 + 2 * R * Math.cos(w) * y1 - R * R * y2; y2 = y1; y1 = y; d[o + i] += y * amp * env(t, a, dur, r) * (am ? 1 - am[1] * (.5 + .5 * Math.sin(TAU * am[0] * t)) : 1); } return this; }
  done(peak = .9) { let m = 1e-6; for (const v of this.d) m = Math.max(m, Math.abs(v)); const k = peak / m; for (let i = 0; i < this.d.length; i++) this.d[i] *= k; return this.d; }
}
const S = {
  // 자전거 벨 "따르릉": 작은 놋쇠 종을 톱니 망치가 잇달아 때린다
  ring(sr, R) { const p = new Pad(sr, 1.7), f = 2050 + R() * 60; for (const [o, n] of [[.01, 7], [.40, 8]]) for (let i = 0; i < n; i++) { const t = o + i * .042, a = i === n - 1 ? 1 : .55 + .2 * R(), d = i === n - 1 ? 1.0 : .16; for (const [m, g, q] of [[1, 1, 5], [1.006, .6, 4.5], [2.42, .45, 8], [4.1, .16, 13]]) p.tone(t, d, () => f * m, a * g, { a: .001, r: .02, shape: (u) => Math.exp(-u * q * (d > .5 ? 1 : .35)) }, R); p.noise(t, .006, 6500, 1.5, .22 * a, { a: .001, r: .004 }, R); } return p.done(.8); },
  // 푸드덕: 날갯짓이 빨라졌다 멀어진다
  flutter(sr, R) { const p = new Pad(sr, 1.3); let t = .01; for (let i = 0; t < 1.1; i++) { const a = Math.exp(-t * 2.4) * (.7 + .3 * R()); p.noise(t, .045, 900 + 500 * R(), .9, a, { a: .008, r: .03 }, R).noise(t, .03, 3200, 1, a * .3, { a: .005, r: .02 }, R); t += .052 + .012 * R() + t * .012; } return p.done(.8); },
  // 고양이 "야옹": 입을 벌렸다 오므리며 배음의 무게가 옮겨 간다
  meow(sr, R) { const p = new Pad(sr, .85), k = .94 + R() * .14, f = (u) => k * (510 + 230 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 90 * u); p.tone(.02, .70, f, 1, { h: [.55, 1, .75, .32, .16, .08], a: .07, r: .28, br: .05, jit: .006, shape: (u) => .55 + .45 * Math.sin(Math.PI * u) }, R).tone(.02, .16, f, .5, { h: [.2, .3, .9, .8, .4], a: .03, r: .1 }, R).noise(.05, .6, 2400, 3, .05, { a: .1, r: .3 }, R); return p.done(.8); },
  // 풀숲을 헤치고 뛰는 소리
  rustle(sr, R) { const p = new Pad(sr, 1.6); for (let i = 0; i < 5; i++) { const t = .02 + i * .27, a = Math.exp(-i * .45); p.noise(t, .20, 3100, .8, a, { a: .03, r: .14, am: [38, .5] }, R).noise(t + .02, .09, 170, 1.2, a * .8, { a: .004, r: .07 }, R); } return p.done(.8); },
  // 페달: 신발과 크랭크에 힘이 실리는 "스윽" 한 번, 체인이 물리는 작은 결
  pedal(sr, R) { const p = new Pad(sr, .42), k = .92 + R() * .16; return p.noise(.01, .30, 330 * k, 1.3, 1, { a: .11, r: .16, f2: 620 * k }, R).noise(.03, .24, 1500 * k, 1.1, .22, { a: .08, r: .13, f2: 2300 * k }, R).tone(.02, .2, (u) => 92 - 20 * u, .28, { a: .05, r: .12 }, R).noise(.05, .2, 3300, 3, .07, { a: .05, r: .1, am: [42, .9] }, R).done(.8); },
  // 들숨: 콧속과 입천장을 스치는 바람, 끝으로 갈수록 높아진다
  inhale(sr, R) { const p = new Pad(sr, 1.0), k = .95 + R() * .1; return p.noise(.01, .85, 900 * k, 1.5, .8, { a: .42, r: .2, f2: 1350 * k }, R).noise(.01, .85, 2500 * k, 2.4, .5, { a: .46, r: .18, f2: 3100 * k }, R).noise(.03, .8, 5200, 1.2, .12, { a: .5, r: .16 }, R).done(.8); },
  // 날숨: 입을 조금 벌리고 "하아"
  exhale(sr, R) { const p = new Pad(sr, 1.15), k = .95 + R() * .1; return p.noise(.01, 1.0, 860 * k, 2, 1, { a: .09, r: .72, f2: 620 * k }, R).noise(.01, .95, 1500 * k, 2.6, .55, { a: .09, r: .7, f2: 1180 * k }, R).noise(.01, .8, 2900 * k, 2.2, .24, { a: .07, r: .6, f2: 2300 * k }, R).done(.8); },
  // "휴우~": 이 소리에서 우 소리로 입술이 모이며 길게 내려온다
  hyu(sr, R) { const p = new Pad(sr, 1.9), k = .96 + R() * .08; p.noise(.01, .34, 2500 * k, 3, .9, { a: .06, r: .2, f2: 1500 * k }, R).noise(.01, .5, 380, 3, .5, { a: .08, r: .3 }, R).noise(.22, 1.5, 1300 * k, 3.4, .8, { a: .16, r: 1.1, f2: 640 * k }, R).noise(.2, 1.5, 400 * k, 3.4, .75, { a: .2, r: 1.05, f2: 320 * k }, R).noise(.2, 1.2, 2700, 1.4, .10, { a: .15, r: .9 }, R); return p.tone(.12, 1.0, (u) => (262 - 74 * u) * k, .20, { h: [1, .55, .16, .07, .03], a: .16, r: .7, br: .5, jit: .012 }, R).done(.8); },
  // 디젤 기관차 기적: 멀리서 울리는 두 음
  horn(sr, R) { const p = new Pad(sr, 3.2); for (const [o, d] of [[.02, .75], [1.0, 1.7]]) for (const [f, a] of [[311, 1], [370, .9], [466, .55]]) p.tone(o, d, (u) => f * (1 - .02 * Math.exp(-u * 18)), a * .4, { h: [.7, 1, .7, .45, .3, .2, .1], a: .05, r: .16, br: .12 }, R); return p.done(); },
  // 열차 구름: 낮은 울림 위에 이음매를 넘는 "덜컹덜컹"
  loopTrain(sr, R) { const T = 2.64, n = Math.round(T * sr), x = Math.round(.3 * sr), p = new Pad(sr, T + .3), d = p.d; let l = 0, m = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; l = (l + .03 * w) / 1.03; m += (w - m) * .12; d[i] = l * 1.6 + m * .16; } const o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / x; o[i] = i < x ? d[i] * Math.sqrt(t) + d[n + i] * Math.sqrt(1 - t) : d[i]; } p.d = o; for (const b of [.05, 1.37]) for (const [q, a] of [[0, 1], [.13, .8], [.52, .9], [.65, .7]]) p.noise(b + q, .11, 190, 1.4, 1.5 * a, { a: .003, r: .09 }, R).noise(b + q, .05, 950, 1.6, .5 * a, { a: .002, r: .04 }, R); return p.done(); },
  // 까치: "깍깍깍깍" 거친 소리가 1초에 7번쯤
  magpie(sr, R) { const n = 4 + (R() * 5 | 0), p = new Pad(sr, n * .15 + .3); let t = .02; for (let i = 0; i < n; i++) { const f = 1150 + R() * 120, d = .075 + R() * .025; p.tone(t, d, (u) => f * (1.12 - .3 * u), .5, { h: [.5, 1, .75, .5, .3, .2], rough: [150 + R() * 30, .75], br: .9, a: .005, r: .02 }, R).noise(t, d, 2700, 2.2, 1.1, { am: [150, .7], r: .02 }, R); t += .125 + R() * .03; } return p.done(); },
  // 박새: "쯔삐 쯔삐 쯔삐"
  tit(sr, R) { const n = 3 + (R() * 4 | 0), p = new Pad(sr, n * .34 + .3), f = 3900 + R() * 400; for (let i = 0; i < n; i++) p.tone(.02 + i * .33, .09, (u) => f * (1.62 - .1 * u), .8, { h: [1, .05], a: .01 }).tone(.02 + i * .33 + .12, .14, (u) => f * (1.04 - .05 * u), 1, { h: [1, .08], a: .012 }); return p.done(); },
  // 직박구리: "삐이이익" 하고 휘며 날카롭게
  bulbul(sr, R) { const n = 2 + (R() * 2 | 0), p = new Pad(sr, n * .5 + .4); for (let i = 0; i < n; i++) { const f = 2900 + R() * 500; p.tone(.02 + i * (.44 + R() * .05), .30 + R() * .08, (u) => f * (1 + .34 * Math.sin(u * 2.7) - .18 * u) * (1 + .035 * Math.sin(u * 62)), 1, { h: [1, .35, .16, .05], rough: [58, .35], br: .12, a: .02, r: .07 }, R); } return p.done(); },
  // 멧비둘기: "구구 꾸꾸—" 낮고 쉰 네 음절
  dove(sr, R) { const rep = 2 + (R() * 2 | 0), p = new Pad(sr, rep * 2 + .4), k = .96 + R() * .08; for (let r = 0; r < rep; r++) for (const [o, d, f, a, rg] of [[0, .30, 470, .8, .55], [.40, .34, 505, .9, .6], [.98, .19, 545, 1, 0], [1.30, .30, 520, 1, 0]]) p.tone(.03 + r * 1.95 + o, d, (u) => f * k * (.95 + .07 * Math.sin(u * 3.1)), a, { h: [1, .13, .05], rough: rg ? [27, rg] : null, br: .16, a: .05, r: .09 }, R); return p.done(); },
  // 참새 몇 마리: "짹 짹짹"
  sparrow(sr, R) { const n = 6 + (R() * 9 | 0), p = new Pad(sr, 2.6); for (let i = 0; i < n; i++) { const f = 3600 + R() * 1500, d = .05 + R() * .05, up = R() < .5; p.tone(.02 + R() * 2.35, d, (u) => f * (up ? 1 + .3 * Math.sin(u * 3.14) : 1.35 - .42 * u), .4 + R() * .6, { h: [1, .42, .16], a: .006, r: .02, rough: [120, .25] }, R); } return p.done(); },
  // 때까치: 가을 텃세 울음 "키이키키키키"
  shrike(sr, R) { const n = 9 + (R() * 7 | 0), p = new Pad(sr, n * .105 + .5); let t = .02; for (let i = 0; i < n; i++) { const f = 2500 + 250 * Math.sin(i * .5) + R() * 120; p.tone(t, .072, (u) => f * (1.15 - .28 * u), .6 + .4 * Math.sin(i / n * 3.14), { h: [.8, 1, .5, .25], rough: [210, .6], br: .5, a: .004, r: .02 }, R); t += .095 + R() * .015; } return p.done(); },
  // 큰부리까마귀: "까악 까악"
  crow(sr, R) { const n = 2 + (R() * 3 | 0), p = new Pad(sr, n * .75 + .3), f = 560 + R() * 60; for (let i = 0; i < n; i++) p.tone(.02 + i * .72, .36, (u) => f * (.92 + .2 * Math.sin(Math.min(1, u * 1.5) * 3.14) - .1 * u), 1, { h: [.5, .9, 1, .8, .5, .3, .2], rough: [72, .45], br: .7, a: .025, r: .10, jit: .01 }, R); return p.done(); },
  // 기러기 떼: 저녁 논 위로 "끼룩 끼룩"
  geese(sr, R) { const T = 9, p = new Pad(sr, T + .5); for (let b = 0; b < 9; b++) { const f = 430 + R() * 170, g = .3 + R() * .7; let t = R() * 1.6; while (t < T - .4) { const far = Math.sin(3.14 * t / T); p.tone(t, .10, (u) => f * (1 + .1 * u), g * far * .8, { h: [.6, 1, .7, .4, .25, .1], rough: [95, .3], br: .2, a: .012, r: .03 }, R).tone(t + .105, .17, (u) => f * 1.5 * (1.06 - .16 * u), g * far, { h: [.8, 1, .5, .28, .12], rough: [95, .25], br: .2, a: .012, r: .07 }, R); t += .55 + R() * 1.2; } } return p.done(); },
  // 꿩: "꿔엉 꿩!" 뒤에 날개 치는 소리
  pheasant(sr, R) { const p = new Pad(sr, 1.5), H = [.6, 1, .9, .7, .5, .35, .2]; p.tone(.02, .16, (u) => 820 * (.9 + .25 * u), .9, { h: H, rough: [88, .6], br: .7, a: .01 }, R).tone(.24, .30, (u) => 900 * (1.12 - .3 * u), 1, { h: H, rough: [88, .6], br: .8, a: .01, r: .1 }, R); for (let i = 0; i < 9; i++) p.noise(.66 + i * .055, .04, 170, 1.2, 1.6 * (1 - i / 11), { r: .02 }, R); return p.done(); },
  // 왜가리: "왝"
  heron(sr, R) { const p = new Pad(sr, .9); p.tone(.02, .34, (u) => 330 * (1.15 - .35 * u), 1, { h: [.4, .8, 1, .9, .8, .6, .4, .3], rough: [46, .7], br: 1.2, a: .015, r: .12, jit: .03 }, R); return p.done(); },
  // 할미새: 물가를 튀며 "찌찟 찌찟"
  wagtail(sr, R) { const p = new Pad(sr, 1.5); for (let i = 0; i < 3; i++) for (const o of [0, .1]) p.tone(.02 + i * .42 + o, .055, (u) => 5600 * (1.12 - .25 * u), 1, { h: [1, .15], a: .005, r: .02 }); return p.done(); },
  // 수탉: "꼬끼오오—"
  rooster(sr, R) { const p = new Pad(sr, 2.3), H = [.7, 1, .9, .55, .4, .28, .15], o = { h: H, rough: [62, .2], br: .22, jit: .006 }; p.tone(.02, .15, (u) => 520 + 120 * u, .7, { ...o, r: .03 }, R).tone(.21, .19, (u) => 700 + 160 * u, .85, { ...o, r: .03 }, R).tone(.45, 1.35, (u) => u < .22 ? 860 + 500 * u : 970 - 90 * u - 330 * Math.max(0, u - .7) * 2, 1, { ...o, a: .04, r: .45 }, R); return p.done(); },
  // 마을 개: "멍 멍멍"
  dog(sr, R) { const n = 2 + (R() * 3 | 0), p = new Pad(sr, n * .5 + .5), f = 330 + R() * 160; let t = .02; for (let i = 0; i < n; i++) { p.tone(t, .15, (u) => f * (.85 + .5 * Math.sin(Math.min(1, u * 1.8) * 3.14) - .15 * u), 1, { h: [.9, 1, .75, .5, .3, .2, .1], br: .5, rough: [70, .25], a: .006, r: .07 }, R).noise(t, .11, 950, 2, .7, { r: .06 }, R); t += .24 + R() * .28; } return p.done(); },
  // 청개구리: 비 올 때 "꽥꽥꽥꽥"
  frog(sr, R) { const n = 7 + (R() * 12 | 0), p = new Pad(sr, n * .19 + .3), f = 1250 + R() * 200; for (let i = 0; i < n; i++) p.tone(.02 + i * (.172 + R() * .01), .092, (u) => f * (.96 + .08 * u), .75 + .25 * Math.sin(i / n * 3.14), { h: [.6, 1, .5, .15], rough: [118, .9], a: .008, r: .02, br: .1 }, R); return p.done(); },
  // 산사의 범종: 맥놀이가 남는 긴 울림
  bell(sr) { const p = new Pad(sr, 11), d = p.d; for (const [f, a, k, b] of [[98, 1, .22, .36], [168, .75, .34, .5], [262, .5, .55, .8], [387, .32, .9, 1.1], [531, .2, 1.4, 1.6], [712, .12, 2.2, 0], [960, .08, 3.5, 0]]) for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] += a * Math.exp(-t * k) * (b ? .5 * Math.sin(TAU * f * t) + .5 * Math.sin(TAU * (f + b) * t) : Math.sin(TAU * f * t)) * Math.min(1, t / .006); } p.noise(0, .12, 420, 1, .5, { r: .1 }); return p.done(); },
  // 처마 끝 풍경
  chime(sr, R) { const p = new Pad(sr, 3.4), d = p.d; let t0 = 0; for (let n = 0; n < 2 + (R() * 3 | 0); n++) { const g = .4 + R() * .6; for (const [m, a, k] of [[1, 1, 1.7], [2.74, .55, 3], [5.2, .28, 5], [8.1, .1, 9]]) { const f = 1420 * m; for (let i = Math.floor(t0 * sr), j = 0; i < d.length; i++, j++) { const t = j / sr; d[i] += g * a * Math.exp(-t * k) * Math.sin(TAU * f * t) * Math.min(1, t / .002); } } t0 += .25 + R() * .7; } const c = Math.floor(sr * .3); for (let i = 0; i < c; i++) d[d.length - 1 - i] *= i / c; return p.done(); },
  // 먼 천둥
  thunder(sr, R) { const p = new Pad(sr, 7.5), d = p.d; let a = 0, b = 0, e = 0, g = 1; for (let i = 0; i < d.length; i++) { const t = i / sr; a += ((R() * 2 - 1) - a) * .012; b += (a - b) * .02; if (i % 4000 === 0) g = .35 + R() * .65; e += (g - e) * .0004; d[i] = (b * 5 + a * .35 * Math.exp(-t * 1.4)) * Math.min(1, t / .25) * Math.exp(-t * .55) * e; } const c = sr * 1; for (let i = 0; i < c; i++) d[d.length - 1 - i] *= i / c; return p.done(); },
  /* --- 봄·여름·겨울 --- */
  // 뻐꾸기: "뻐꾹 뻐꾹" 단3도 아래로 떨어지는 두 음
  cuckoo(sr, R) { const n = 3 + (R() * 4 | 0), p = new Pad(sr, n * 1.25 + .5), k = .97 + R() * .06, o = { h: [1, .09, .03], br: .10, a: .018, r: .05 }; for (let i = 0; i < n; i++) p.tone(.03 + i * 1.22, .15, (u) => 672 * k * (.97 + .04 * Math.sin(u * 3.1)), .95, o, R).tone(.03 + i * 1.22 + .30, .26, (u) => 545 * k * (1.01 - .03 * u), 1, { ...o, r: .1 }, R); return p.done(); },
  // 꾀꼬리: "호이 호이호—" 맑은 피리 소리
  oriole(sr, R) { const n = 1 + (R() * 2 | 0), p = new Pad(sr, n * 1.7 + .4), o = { h: [1, .16, .05], br: .05, a: .02, r: .05 }; for (let i = 0; i < n; i++) { const t = .03 + i * 1.6, k = .95 + R() * .12; p.tone(t, .15, (u) => k * (1500 + 500 * u), .7, o, R).tone(t + .19, .20, (u) => k * (2250 - 760 * u), 1, o, R).tone(t + .43, .13, (u) => k * (1650 + 420 * u), .85, o, R).tone(t + .59, .40, (u) => k * (2060 - 640 * Math.min(1, u * 1.5)), 1, { ...o, r: .16 }, R); } return p.done(); },
  // 종달새: 보리밭 위로 떠서 쉬지 않고 지저귄다
  skylark(sr, R) { const T = 6.5, p = new Pad(sr, T + .2); let t = .02, f = 3600; while (t < T - .2) { const m = 2 + (R() * 5 | 0), d = .035 + R() * .05, nf = 2700 + R() * 2700, up = R() < .5 ? 1 : -1; f = nf; for (let i = 0; i < m && t < T - .1; i++) { p.tone(t, d, (u) => f * (1 + up * .16 * (u - .5) + .05 * Math.sin(u * 20)), (.45 + .55 * R()) * Math.min(1, t * 1.5) * Math.min(1, (T - t) * .8), { h: [1, .12], a: .006, r: .014 }); t += d + .012; } t += .01 + R() * .03; } return p.done(); },
  // 소쩍새: 해 질 녘 산기슭에서 "솟 쩍쩍"
  scops(sr, R) { const n = 3 + (R() * 3 | 0), p = new Pad(sr, n * 1.75 + .3), k = .97 + R() * .06, o = { h: [1, .10, .03], br: .06, a: .012, r: .04 }; for (let i = 0; i < n; i++) { const t = .03 + i * 1.72; p.tone(t, .10, (u) => 930 * k * (.96 + .05 * u), .7, o, R).tone(t + .27, .15, (u) => 1130 * k * (1.02 - .05 * u), 1, o, R).tone(t + .52, .17, (u) => 1085 * k * (1.02 - .06 * u), .95, { ...o, r: .07 }, R); } return p.done(); },
  // 제비: 빨랫줄에서 "지지배배 지지배배 지르르"
  // 물총새: 날아가며 내는 가늘고 날카로운 "찌이, 찌잇"
  kingfisher(sr, R) { const p = new Pad(sr, 1.1); for (const [o, d, a] of [[.02, .16, 1], [.30, .10, .8], [.46, .09, .7], [.66, .07, .45]]) p.tone(o, d, (u) => 6700 * (1.05 - .11 * u), a, { h: [1, .12], a: .008, r: .04 }, R); return p.done(.8); },
  swallow(sr, R) { const p = new Pad(sr, 2.5); let t = .02; for (let i = 0; i < 15; i++) { const f = 3300 + R() * 2200, d = .035 + R() * .045, up = R() < .5 ? .25 : -.25; p.tone(t, d, (u) => f * (1 + up * (u - .5)), .5 + .5 * R(), { h: [1, .25, .08], a: .005, r: .015 }); t += d + .02 + R() * .05; } p.tone(t, .42, (u) => 3900 - 700 * u, .8, { h: [1, .5, .25], rough: [46, .9], a: .02, r: .08, br: .15 }, R); return p.done(); },
  // 맹꽁이: 장맛비에 "맹— 꽁— 맹— 꽁—"
  mengkong(sr, R) { const n = 5 + (R() * 5 | 0), p = new Pad(sr, n * .62 + .4), f = 470 + R() * 50; for (let i = 0; i < n; i++) p.tone(.02 + i * .62, .23, (u) => f * (1.02 - .05 * u), .9, { h: [.5, 1, .7, .4, .2], rough: [52, .6], br: .15, a: .025, r: .06 }, R).tone(.02 + i * .62 + .31, .23, (u) => f * 1.3 * (1 - .05 * u), .8, { h: [.8, 1, .5, .2], rough: [66, .6], br: .15, a: .025, r: .06 }, R); return p.done(); },
  // 딱따구리: 마른 나무를 두드리는 "따라라라락"
  woodpecker(sr, R) { const p = new Pad(sr, 1.6), f = 880 + R() * 260; let t = .02, g = .055; for (let i = 0; i < 17; i++) { p.noise(t, .035, f, 5, 1.2 * (1 - i / 24), { a: .001, r: .026 }, R).noise(t, .012, 2600, 1.5, .5, { a: .001, r: .008 }, R); t += g; g *= .985; } return p.done(); },
  // 청둥오리: 겨울 강에서 "꽥 꽥꽥꽥"
  duck(sr, R) { const n = 4 + (R() * 4 | 0), p = new Pad(sr, n * .24 + .5); let t = .02; for (let i = 0; i < n; i++) { const f = 300 + 40 * R(), d = i ? .13 : .22; p.tone(t, d, (u) => f * (1.18 - .28 * u), 1 - .6 * i / n, { h: [.3, .6, .9, 1, .9, .7, .5, .35], rough: [92, .4], br: .8, a: .01, r: .045 }, R); t += d + .07; } return p.done(); },
  // 수리부엉이: 겨울 저녁 숲의 "우— 훗"
  owl(sr, R) { const n = 2, p = new Pad(sr, 6.2), k = .95 + R() * .1; for (let i = 0; i < n; i++) p.tone(.05 + i * 3.1, .52, (u) => 300 * k * (.96 + .07 * Math.sin(u * 3.1)), 1, { h: [1, .12, .03], br: .14, a: .09, r: .18 }, R).tone(.05 + i * 3.1 + .66, .24, (u) => 268 * k * (1 - .06 * u), .8, { h: [1, .1], br: .14, a: .04, r: .13 }, R); return p.done(); },
  /* --- 반복 재생용(처음과 끝이 이어진다) --- */
  // 왕귀뚜라미 "뜨르르르" + 방울벌레 "리—잉" + 긴꼬리 "루루루루"
  loopNight(sr, R) { const T = 13, p = new Pad(sr, T); for (let c = 0; c < 4; c++) { const f = 3500 + c * 170 + R() * 60, g = [.9, .5, .35, .22][c]; let t = R() * .8; while (t < T - 1.1) { const n = 5 + (R() * 6 | 0); for (let i = 0; i < n; i++) p.tone(t + i * .046, .034, () => f, g * (1 - .45 * i / n), { h: [1, .1], a: .007, r: .013 }); t += n * .046 + .35 + R() * .5; } } for (let c = 0; c < 2; c++) { let t = .5 + R(); while (t < T - 1.6) { p.tone(t, 1.05, () => 4150 + c * 190, .42 - c * .15, { h: [1], rough: [31, .92], a: .35, r: .4 }); t += 1.5 + R() * 1.1; } } p.tone(0, T, () => 2350, .22, { h: [1], rough: [Math.round(41 * T) / T, .95], a: .5, r: .5 }); return p.done(.8); },
  // 낮 풀밭: 여치류 "찌르르르"와 풀무치의 마른 날갯소리
  loopMeadow(sr, R) { const T = 11, p = new Pad(sr, T); for (let c = 0; c < 3; c++) { let t = R() * 2; while (t < T - 1.6) { const d = .7 + R() * .8; p.noise(t, d, 6900 + c * 800, 16, 1.1 - c * .3, { am: [34 + c * 7, .95], a: .15, r: .18 }, R); t += d + .7 + R() * 1.8; } } for (let i = 0; i < 5; i++) { const t = R() * (T - 1); for (let k = 0; k < 9; k++) p.noise(t + k * .035, .016, 5200, 2.5, .8, { r: .008 }, R); } return p.done(.7); },
  // 늦털매미: "씨익— 씨익—" 숲에서 천천히 커졌다 작아진다
  loopCicada(sr, R) { const T = 12, p = new Pad(sr, T); for (let c = 0; c < 2; c++) for (let t = c * .7; t < T - 1.9; t += 1.9) { p.noise(t, 1.25, 5600 + c * 650, 9, 1 - c * .45, { am: [96 + c * 11, .7], a: .35, r: .25, f2: 6300 + c * 650 }, R).noise(t + 1.25, .32, 5000 + c * 600, 8, .55 - c * .2, { am: [96, .8], a: .04, r: .2 }, R); } return p.done(.7); },
  // 무논의 참개구리 떼: "꾸르르륵 꾸르르륵"
  loopFrogs(sr, R) { const T = 12, p = new Pad(sr, T); for (let c = 0; c < 13; c++) { const f = 760 + R() * 620, g = .18 + Math.pow(R(), 1.6) * .8, q = 21 + R() * 16; let t = R() * 1.6; while (t < T - .8) { const d = .28 + R() * .34; p.tone(t, d, (u) => f * (.92 + .14 * Math.sin(u * 3.1)), g, { h: [.6, 1, .55, .22, .1], rough: [q, .93], br: .22, a: .05, r: .09 }, R); t += d + .22 + R() * (R() < .2 ? 2.4 : .6); } } return p.done(.8); },
  // 참매미: "맴 맴 맴 맴 매—앰"
  loopMaemi(sr, R) { const T = 15, p = new Pad(sr, T); for (const [t0, k, g] of [[.2, 1, 1], [7.6, 1.07, .7]]) { let t = t0; for (let i = 0; i < 11; i++) { const a = g * (.35 + .65 * Math.min(1, i / 5)), d = .30; p.noise(t, d, 4100 * k, 7, a, { am: [118, .6], a: .07, r: .12, f2: 4750 * k }, R).noise(t, d, 8000 * k, 6, a * .3, { am: [118, .6], a: .07, r: .12 }, R); t += .385; } p.noise(t, 2.2, 4800 * k, 7, g * 1.05, { am: [118, .6], a: .05, r: 1.7, f2: 3500 * k }, R); } return p.done(.75); },
  // 말매미: 한낮 가로수의 "쏴—" 하는 합창
  loopMalmae(sr, R) { const T = 12, p = new Pad(sr, T); for (let c = 0; c < 6; c++) for (let t = -2 + c * .63; t < T; t += 3.8) { const s = Math.max(0, t), d = Math.min(T, t + 4.6) - s; if (d > .5) p.noise(s, d, 5300 + c * 330, 5, .8, { am: [150 + c * 13, .35], a: Math.min(1.1, d * .45), r: Math.min(1.3, d * .45) }, R); } return p.done(.6); },
  // 우산·헬멧·잎에 떨어지는 굵은 빗방울
  // 잎이 서로 스치는 소리: 고른 바람 소리가 아니라 작은 부딪힘이 불규칙하게 모인 것
  loopLeaves(sr, R) { const T = 13, p = new Pad(sr, T), tick = (t, a) => p.noise(((t % T) + T) % T * (1 - .04 / T), .006 + R() * R() * .03, 2200 + R() * 4200, .8 + R() * 1.4, a * (.15 + R() * R()), { a: .001, r: .008 }, R); for (let i = 0; i < 700; i++) tick(R() * T, .5); for (let k = 0; k < 17; k++) { const t0 = R() * T, n = 10 + R() * 30; for (let i = 0; i < n; i++) tick(t0 + (R() + R()) * (.2 + R() * .5), .9); } return p.done(.6); },
  // 여울: 자갈 사이에서 공기 방울이 튀는 높고 낮은 울림
  loopStream(sr, R) { const T = 12, p = new Pad(sr, T); for (let i = 0; i < 1500; i++) { const f = 320 * Math.pow(6, R() * R()), d = Math.min(.09, 9 / f + .008 + R() * .02), up = 1.04 + R() * .3, a = (.12 + R() * R() * .9) * Math.sqrt(500 / f); p.tone(R() * (T - .1), d, (u) => f * (1 + (up - 1) * u), a, { a: .002, r: .008, shape: (u) => Math.exp(-u * 3.2) }, R); } return p.done(.6); },
  loopDrops(sr, R) { const T = 9, p = new Pad(sr, T); for (let i = 0; i < 430; i++) { const f = 900 + R() * R() * 5200; p.noise(R() * (T - .05), .012 + R() * .02, f, 1.6, .15 + R() * R() * .9, { a: .001, r: .012 }, R); } return p.done(.7); },
  // 논 너머 경운기: "통통통통"
  loopTractor(sr, R) { const hz = 7.5, n = 60, T = n / hz, p = new Pad(sr, T); for (let i = 0; i < n; i++) { const t = i / hz, g = .85 + R() * .15; p.tone(t, .10, (u) => 118 - 48 * u, g, { h: [1, .5, .25], a: .003, r: .06 }).noise(t, .05, 380, 1.4, .8 * g, { r: .035 }, R).noise(t + .066, .03, 1300, 2, .16, { r: .02 }, R); } return p.done(.8); },
};
export default S;
