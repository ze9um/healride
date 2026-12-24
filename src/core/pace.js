/** 화면 주기에 맞춰 몇 번에 한 번 그릴지 정한다. to: 목표 fps. 여유가 있을 때만 쉬고, 쉬어서 목표보다 느려지면 바로 덜 쉰다 */
export class Pace {
  constructor(to = 55) { this.to = to; this.l = 0; this.k = 1; this.n = 0; this.a = []; this.w = []; this.dl = 0; this.cap = 99; this.hold = 0; this.back = 8; }
  aim(to) { this.to = to; this.a = []; this.w = []; this.cap = 99; this.hold = 0; this.back = 8; }
  /** 이번 차례를 건너뛸지 */
  skip(now) {
    const d = now - this.l; this.l = now; if (d > 2 && d < 60) this.a.push(d);
    if (this.a.length >= 40) {
      const mid = (v, q) => v.sort((x, y) => x - y)[(v.length * q) | 0]; let k = Math.max(1, Math.floor(1000 / mid(this.a, .2) / this.to));
      /* 그리는 데 오래 걸리면 다음 차례가 늦게 오는데, 거기서 또 쉬면 두 배로 느려진다 */
      if (this.k > 1 && this.w.length > 4 && mid(this.w, .5) > 1200 / this.to) { this.cap = this.k - 1; this.hold = this.back; this.back = Math.min(64, this.back * 2); }
      if (this.hold > 0) { this.hold--; k = Math.min(k, this.cap); } this.k = k; this.a = []; this.w = [];
    }
    if (++this.n % this.k !== 0) return true; const g = now - this.dl; this.dl = now; if (g > 2 && g < 200) this.w.push(g); return false;
  }
}
