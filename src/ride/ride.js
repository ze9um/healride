// 주행 물리: 도로 좌표계(s, lat, psi)에서 힘의 평형으로 적분한다
import { frame, point, roadY, grade, curvature, wrapS, LENGTH, ROAD_HALF, halfAt, canon, surface, branches, branchOf, nearBranch, nearMain, isRev, flip, layer } from '../world/route.js';
import { clamp, lerp } from '../core/noise.js';
const G = 9.81, MASS = 82, CRR = .0055, CDA = .38, RHO = 1.2, WB = 1.0;
const TAKE = ROAD_HALF - .2, o1 = {}, o2 = {}, o3 = {}; // 순환 코스 오른쪽 가장자리를 이만큼 벗어나면 샛길로 들어선 것이다
const wideNow = (r) => (r.open > .9 && r.open < 6.8 && r.lat > 0) || (branchOf(r.s) && r.left && r.lat < 0);
/* 달리는 방향에 맞춘 순환 코스 좌표 */
const mainAs = (x, z, o, rev) => { const r = nearMain(x, z, o); if (r && rev) { r.s = flip(r.s); r.lat = -r.lat; } return r; };
export class Ride {
  constructor(s = 120) { Object.assign(this, { s, lat: 2.45, psi: 0, v: 5.5, steer: 0, lean: 0, dist: 0, auto: true, power: 0, brake: 0, cadence: 0, effort: 0, coasting: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, f: {}, acc: 0, si: 0, off: 0, want: null, open: 0, went: new Map(), near: null, seen: null }); this.lat = Ride.lane(halfAt(s)); this.place(); }
  /* 뒤에서 오는 차가 지나갈 수 있게 갓길 쪽으로 붙어 달린다. 좁은 자전거길에서는 오른쪽 차로 가운데로 간다 */
  static lane = (half) => half / ROAD_HALF * lerp(1.75, 2.45, clamp((half - 2.1) / (ROAD_HALF - 2.1)));
  /* 샛길 입구의 벌어진 정도(m). 입구가 아니면 0 */
  gap() { if (branchOf(this.s)) return 0; for (const b of branches) { const x = this.s - b.s0; if (x > 0 && x < 100) { const p = point(this.s, 0, o1), r = nearBranch(p.x, p.z, o2); return r ? -r.lat : 0; } } return 0; }
  /* 같은 자리에서 다른 길의 좌표로 갈아탄다. 위치와 방향은 그대로다 */
  hop(r) { const yaw = frame(this.s, o1).yaw - this.psi; this.s = r.s; this.lat = r.lat; const d = frame(this.s, o1).yaw - yaw; this.psi = Math.atan2(Math.sin(d), Math.cos(d)); }
  fork(st) { // st: 좌우 키. 입구에서 오른쪽 키를 잠깐만 눌러도 들어서고, 왼쪽 키로 되돌아온다
    const b = branchOf(this.s); if (!b) { this.open = this.gap(); if (this.open > .9 && this.open < 6.8 && this.lat > (st > 0 ? 2.05 : TAKE)) { const p = point(this.s, this.lat, o1), r = nearBranch(p.x, p.z, o2); if (r) this.hop(r); } return; }
    this.open = 0; if (this.s - b.base < 100) { const p = point(this.s, this.lat, o1), r = mainAs(p.x, p.z, o2, isRev(b.s0)); if (r) { this.left = r.lat - this.lat < 6.8; if (st < 0 && r.lat < TAKE - .3) this.hop(r); } } else this.left = false;
  }
  /* 다가오는 갈림길. x는 입구까지 남은 거리이고, 입구에 들어서면 음수가 된다 */
  ahead() { if (branchOf(this.s)) return null; for (const b of branches) { if (isRev(b.s0) !== isRev(this.s)) continue; const d = (b.s0 - this.s + LENGTH) % LENGTH, x = d > LENGTH / 2 ? d - LENGTH : d; if (x < 220 && x > -74) return { b, x }; } return null; }
  /* 자동 운전 중 갈림길: 오른쪽 키(또는 안내 누르기)로 고르고 왼쪽 키로 취소한다. 고른 길은 입구가 벌어지기 시작할 때 갈아타고 차로는 평소처럼 맞춘다 */
  pick(st) {
    const n = this.ahead(); this.open = n && n.x < 0 ? this.gap() : 0; if (!n || this.open > 3) { this.want = null; if (!n) this.seen = null; return; }
    if (this.seen !== n.b) { this.seen = n.b; this.want = this.turn(n.b) ? n.b : null; } // 지난 바퀴에 지나친 샛길이면 이번에는 들어간다
    if (st > 0) this.want = n.b; else if (st < 0) this.want = null;
    if (this.want && this.open > .5) { const p = point(this.s, this.lat, o1), r = nearBranch(p.x, p.z, o2); if (r) { this.hop(r); this.want = null; this.open = 0; } }
  }
  /* 되돌림길은 샛길을 모두 달려 본 다음 바퀴에 들어서고, 거꾸로 달리다가 만나는 되돌림길로는 늘 돌아온다 */
  turn(b) { return b.link ? b.link < 0 || branches.every((q) => q.link || this.went.get(q) === 'side') : this.went.get(b) === 'main'; }
  /* 갈림목마다 어느 쪽으로 갔는지 기억한다. 자동 운전은 다음 바퀴에 다른 쪽을 고르므로 홀수·짝수 바퀴의 길이 달라진다 */
  note() { const b = branchOf(this.s); if (b) { if (b.link < 0) { this.went.clear(); this.part = true; } /* 바른 방향으로 돌아오면, 남은 반 바퀴는 빼고 첫 바퀴부터 다시 센다 */ else this.went.set(b, 'side'); this.near = null; return; } if (this.s < 1000) this.part = false; const n = this.ahead(); if (n) { this.near = n.b; return; } if (this.near && !this.part && Math.abs(this.s - this.near.s0 - 80) < 25) this.went.set(this.near, 'main'); this.near = null; }
  sub(dt, inp) {
    { const t = (inp.right ? 1 : 0) - (inp.left ? 1 : 0); if (this.auto) this.pick(t); else { this.want = null; this.seen = null; this.fork(t); } this.note(); }
    const g = grade(this.s), k = curvature(this.s), hw = (this.half = halfAt(this.s)), mid = Ride.lane(Math.min(hw, halfAt(this.s + 24))); /* 길이 좁아지기 전에 미리 안쪽으로 붙는다 */ let pw = 0, br = 0, target; const st = (inp.right ? 1 : 0) - (inp.left ? 1 : 0); this.si += (st - this.si) * (1 - Math.exp(-dt * (st ? 2.6 : 4.5))); // 키 입력을 손목 움직임처럼 천천히 싣는다
    if (this.auto) {
      // 앞쪽 곡률과 경사를 미리 보고 속도를 고른다
      let kmax = 0; for (let d = 0; d < 45; d += 7) kmax = Math.max(kmax, Math.abs(curvature(this.s + d))); const want = Math.min(Math.sqrt(1.9 / Math.max(kmax, .002)), 9.2 - clamp(g, 0, .06) * 44 + clamp(-g, 0, .06) * 40 + (inp.up ? 2.2 : 0)); this.off += (st * (st > 0 ? 1 : 1.25) - this.off) * (1 - Math.exp(-dt * 1.6)); // 자동 운전 중 키는 잠깐 거드는 역할만 한다
      const e = want - this.v; pw = e > -.35 ? clamp(70 + e * 170 + g * MASS * G * this.v * .8, 0, 390) : 0; if (g < -.022 && this.v > 6) pw = 0; br = e < -.9 ? clamp((-e - .9) * .5, 0, .45) : 0; if (inp.down) { pw = 0; br = .45; }
      const look = 5 + this.v * .9, ks = curvature(this.s + look * .55), lane = mid - clamp(ks * 22, -.35, .35) * -.6 * hw / ROAD_HALF + this.off * Math.min(1, hw - 1.6); const psiWant = clamp((lane - this.lat) * .16, -.12, .12); target = Math.atan(WB * (k / (1 - k * this.lat) + (psiWant - this.psi) * 1.5 / Math.max(this.v, 2)));
    } else {
      // 키는 핸들 각도가 아니라 옆으로 움직이는 속도를 정한다. 놓으면 도로 방향으로 돌아온다
      pw = inp.up ? 340 : 0; br = inp.down ? .62 : 0; const wide = wideNow(this), lim = wide ? 9 : hw - .3, sg = Math.sign(this.si), out = Math.abs(this.lat) - lim;
      let vy = this.si * 1.7 * (sg === Math.sign(this.lat) ? clamp(-out / 1.1) : 1); if (out > 0) { vy -= Math.sign(this.lat) * out * 1.2; br = Math.max(br, out > .4 ? .06 : 0); }
      target = Math.atan(WB * (k / (1 - k * this.lat) + (clamp(vy / Math.max(this.v, 2.5), -.3, .3) - this.psi) * 2 / Math.max(this.v, 2)));
    }
    this.power = lerp(this.power, pw, 1 - Math.exp(-dt * 2.6)); this.brake = lerp(this.brake, br, 1 - Math.exp(-dt * 9)); const v = this.v, drive = Math.min(this.power / Math.max(v, 1.6), 150);
    let a = (drive - .5 * RHO * CDA * v * v - (v > .05 ? CRR * MASS * G : 0)) / MASS - G * Math.sin(Math.atan(g)) - this.brake * G * .55; if (v < .3 && a < 0) { a = 0; this.v = Math.max(0, v - dt * .5); } // 정지 시 뒤로 밀리지 않게 발을 딛는다
    this.v = clamp(this.v + a * dt, 0, 17); this.acc = a; this.steer += (target - this.steer) * (1 - Math.exp(-dt * 5.5));
    const c = Math.cos(this.psi), si = Math.sin(this.psi), ds = this.v * c / (1 - k * this.lat) * dt; this.s = wrapS(this.s + ds); this.dist += this.v * dt; this.lat += this.v * si * dt; const kap = Math.tan(this.steer) / WB; this.psi = clamp(this.psi + (this.v * kap) * dt - k * ds, -.7, .7);
    const LM = wideNow(this) ? 9 : hw + .55; if (Math.abs(this.lat) > LM) { this.lat = Math.sign(this.lat) * LM; if (Math.sign(this.psi) === Math.sign(this.lat)) this.psi *= .5; }
    const ln = Math.atan(this.v * this.v * kap / G); this.lean += (clamp(ln, -.6, .6) - this.lean) * (1 - Math.exp(-dt * 6));
    this.coasting = this.power < 22 && this.v > 1; const cad = this.coasting || this.power < 22 ? 0 : clamp(this.v / 5.6, .55, 1) * 8.4 * (.85 + .15 * clamp(this.power / 260)); this.cadence += (cad - this.cadence) * (1 - Math.exp(-dt * 5)); if (this.cadence < .15 && !cad) this.cadence = 0; this.effort = clamp(this.power / 300) * (this.cadence > 0 ? 1 : 0);
  }
  step(dt, inp) { let n = Math.max(1, Math.ceil(dt / .02)); n = Math.min(n, 200); for (let i = 0; i < n; i++) this.sub(dt / n, inp); this.place(); }
  place() { layer.s = branchOf(this.s) ? layer.s : this.s; const f = frame(this.s, this.f); this.x = f.x + f.rx * this.lat; this.z = f.z + f.rz * this.lat; this.y = surface(this.x, this.z) + .004; this.yaw = f.yaw - this.psi; this.pitch = Math.atan(f.grade); this.rough = Math.abs(canon(this.s, this.lat)) > 3.55; }
}
