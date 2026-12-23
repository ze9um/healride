// 방송용 카메라 연출(?live=1): 구간과 풍경을 보고 장면을 고른다. 열린 쪽(강, 들, 먼 산)을 재서 그쪽을 보여 준다.
import { ground, mask, frame, nearRiver, curvature, sectionWeights, branchOf, isRev, onBridge, underRail, LENGTH } from '../world/route.js';
import { clamp, lerp } from '../core/noise.js';
const ease = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }, f = {}, q = {}, w = [0, 0, 0, 0];
/** 한쪽(1 오른쪽, -1 왼쪽)이 얼마나 트였나. 0 막힘 ~ 1 트임, 물이 보이면 더한다 */
export function openness(s, side) {
  let v = 0, n = 0; for (const a of [25, 60]) { frame(s + a, f); const { x, y, z, rx, rz } = f; for (const l of [14, 30, 60, 110]) { const h = ground(x + rx * side * l, z + rz * side * l), up = (h - y) / l, wood = mask.forest > .5 ? (l < 40 ? 1 : .3) : 0; v += clamp(1 - Math.max(0, up) * 5 - wood, 0, 1); n++; } }
  frame(s + 40, f); const r = nearRiver(f.x + f.rx * side * 26, f.z + f.rz * side * 26, q); return v / n + (r && Math.abs(r.lat ?? r.d ?? 99) < 26 ? .35 : 0);
}
export class Director {
  constructor(G) { this.G = G; this.t = 0; this.len = 0; this.shot = null; this.last = []; this.seed = 1 + Date.now() % 2147483645; this.from = { yaw: 0, pitch: 0, zoom: 1 }; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  /** 길가에 세워 둔 카메라 자리. 자전거가 다가와 지나가는 모습을 끝까지 볼 수 있을 때만 쓴다 */
  post(r, side) {
    if (branchOf(r.s) || isRev(r.s) || r.s + 80 > LENGTH || r.s < 20) return null; const s = r.s + 42; for (let d = 0; d < 70; d += 10) if (onBridge(r.s + d) || underRail(r.s + d, .5) || Math.abs(curvature(r.s + d)) > .011) return null;
    frame(s, f); const x = f.x + f.rx * side * 5.4, z = f.z + f.rz * side * 5.4, g = ground(x, z), y = Math.max(g, f.y) + 1.25; if (mask.forest > .5 && mask.road > 9) return null;
    for (let d = 0; d < 64; d += 8) { frame(r.s + d, f); for (const k of [.3, .6, .85]) if (ground(lerp(x, f.x, k), lerp(z, f.z, k)) > lerp(y, f.y + .7, k)) return null; } return { x, y, z, s };
  }
  pick() {
    const { ride: r } = this.G; sectionWeights(r.s, w); const R = openness(r.s, 1), L = openness(r.s, -1), side = R >= L ? 1 : -1, open = Math.max(R, L), wood = w[0] > .5 || open < .45; this.open = { R, L };
    const C = []; const add = (k, p, o) => { if (this.last[0] !== k) C.push([k, p * (this.last.includes(k) ? .4 : 1) * (o.fp && this.shot?.fp ? .12 : 1), o]); }; // 같은 장면과 1인칭이 이어지지 않게
    /* yaw가 음수면 오른쪽을 본다. 라이더가 오른쪽 차로에 있어 왼쪽을 볼 때는 카메라가 길가로 나가므로 덜 돌린다 */ const wide = side > 0 ? 1.05 : .72;
    add('follow', 1, { len: 15, yaw: [side * .12, -side * .16], zoom: [1.15, .95] });
    add('drift', 1, { len: 20, yaw: [side * .3, -side * wide * .75], pitch: [0, -.02], zoom: [1.25, 1.05] });
    if (!wood) { add('vista', 2.4 * open, { len: 22, yaw: [-side * .25, -side * wide], pitch: [.02, .07], zoom: [1.35, 1.7] }); add('gaze', 2 * open, { fp: 1, len: 19, yaw: [0, -side * 1.0], pitch: [.2, .34], back: 1 }); add('crane', 1.3, { len: 20, yaw: [side * .35, -side * .3], pitch: [-.1, -.3], zoom: [1.5, 3.1] }); }
    else { add('canopy', 1.6, { fp: 1, len: 17, yaw: [side * .18, -side * .22], pitch: [.2, .5], back: 1 }); add('low', 1.1, { len: 15, yaw: [side * .55, side * .2], pitch: [.1, .1], zoom: [.95, 1.1] }); }
    add('ride', 1.2, { fp: 1, len: 14, yaw: [side * .06, -side * .1], pitch: [.28, .38] }); add('hands', .3, { fp: 1, len: 9, yaw: [0, 0], pitch: [.14, -.06] });
    const st = this.post(r, side > 0 ? -1 : 1); if (st) add('pass', 1.5, { len: 17, stand: st });
    let sum = C.reduce((a, c) => a + c[1], 0) * this.rnd(); for (const c of C) if ((sum -= c[1]) <= 0) return c; return C[0];
  }
  cut([k, , o]) { const { rig, post } = this.G; this.shot = { fp: 0, yaw: [0, 0], pitch: [0, 0], zoom: [1, 1], ...o, k }; this.last = [k, ...this.last].slice(0, 3); this.t = 0; this.len = o.len * (.9 + .25 * this.rnd());
    const flip = !!this.shot.fp !== rig.fp || !!o.stand !== !!rig.stand; rig.stand = o.stand || null; rig.fp = !!this.shot.fp; this.hard = flip; if (flip) { rig.snap = true; post.reset = true; } else this.from = { yaw: rig.look.yaw, pitch: rig.look.pitch, zoom: rig.zoom }; }
  update(dt) {
    const { rig, ride, train } = this.G, L = rig.look; this.t += dt; if (!this.shot || this.t > this.len || (this.shot.stand && ride.s > this.shot.stand.s + 30)) this.cut(this.pick());
    const S = this.shot; let k = this.t / this.len; if (S.back) k = k < .5 ? ease(k / .42) : 1 - ease((k - .62) / .38); else k = ease(k * .9 + .05); let yaw = lerp(...S.yaw, k), pitch = lerp(...S.pitch, k), zoom = lerp(...S.zoom, k);
    /* 열차가 지나가면 그쪽으로 고개를 돌린다 */ const c = train?.cars?.[2]; let g = 0, ty = 0; if (c?.visible && !S.stand) { const d = Math.hypot(c.position.x - ride.x, c.position.z - ride.z); ty = Math.atan2(-(c.position.x - ride.x), -(c.position.z - ride.z)) - ride.yaw; ty = Math.atan2(Math.sin(ty), Math.cos(ty)); if (d > 25 && d < 330 && Math.abs(ty) < 1.7) g = 1; } this.g = lerp(this.g || 0, g, 1 - Math.exp(-dt * .8)); if (g) this.ty = ty; if (this.g > .01) yaw = lerp(yaw, clamp(this.ty, -1.15, S.fp ? 1.15 : .8), this.g * .85);
    if (!this.hard) { const b = ease(this.t / 5); yaw = lerp(this.from.yaw, yaw, b); pitch = lerp(this.from.pitch, pitch, b); zoom = lerp(this.from.zoom, zoom, b); }
    L.ty = yaw; L.tp = pitch; L.idle = 0; rig.zoom = zoom; if (this.hard && this.t <= dt) { L.yaw = yaw; L.pitch = pitch; }
  }
}
