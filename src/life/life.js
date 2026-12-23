// 길에서 만나는 것들. 앞쪽 길가에 하나씩 나타나 라이더와 벨 소리에 반응하고, 지나가면 사라진다
import { Draw } from './draw.js';
import { QUAD, BIRD } from './models.js';
import { nearMain, nearBranch, ditchAt, point, ground, mask, wrapS, branchOf, nearRiver, river, onBridge, underRail, halfAt, nearRoad, roadY, LENGTH } from '../world/route.js';
import { clamp, lerp } from '../core/noise.js';
const R = Math.random, rr = (a, b) => a + (b - a) * R(), ang = (a) => Math.atan2(Math.sin(a), Math.cos(a)), yawTo = (dx, dz) => Math.atan2(-dx, -dz), turn = (a, b, k) => a + ang(b - a) * k, P = {}, NR = {}, N2 = {};
const ahead2 = (d) => (d > LENGTH / 2 ? d - LENGTH : d < -LENGTH / 2 ? d + LENGTH : d), ahead = (s, d) => { const b = branchOf(s); return b ? Math.min(b.end - 1, s + d) : wrapS(s + d); };
/** 언제 어디서 만나는지. e: f 숲, v 들녘, r 강변, m 마을 · sp/su/au/wi · mor/day/eve · dry 비·눈 없음 */
export const MEET = {
  squirrel: { w: (e) => 1.9 * e.f * e.dry, gap: 260 },
  chipmunk: { w: (e) => (1.2 * e.f + .25 * e.v) * e.dry * (1 - e.wi), gap: 380 }, // 겨울잠
  gorani: { w: (e) => (.5 * e.f + .9 * e.v + .7 * e.r) * (.45 + e.mor + .9 * e.eve), gap: 700 },
  cat: { w: (e) => 1.3 * e.m * (.25 + .75 * e.dry), gap: 420 },
  dog: { w: (e) => 1.0 * e.m * e.dry, gap: 650 },
  farmer: { w: (e) => (1.1 * e.v + .6 * e.m) * e.dry * (1 - .85 * e.wi) * (1.2 - .5 * e.eve), gap: 800 },
  sparrow: { w: (e) => (1.1 * e.v + 1.1 * e.m) * (.2 + .8 * e.dry), gap: 220 },
  magpie: { w: (e) => .5 * e.v + .7 * e.m + .3 * e.r + .15 * e.f, gap: 420 },
  pheasant: { w: (e) => (.6 * e.v + .35 * e.f + .2 * e.r) * e.dry * (.7 + .6 * e.sp), gap: 900 },
  egret: { w: (e) => (1.2 * e.v + .6 * e.r) * (1 - .35 * e.wi), gap: 380 }, // 겨울에는 텃새인 왜가리
  swallow: { w: (e) => (e.sp + e.su) * e.dry * (1.0 * e.v + 1.3 * e.m + .5 * e.r) * (1 - .4 * e.eve), gap: 700 }, // 여름 철새
  kingfisher: { w: (e) => 1.5 * e.r * (1 - .75 * e.wi) * (.3 + .7 * e.dry), gap: 600 },
  duck: { w: (e) => 1.7 * e.r, gap: 420 },
  goose: { w: (e) => (e.au + 1.2 * e.wi) * e.dry * (1.0 * e.v + .8 * e.r + .5 * e.m) * (.25 + e.eve + .5 * e.mor), gap: 1100 },
};
const FLY = { sparrow: { n: () => 6 + (R() * 7 | 0), trig: 9.5, v: 7.5, up: 3.2, hz: 15, amp: 1.0, spread: 1.1, lat: [3.4, 4.0], d: [55, 85], snd: ['flutter', .10] }, magpie: { n: () => 1 + (R() * 2 | 0), trig: 10, v: 6.5, up: 2.6, hz: 5, amp: .75, spread: 1.1, lat: [3.4, 4.1], d: [55, 90], snd: ['magpie', .16] }, pheasant: { n: () => 1, trig: 12, v: 11, up: 3.4, hz: 9, amp: .9, spread: 0, lat: [3.7, 4.3], d: [55, 85], snd: ['pheasant', .22] }, egret: { n: () => 1 + (R() * 1.6 | 0), trig: 24, v: 6.2, up: 1.5, hz: 2.1, amp: .62, spread: 5, lat: [8.5, 20], d: [85, 130], snd: ['heron', .10] } };
const MOVES = {
  /* 앉아 있다가 날아오르는 새 */
  bird(a, dt, L) {
    const F = FLY[a.k]; let live = false; if (!a.go && (a.near < F.trig || L.rung(a, 42))) { a.go = true; L.say(F.snd[0], F.snd[1], a.x, a.z); if (a.k !== 'sparrow') L.say('flutter', .07, a.x, a.z, .62); }
    for (const b of a.list) { if (a.go && (b.wait -= dt) <= 0) { if (!b.fly) { b.fly = 1; b.v = .5; b.ph = R() * 6; b.yaw = b.to + clamp(ang(b.yaw - b.to), -.7, .7); } b.t += dt; b.v += (F.v - b.v) * (1 - Math.exp(-dt * 2.6)); const up = F.up * Math.exp(-b.t * .34) * (a.k === 'pheasant' && b.t > 1.8 ? 0 : 1); b.y += up * b.v / F.v * dt * 1.3; if (a.k === 'pheasant' && b.t > 1.8) b.y = Math.max(b.y - .5 * dt, b.y0 + 2.2); const dy = ang(b.to + Math.sin(b.t * .8 + b.wob) * .22 - b.yaw); b.yaw += dy * (1 - Math.exp(-dt * 2.2)); b.roll = clamp(dy, -.6, .6); b.x -= Math.sin(b.yaw) * b.v * dt; b.z -= Math.cos(b.yaw) * b.v * dt; b.ph += dt * F.hz * 6.283; b.pitch = .30 * up / F.up; b.glide = a.k === 'pheasant' ? b.t > 2 : a.k !== 'sparrow' && b.t > 2 && Math.sin(b.t * 1.7 + b.wob) > .35; b.amp = F.amp; if (b.t < (a.k === 'egret' ? 26 : 11)) live = true; else continue; }
      else { live = true; if (a.k === 'egret') { b.hop -= dt; if (b.hop < 0) { b.hop = rr(3, 7); b.want = b.yaw + rr(-.8, .8); } b.yaw = turn(b.yaw, b.want ?? b.yaw, 1 - Math.exp(-dt * .8)); } else { b.hop -= dt; if (b.hop < 0) { b.hop = rr(.5, 1.9); b.want = R() * 6.28; b.jump = R() < .6 ? 1 : 0; b.peck = R() < .6 ? 1 : 0; } if (b.jump > 0) { b.jump -= dt * 5; b.yaw = turn(b.yaw, b.want, 1 - Math.exp(-dt * 12)); const v = (a.k === 'magpie' ? .9 : .5) * dt, nx = b.x - Math.sin(b.yaw) * v, nz = b.z - Math.cos(b.yaw) * v; if (Math.hypot(nx - a.x, nz - a.z) < F.spread) { b.x = nx; b.z = nz; } } b.y = b.y0 + Math.max(0, Math.sin(Math.max(0, b.jump) * Math.PI)) * .035; b.pitch = -.6 * b.peck * Math.max(0, Math.sin(b.hop * 8)); } }
      L.D.bird(a.k, b); }
    return live;
  },
  /* 제비 떼: 길 위를 낮게 가르며 한동안 앞서거니 엇갈리거니 날다가 떠난다 */
  swallow(a, dt, L) {
    const r = L.r; if (L.rung(a, 60)) a.stay = Math.min(a.stay, a.t); const out = Math.max(0, a.t - a.stay), far = 13.5 + 55 * Math.exp(-a.t * .55) + out * out * 2.2; let live = false;
    for (const b of a.list) { const T = a.t * b.w + b.wob, d = far + 7 * Math.sin(T * .83 + b.wob * 2), s = ahead(r.s, Math.max(5, d)), p = point(s, 6.2 * Math.sin(T * 1.05) + 1.2 * Math.sin(T * 2.3), P), y = roadY(s) + 1.1 + (underRail(s, 25) ? 1.2 : 3.4) * (.5 + .5 * Math.sin(T * 1.5 + 1)) + (underRail(s, 25) ? 0 : 6 * Math.exp(-a.t * .7) + out * 3.2);
      const dx = p.x - b.x, dz = p.z - b.z, D = Math.hypot(dx, dz) || 1e-6, k = 1 - Math.exp(-dt * 5), m = Math.min(D * k, 24 * dt); b.x += dx / D * m; b.z += dz / D * m; const vy = (y - b.y) * k; b.y += vy; if (m > .002) { const e = ang(yawTo(dx, dz) - b.yaw); b.yaw += e * (1 - Math.exp(-dt * 8)); b.roll += (clamp(e * 2.2, -1.1, 1.1) - b.roll) * (1 - Math.exp(-dt * 6)); b.pitch += (clamp(Math.atan2(vy, m), -.6, .6) - b.pitch) * (1 - Math.exp(-dt * 6)); }
      b.glide = Math.sin(T * 1.9) > .25; b.ph += dt * 52; b.amp = .75; if (Math.hypot(b.x - r.x, b.z - r.z) < 150) live = true; L.D.bird('swallow', b); }
    const q = a.list[0]; a.x = q.x; a.z = q.z; a.y = q.y; a.say -= dt; if (a.say < 0 && a.near < 35) { a.say = rr(5, 9); L.say('swallow', .10, a.x, a.z); } return live && out < 12;
  },
  /* 물총새: 가드레일에 앉아 있다가 물 위로 파랗게 스쳐 간다. 앉을 곳이 없으면 뒤에서 강을 따라 앞질러 간다 */
  kingfisher(a, dt, L) {
    if (!a.fly) { a.hop -= dt; if (a.hop < 0) { a.hop = rr(1, 2.6); a.want = a.yaw0 + rr(-.7, .7); } a.yaw = turn(a.yaw, a.want ?? a.yaw, 1 - Math.exp(-dt * 10)); a.pitch = -.25 * Math.max(0, Math.sin(a.hop * 5)); if (a.near < 11 || L.rung(a, 40)) { a.fly = 1; a.v = 2; a.yaw = L.r.yaw; a.gone = 0; L.say('kingfisher', .12, a.x, a.z); } }
    else { a.gone += dt; const along = a.perched && a.gone < 1.3; a.v += ((along ? 11 : 15) - a.v) * (1 - Math.exp(-dt * 2.4)); const n = nearRiver(a.x, a.z, NR); if (!n || a.gone > 8) return false; if (river[n.i].w > 9) a.ri = n.i; const j = clamp((a.ri ?? n.i) + a.dir * Math.round(16 / a.step), 1, river.length - 2), q = river[j], tx = q.x - q.tz * a.off, tz = q.z + q.tx * a.off, e = ang((along ? L.r.yaw - .10 : yawTo(tx - a.x, tz - a.z)) - a.yaw), k = along ? 5 : 2.6; a.yaw += e * (1 - Math.exp(-dt * k)); a.roll = clamp(e, -.7, .7); const over = Math.abs(n.d) < 11, y = along ? a.y + .25 * Math.sin(a.gone * 4) : over ? n.y + .75 : Math.max(n.y + .75, ground(a.x, a.z) + .7); a.y += (y - a.y) * (1 - Math.exp(-dt * 2.8)); a.x -= Math.sin(a.yaw) * a.v * dt; a.z -= Math.cos(a.yaw) * a.v * dt; a.pitch = 0; a.ph += dt * 78; a.amp = .8; }
    L.D.bird('kingfisher', a); return true;
  },
  /* 청설모·다람쥐: 놀라면 길을 건너거나 나무를 타고 올라간다 */
  rodent(a, dt, L) {
    const q = QUAD[a.k]; if (a.st === 'eat') { a.up += ((Math.sin(a.t * .5 + a.wob) > -.3 ? 1 : 0) - a.up) * (1 - Math.exp(-dt * 6)); a.hy = Math.sin(a.t * .9) * .4; a.hp = -.18 + .05 * Math.sin(a.t * 17) * a.up; a.wag = Math.sin(a.t * 2.2) * .12; if (a.near < a.trig || L.rung(a, 34)) { a.st = 'run'; a.hp = 0; a.hy = 0; const T = a.tree; if (a.cross && a.near / Math.max(3, L.r.v) < (a.lat < 0 ? 2.3 : 1.6)) { a.cross = false; a.path = [a.home]; a.tree = null; } else if (!T) a.path = [a.home]; } }
    else if (a.st === 'run') { a.up *= Math.exp(-dt * 12); a.wag = 0; const g = a.path[0], dx = g.x - a.x, dz = g.z - a.z, d = Math.hypot(dx, dz); if (d < .25) { a.path.shift(); if (!a.path.length) { if (a.tree) { a.st = 'climb'; a.a = Math.atan2(a.x - a.tree.x, a.z - a.tree.z); a.h = a.y; a.y0 = a.y; } else a.st = 'hide'; } } else { a.run += (1 - a.run) * (1 - Math.exp(-dt * 9)); a.yaw = turn(a.yaw, yawTo(dx, dz), 1 - Math.exp(-dt * 12)); const v = Math.min(d, q.run * a.run * dt); a.x += dx / d * v; a.z += dz / d * v; a.y = L.floor(a.x, a.z); a.ph += dt * q.gait * 6.283 * a.run; } }
    else if (a.st === 'climb') { const T = a.tree, top = a.y0 + a.top, go = a.h < top ? 1 : 0, rad = T.r * Math.max(.5, 1 - (a.h - a.y0) * .13) - .01; a.h += dt * 1.9 * go; a.a += dt * .75 * go; a.run = go * .8; a.ph += dt * q.gait * 5 * go; a.x = T.x + Math.sin(a.a) * rad; a.z = T.z + Math.cos(a.a) * rad; a.y = a.h; a.yaw = a.a; a.pitch = Math.PI / 2 * Math.min(1, (a.h - a.y0) * 3); if (!go) a.wag = Math.sin(a.t * 6) * .25; }
    else if (a.near > 25) return false;
    L.D.quad(a.k, a); return a.st !== 'hide' || a.near < 30;
  },
  /* 고라니: 고개를 들고 바라보다가 겅중겅중 뛰어 달아난다 */
  gorani(a, dt, L) {
    if (a.st === 'graze') { const see = a.near < 75; a.hp += ((see ? 0 : -1.15 + .1 * Math.sin(a.t * 3)) - a.hp) * (1 - Math.exp(-dt * 3)); a.hy += ((see ? clamp(ang(yawTo(L.r.x - a.x, L.r.z - a.z) - a.yaw), -1.3, 1.3) : 0) - a.hy) * (1 - Math.exp(-dt * 4)); if (a.near < a.trig || L.rung(a, 60)) { if (a.cross && a.near / Math.max(3, L.r.v) < 2.4) a.side = Math.sign(a.lat); a.st = 'run'; L.say('rustle', .13, a.x, a.z); } }
    else { a.hp *= Math.exp(-dt * 5); a.hy *= Math.exp(-dt * 5); a.run += (1 - a.run) * (1 - Math.exp(-dt * 3.2)); a.yaw = turn(a.yaw, a.to + .25 * Math.sin(a.t * 1.3), 1 - Math.exp(-dt * 4)); const v = 9.5 * a.run * dt, nx = a.x - Math.sin(a.yaw) * v, nz = a.z - Math.cos(a.yaw) * v, y = L.floor(nx, nz); const rv = nearRiver(nx, nz, NR); if ((rv && Math.abs(rv.d) < 12) || mask.rail < 3) a.to += dt * 5; else { const n = nearRoad(nx, nz, NR); if (n && Math.abs(n.lat) < 16) a.to = point(n.s, 0, P).yaw - a.side * 1.25; } /* 길을 따라가지 않고 정한 쪽으로 멀어진다 */ a.pitch += (clamp(Math.atan2(y - a.y, v + 1e-3), -.4, .4) - a.pitch) * (1 - Math.exp(-dt * 6)); a.x = nx; a.z = nz; a.y = y; a.ph += dt * 1.9 * 6.283 * a.run; if ((a.gone += dt) > 14) return false; }
    L.D.quad('gorani', a); return true;
  },
  /* 고양이: 돌담 위나 길가에 앉아 라이더를 눈으로 좇는다 */
  cat(a, dt, L) {
    const w = clamp(ang(yawTo(L.r.x - a.x, L.r.z - a.z) - a.yaw), -1.25, 1.25), see = a.near < 28; a.hy += ((see ? w : Math.sin(a.t * .4) * .5) - a.hy) * (1 - Math.exp(-dt * (L.rung(a, 40) ? 12 : 3.5))); a.hp = see ? .05 : -.1; a.wag = Math.sin(a.t * 1.5) * .45 * (.5 + .5 * Math.sin(a.t * .37)); if (!a.said && (a.near < 9 || L.rung(a, 25))) { a.said = true; if (R() < .7) L.say('meow', .10, a.x, a.z); } L.D.quad('cat', a); return true;
  },
  /* 마을 개: 꼬리를 흔들며 잠깐 나란히 달리다가 배웅한다 */
  dog(a, dt, L) {
    const r = L.r, w = yawTo(r.x - a.x, r.z - a.z); a.wag = Math.sin(a.t * (a.st === 'sit' ? 7 : 15)) * .55; if (!a.said && (a.near < 24 || L.rung(a, 40))) { a.said = true; L.say('dog', .10, a.x, a.z); }
    if (a.st === 'sit') { a.sit += (1 - a.sit) * (1 - Math.exp(-dt * 4)); a.hy += (clamp(ang(w - a.yaw), -1.2, 1.2) - a.hy) * (1 - Math.exp(-dt * 5)); a.run *= Math.exp(-dt * 6); if (!a.done && (a.near < 15 || L.rung(a, 25)) && branchOf(r.s) === branchOf(a.s)) a.st = 'run'; }
    else { a.sit *= Math.exp(-dt * 8); a.hy *= Math.exp(-dt * 3); const v = clamp(r.v + ahead2(r.s + 5.5 - a.s) * .7, 1.5, 10), ns = wrapS(a.s + v * a.run * dt), p = point(ns, a.lat, P), y = L.floor(p.x, p.z); a.run += (1 - a.run) * (1 - Math.exp(-dt * 3)); a.gone += dt; if (a.gone > 7 || a.near > 20 || L.blocked(p.x - Math.sin(p.yaw) * .8, p.z - Math.cos(p.yaw) * .8, .35)) { a.st = 'sit'; a.done = true; } else { a.s = ns; a.x = p.x; a.z = p.z; a.y = y; a.yaw = turn(a.yaw, p.yaw, 1 - Math.exp(-dt * 6)); a.ph += dt * 6.283 * (1.4 + v * .16); } }
    { const dx = a.x - r.x, dz = a.z - r.z, d = Math.hypot(dx, dz); if (d < 2.4 && d > .01) { const k = Math.min(2.4 - d, dt * 5) / d, x = a.x + dx * k, z = a.z + dz * k; if (!L.blocked(x, z, .35)) { a.x = x; a.z = z; a.y = L.floor(x, z); a.st = 'sit'; a.done = true; } } } // 갈림목에서 자전거가 제 쪽으로 꺾으면 물러선다
    L.D.quad('dog', a); return true;
  },
  /* 밭일하던 어르신: 다가오면 돌아서서 손을 흔든다 */
  farmer(a, dt, L) {
    const see = a.near < 46 || L.rung(a, 75), w = yawTo(L.r.x - a.x, L.r.z - a.z); if (L.rung(a, 75)) a.keep = 3.5; a.keep -= dt; const on = (a.near < 32 && !a.tired) || a.keep > 0; if (on && (a.long += dt) > 9) a.tired = true; a.yaw = turn(a.yaw, see ? w : a.yaw0, 1 - Math.exp(-dt * 2.2)); a.wave += ((on ? 1 : 0) - a.wave) * (1 - Math.exp(-dt * 3.2)); a.hp = see ? .02 : -.4; a.hy = see ? clamp(ang(w - a.yaw), -.7, .7) : 0; L.D.farmer(a); return true;
  },
  /* 물 위의 오리 가족. 벨을 울리면 물가 반대쪽으로 비켜 간다 */
  duck(a, dt, L) {
    const hurry = a.near < 16 || L.rung(a, 45); if (hurry) a.fast = 2.5; a.fast -= dt; const v = a.fast > 0 ? .95 : .34; a.i += v * dt / a.step * a.dir; const at = (i, off) => { const k = clamp(i, 1, river.length - 3), n = Math.floor(k), t = k - n, p = river[n], q = river[n + 1], x = lerp(p.x, q.x, t), z = lerp(p.z, q.z, t); return { x: x - lerp(p.tz, q.tz, t) * off, z: z + lerp(p.tx, q.tx, t) * off, y: lerp(p.y, q.y, t), yaw: yawTo(p.tx * a.dir, p.tz * a.dir) }; };
    a.list.forEach((b, n) => { const p = at(a.i - a.dir * b.back / a.step, a.off + b.side + Math.sin(a.t * .5 + n) * .12); if (!n) { a.x = p.x; a.z = p.z; a.y = p.y; } L.D.bird(b.k, { x: p.x, y: p.y - .05 + Math.sin(a.t * 2.1 + n * 1.7) * .008, z: p.z, yaw: p.yaw + Math.sin(a.t * .6 + n * 2) * .12, s: b.s }); }); if (!a.said && a.near < 30) { a.said = true; L.say('duck', .13, a.x, a.z); } return true;
  },
  /* 하늘을 건너는 기러기 떼 */
  goose(a, dt, L) { a.x -= Math.sin(a.yaw) * 13 * dt; a.z -= Math.cos(a.yaw) * 13 * dt; const c = Math.cos(a.yaw), s = Math.sin(a.yaw); for (const b of a.list) { const lx = b.lx + Math.sin(a.t * .5 + b.wob) * .5, lz = b.lz + Math.cos(a.t * .4 + b.wob) * .5; L.D.bird('goose', { x: a.x + c * lx + s * lz, y: a.y + Math.sin(a.t * .6 + b.wob) * .5, z: a.z - s * lx + c * lz, yaw: a.yaw, fly: 1, ph: a.t * 17 + b.wob, amp: .55, s: 2.5, tint: [.5, .48, .48] }); } return a.t < 48; },
};
export class Life {
  constructor(scene, forest, props, snd) { this.D = new Draw(scene); this.f = forest; this.props = props; this.snd = snd; this.actors = []; this.last = {}; this.met = {}; this.next = 45; this.bellT = -9; this.t = 0; this.bugs = null; this.todo = ['sparrow', 'magpie', 'squirrel', 'chipmunk', 'egret', 'gorani', 'duck', 'duckling', 'cat', 'dog', 'farmer', 'pheasant', 'swallow', 'kingfisher', 'goose', 'butterfly', 'dragonfly']; this.e = {}; this.D.make('butterfly'); this.D.make('duckling'); /* 셰이더를 출발 전에 준비한다 */ }
  /** 모양은 화면이 뜬 뒤 하나씩 만든다 */
  prepare() { const go = () => { const k = this.todo.shift(); if (!k) return; this.D.make(k); setTimeout(go, 160); }; setTimeout(go, 700); }
  ready() { for (const k of this.todo.splice(0)) this.D.make(k); }
  floor(x, z) { return ground(x, z); }
  bell() { this.bellT = this.t; this.snd.ring?.(); }
  rung(a, d) { return this.t - this.bellT < .5 && a.near < d; }
  say(k, g, x, z, rate = 1) { const T = this.t, bell = T - (this.bellT ?? -1e9) < 3; /* 벨에 답하는 소리는 그대로, 나머지는 띄엄띄엄 */ if (!bell && (T < (this.sayT ?? -1e9) || T < ((this.sayK ||= {})[k] ?? -1e9))) return; this.sayT = T + 9; (this.sayK ||= {})[k] = T + 30; this.snd.spot?.(k, g, x - this.r.x, z - this.r.z, this.r.yaw, rate); }
  blocked(x, z, r) { return this.props.foot.some((f) => Math.hypot(f[0] - x, f[1] - z) < f[2] + r); }
  trees(x, z, R, f) { const c = this.f.CS, o = []; for (const ch of this.f.chunks.values()) for (const t of ch.list) { const d = Math.hypot(t.x - x, t.z - z); if (d < R && (!f || f(t))) o.push([d, t]); } return o.sort((a, b) => a[0] - b[0]).map((q) => q[1]); }
  /** 길가의 빈자리. 앞길이 끝나거나 다리·굴다리·물·시설물이 있으면 null */
  spot(d, lat, wet = false, tree = .9) { const s0 = this.r.s, b = branchOf(s0), s = wrapS(s0 + d); if (b && s0 + d > b.end - 20) return null; if (onBridge(s, 12) || underRail(s, 26)) return null; if (Math.abs(lat) > 4.1 && Math.abs(lat) < 5.3 && ditchAt(s, lat)) lat = Math.sign(lat) * 5.45; /* 배수로 위에 떠 있지 않게 */ const p = point(s, lat, {}), y = ground(p.x, p.z); if (mask.road < Math.min(3.2, Math.abs(lat)) - .1 || mask.rail < 2) return null; const n = nearRoad(p.x, p.z, NR); if (n && Math.abs(Math.abs(n.lat) - Math.abs(lat)) > .8) return null; if (halfAt(s) < 3.55 && Math.abs(lat) < 8) return null; { const o = b ? nearMain(p.x, p.z, N2) : nearBranch(p.x, p.z, N2); if (o && Math.abs(o.lat) < 13) return null; } /* 갈림목에서 다른 길 위에 앉지 않게 */ const v = nearRiver(p.x, p.z, NR); if (v && Math.abs(v.d) < 13 && !wet) return null; if (Math.abs(ground(p.x + 1, p.z) - y) + Math.abs(ground(p.x, p.z + 1) - y) > 1.1) return null; if (this.props.clear(p.x, p.z, .5) || (tree && this.trees(p.x, p.z, tree).length)) return null; return { x: p.x, y, z: p.z, yaw: p.yaw, s, lat }; }
  /** 한 종을 앞쪽에 놓는다. 자리가 없으면 false */
  spawn(k, far) {
    const side = R() < .5 ? -1 : 1, base = { k, t: 0, ph: 0, run: 0, sit: 0, up: 0, hy: 0, hp: 0, wag: 0, pitch: 0, wob: R() * 6, gone: 0, near: 1e9 }, add = (a, mv) => { a.mv = mv; this.actors.push(a); this.last[k] = this.dist; this.met[k] = (this.met[k] || 0) + 1; return true; }, tries = (n, f) => { for (let i = 0; i < n; i++) { const a = f(i % 2 ? -side : side); if (a) return a; } return null; };
    if (FLY[k]) { const F = FLY[k], p = tries(8, (sd) => { const q = this.spot(far ?? rr(...F.d), sd * rr(...F.lat), false, k === 'egret' ? 5 : .7); if (!q || (k === 'egret' && mask.forest > .2)) return null; return q; }); if (!p) return false; const list = [], away = p.yaw - Math.sign(p.lat) * rr(.5, 1.0), tint = k === 'egret' && (this.e.wi || R() < .22) ? [.42, .47, .54] : null; for (let i = F.n(); i--;) { const x = p.x + rr(-1, 1) * F.spread, z = p.z + rr(-1, 1) * F.spread, y = ground(x, z); if (mask.road < 2.6) continue; list.push({ x, y, y0: y, z, yaw: R() * 6.28, to: away + rr(-.35, .35), wait: R() * (k === 'sparrow' ? .35 : .5), t: 0, v: 0, hop: R(), jump: 0, peck: 0, wob: R() * 6, ph: 0, pitch: 0, roll: 0, tint, s: rr(.94, 1.06) }); } return list.length > 0 && add({ ...base, ...p, list }, 'bird'); }
    if (k === 'squirrel' || k === 'chipmunk') { const p = tries(8, (sd) => this.spot(far ?? rr(48, 72), sd * rr(3.1, 4.0))); if (!p) return false; const o = Math.sign(p.lat), h = point(p.s, o * 13, {}), a = { ...base, ...p, st: 'eat', trig: k === 'squirrel' ? rr(14, 17) : rr(9, 12), yaw: p.yaw + rr(-1, 1) + Math.PI, home: { x: h.x, z: h.z }, cross: false, top: rr(2.3, 3.4) };
      if (k === 'squirrel') { const ok = (t) => { const n = nearRoad(t.x, t.z, NR); const S = this.f.types[t.sp].sp; return n && Math.abs(n.lat) > 5.8 && Math.abs(n.lat) < 14 && S.r > .1; }, L = this.trees(p.x, p.z, 17, ok), at = (q) => Math.sign(nearRoad(q.x, q.z, NR).lat), here = at(p) /* 역방향이면 도로 좌표의 좌우가 뒤집힌다 */, across = L.find((t) => at(t) !== here), same = L.find((t) => at(t) === here); if (same) { const w = this.trunk(same); a.home = w; } const T = across && R() < .7 ? across : same; if (T) { a.tree = this.trunk(T); a.cross = T === across; if (a.cross && o < 0) a.trig += 8; /* 왼쪽에서 건너면 라이더 앞을 지나므로 더 일찍 뛴다 */ a.path = [this.foot(a.tree, a)]; } }
      a.path ||= [a.home]; return add(a, 'rodent'); }
    if (k === 'gorani') { const cross = R() < .55, p = tries(8, (sd) => this.spot(far ?? rr(100, 140), sd * (cross ? rr(3.9, 4.6) : rr(4.0, 5.2)), false, 1.4)); if (!p) return false; const o = Math.sign(p.lat); return add({ ...base, ...p, st: 'graze', cross, trig: cross ? rr(27, 33) : rr(17, 23), hp: -1.1, yaw: p.yaw + rr(-.7, .7), side: cross ? -o : o, to: p.yaw - (cross ? -o : o) * 1.25 }, 'gorani'); }
    if (k === 'cat') { const s0 = this.r.s, on = branchOf(s0) ? null : this.props.walls.find(([s, len]) => s + len / 2 > s0 + 45 && s + len / 2 < s0 + 130); if (on && R() < .8) { const p = point(on[0] + on[1] * rr(.35, .65), on[2] * 6.7, {}); return add({ ...base, x: p.x, z: p.z, y: ground(p.x, p.z) + .93, yaw: p.yaw + on[2] * 1.3, sit: 1, s: p.s }, 'cat'); } const p = tries(8, (sd) => this.spot(far ?? rr(50, 80), sd * rr(3.5, 4.2))); return !!p && add({ ...base, ...p, sit: 1, yaw: p.yaw + Math.sign(p.lat) * rr(1.0, 2.0) }, 'cat'); }
    if (k === 'dog') { const p = tries(8, (sd) => this.spot(far ?? rr(60, 90), sd * rr(3.7, 4.1), false, 1.2)); return !!p && add({ ...base, ...p, st: 'sit', sit: 1, trot: 1, yaw: p.yaw + Math.sign(p.lat) * 1.9, tint: R() < .4 ? [1.15, 1.25, 1.5] : null }, 'dog'); }
    if (k === 'farmer') { const p = tries(10, (sd) => { const q = this.spot(far ?? rr(110, 150), sd * rr(4.4, 5.4), false, 1.8); return !q || mask.paddy > .3 ? null : q; }); return !!p && add({ ...base, ...p, yaw0: p.yaw - Math.sign(p.lat) * rr(1, 2), yaw: p.yaw, wave: 0, keep: 0, long: 0 }, 'farmer'); }
    if (k === 'duck') { const p = point(wrapS(this.r.s + (far ?? rr(60, 100))), 0, P), v = nearRiver(p.x, p.z, NR); if (!v || Math.abs(v.d) > 42) return false; const i = v.i, a = river[i], b = river[Math.min(river.length - 1, i + 1)], step = Math.hypot(b.x - a.x, b.z - a.z) || 2; if (i < 8 || a.w < 9 || river[Math.min(river.length - 1, i + 12)].w < 9) return false; const kids = (this.e.sp || this.e.su) && R() < .75, list = [{ k: 'duck', back: 0, side: 0, s: 1 }]; if (kids) for (let n = 0; n < 6; n++) list.push({ k: 'duckling', back: .55 + n * .27, side: (n % 2 ? .1 : -.1), s: 1.1 }); else for (let n = 0; n < 2 + R() * 2; n++) list.push({ k: 'duck', back: .8 + n * .9, side: n % 2 ? .7 : -.6, s: .95 }); return add({ ...base, x: a.x, y: a.y, z: a.z, i, step, dir: R() < .5 ? 1 : -1, off: Math.sign(v.d) * rr(2, 5.5), list, fast: 0 }, 'duck'); }
    if (k === 'swallow') { const p = this.spot(far ?? 70, 0, false, 0); if (!p) return false; const list = Array.from({ length: 3 + (R() * 3 | 0) }, () => ({ x: p.x + rr(-6, 6), y: p.y + rr(7, 10), z: p.z + rr(-6, 6), yaw: R() * 6.28, roll: 0, pitch: 0, fly: 1, ph: R() * 6, wob: R() * 6.28, w: rr(.85, 1.15), s: rr(.95, 1.05) })); return add({ ...base, ...p, list, stay: rr(16, 24), say: 1.5 }, 'swallow'); }
    if (k === 'kingfisher') { const r = this.r, s0 = r.s, run = this.props.runs.find(([sd, a, b]) => sd > 0 && a < s0 + (far ?? 90) - 6 && b > s0 + (far ?? 55) + 6), s = s0 + (far ?? rr(55, 90)), here = nearRiver(r.x, r.z, NR); if (!here || Math.abs(here.d) > 45) return false; const i = here.i, a = river[i], b = river[Math.min(river.length - 1, i + 1)], step = Math.hypot(b.x - a.x, b.z - a.z) || 2, dir = a.tx * -Math.sin(r.yaw) + a.tz * -Math.cos(r.yaw) > 0 ? 1 : -1, off = Math.sign(here.d) * rr(4, 7); if (i < 20 || a.w < 9 || river[Math.min(river.length - 1, i + 60)].w < 9) return false;
      if (run && s > run[1] + 7 && s < run[2] - 7) { const p = point(s, 4.70, {}); return add({ ...base, x: p.x, z: p.z, y: p.y + .66, yaw: p.yaw - 1.2, yaw0: p.yaw - 1.2, hop: 1, fly: 0, perched: true, roll: 0, step, dir, off }, 'kingfisher'); }
      const q = river[clamp(i - dir * Math.round(14 / step), 1, river.length - 2)]; this.snd.spot?.('kingfisher', .10, q.x - r.x, q.z - r.z, r.yaw); return add({ ...base, x: q.x - q.tz * off, z: q.z + q.tx * off, y: q.y + .8, yaw: yawTo(q.tx * dir, q.tz * dir), fly: 1, v: 14, roll: 0, step, dir, off }, 'kingfisher'); }
    if (k === 'goose') { const yaw = this.r.yaw + (R() < .5 ? 1 : -1) * rr(.9, 1.6), n = 11 + (R() * 8 | 0), list = Array.from({ length: n }, (_, i) => { const j = Math.ceil(i / 2), sd = i % 2 ? 1 : -1; return { lx: sd * j * 3, lz: j * 3.2, wob: R() * 6 }; }), fx = -Math.sin(this.r.yaw), fz = -Math.cos(this.r.yaw); return add({ ...base, far: 1, x: this.r.x + fx * 185 + Math.sin(yaw) * 150, z: this.r.z + fz * 185 + Math.cos(yaw) * 150, y: this.r.y + rr(30, 38), yaw, list }, 'goose') && (this.say('geese', .16, fx * 40, fz * 40), true); }
    return false;
  }
  trunk(t) { return { x: t.x, z: t.z, r: this.f.types[t.sp].sp.r * t.m.elements[5] }; }
  foot(T, a) { const d = Math.hypot(a.x - T.x, a.z - T.z) || 1; return { x: T.x + (a.x - T.x) / d * (T.r + .1), z: T.z + (a.z - T.z) / d * (T.r + .1) }; }
  /** 지금 만날 만한 것 하나를 고른다 */
  choose() { const e = this.e, W = Object.entries(MEET).map(([k, m]) => [k, this.D.has(k) && (this.dist - (this.last[k] ?? -1e9)) > m.gap ? m.w(e) / (1 + .5 * (this.met[k] || 0)) : 0]), sum = W.reduce((a, q) => a + q[1], 0); let x = R() * sum; if (sum < .05) return null; for (const [k, w] of W) if (w && (x -= w) <= 0) return k; return null; }
  update(dt, r, e, cam) {
    this.r = r; this.e = e; this.t += dt; this.dist = r.dist; if (Math.hypot(r.x - this.px, r.z - this.pz) > 30) { this.actors.length = 0; this.next = r.dist + 30; this.last = {}; this.bugs = null; } this.px = r.x; this.pz = r.z;
    if (!this.hold && r.dist > this.next && this.actors.length < 6) { const k = this.choose(); this.next = r.dist + (k && this.spawn(k) ? rr(75, 150) : 14); }
    const D = this.D; D.begin(); let eye = 1e9; const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw); this.actors = this.actors.filter((a) => { a.t += dt; const dx = a.x - r.x, dz = a.z - r.z; a.near = Math.hypot(dx, dz); if (!a.far) eye = Math.min(eye, a.near); if (!a.far && (a.near > 230 || (dx * fx + dz * fz < -45))) return false; return MOVES[a.mv](a, dt, this); }); this.insects(dt, r, e); D.eye = Math.max(1, eye - 3); D.end();
  }
  /* 봄·여름에는 나비, 늦여름부터 가을에는 고추잠자리가 길가를 맴돈다 */
  insects(dt, r, e) {
    const k = e.dry < .5 || e.wi || e.eve && !e.au ? null : e.au ? 'dragonfly' : 'butterfly'; if (!k || !this.D.has(k)) { this.bugs = null; return; } if (this.bugs?.k !== k) this.bugs = { k, list: Array.from({ length: k === 'butterfly' ? 7 : 11 }, () => ({ d: rr(4, 50), new: 1 })) };
    const place = (b, d) => { const p = point(ahead(r.s, d), (R() < .5 ? -1 : 1) * rr(3.6, 8), P); b.cx = p.x; b.cz = p.z; b.cy = ground(p.x, p.z) + (k === 'butterfly' ? rr(.6, 1.3) : rr(1.0, 2.2)); b.w = R() * 6.28; b.t = R() * 20; b.x = b.cx; b.z = b.cz; b.yaw = 0; }; const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
    for (const b of this.bugs.list) { if (b.new) { b.new = 0; place(b, b.d); } if ((b.cx - r.x) * fx + (b.cz - r.z) * fz < -4 || Math.hypot(b.cx - r.x, b.cz - r.z) > 75) place(b, rr(38, 62)); b.t += dt; const f = k === 'butterfly', T = b.t * (f ? .9 : .55) + b.w, q = f ? 1.0 : 1.7, dash = f ? T : T + Math.sin(T * 2.3) * .7, nx = b.cx + Math.sin(dash) * q + Math.sin(T * 2.7) * .3, nz = b.cz + Math.cos(dash * .83) * q, mx = nx - b.x, mz = nz - b.z; if (mx * mx + mz * mz > 1e-8) b.yaw = turn(b.yaw, yawTo(mx, mz), 1 - Math.exp(-dt * 9)); b.x = nx; b.z = nz; this.D.bug(k, { x: nx, y: b.cy + (f ? Math.sin(b.t * 5 + b.w) * .10 : Math.sin(b.t * .9 + b.w) * .18), z: nz, yaw: b.yaw, s: f ? 1.15 : 1.25, a: f ? .35 + 1.0 * Math.sin(b.t * 52 + b.w) : .1 + .3 * Math.sin(b.t * 170) }); }
  }
}
