// 부위별 인스턴스 메시와 자세 잡기. 한 종이 몇 마리든 부위 수만큼만 그린다
import * as THREE from 'three';
import { addLevel, useLods } from '../render/lod.js';
import { QUAD, BIRD, FARMER, BUG, lifeMat, wingMat } from './models.js';
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), pool = Array.from({ length: 12 }, () => new THREE.Matrix4()), col = new THREE.Color();
const set = (m, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => m.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Sc.setScalar(s)), sub = (i, par, ...a) => set(pool[i], ...a).premultiply(par);
export class Draw {
  constructor(scene) { this.scene = scene; this.kits = {}; this.mat = lifeMat(); this.wm = wingMat(); this.all = []; this.eye = 9; }
  part(geo, max, wing) { if (!wing && geo.index.count > 900) { geo.computeBoundingSphere(); addLevel(geo, geo.boundingSphere.radius / 9); } const m = new THREE.InstancedMesh(geo, wing ? this.wm : this.mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); m.frustumCulled = false; m.count = 0; m.castShadow = m.receiveShadow = true; m.renderOrder = -4; if (geo.userData.lv) useLods(m, () => (this.eye / geo.boundingSphere.radius > 75 ? 1 : 0), 1); if (wing) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aF', a); m.userData.f = a; } this.scene.add(m); this.all.push(m); return m; }
  has(k) { return !!this.kits[k]; }
  /** 한 종의 모양을 만든다. 처음 만나기 전에 미리 부른다 */
  make(k) { if (this.kits[k]) return; const o = {}, q = QUAD[k], b = BIRD[k]; if (q) { const g = q.geo(); for (const n in g) o[n] = this.part(g[n], n === 'up' || n === 'hup' ? 4 : n === 'low' ? 8 : 2); } else if (b) { const g = b.geo(), n = { sparrow: 16, goose: 24, duckling: 8, swallow: 6 }[k] || 4; for (const i in g) o[i] = this.part(g[i], n, i === 'wing'); } else if (k === 'farmer') { const g = FARMER.geo(); for (const n in g) o[n] = this.part(g[n], 2); } else { o.wing = this.part(BUG[k](), 16, true); o.wing.castShadow = false; } this.kits[k] = o; }
  begin() { for (const m of this.all) m.count = 0; }
  end() { for (const m of this.all) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; if (m.userData.f) m.userData.f.needsUpdate = true; } }
  put(m, M, tint, f) { const i = m.count; if (i >= m.instanceMatrix.count) return; m.setMatrixAt(i, M); if (tint) m.instanceColor.setXYZ(i, tint[0], tint[1], tint[2]); else m.instanceColor.setXYZ(i, 1, 1, 1); if (f) m.userData.f.setXYZ(i, f[0], f[1], m.geometry.userData.span); m.count = i + 1; }
  /** 네발 동물. o: {x,y,z,yaw,pitch,roll, sit 0~1, run 0~1, ph 걸음 위상, hy/hp 고개, wag 꼬리, up 앞발 들기(다람쥐) } */
  quad(k, o) {
    const q = QUAD[k], g = this.kits[k]; if (!g) return; const run = o.run || 0, sit = o.sit || 0, up = o.up || 0, gal = o.trot ? 0 : 1, ph = o.ph || 0, L = q.L[0] + q.L[1], b = Math.sin(ph), rest = Math.max(sit, up), pitch = sit * .85 + up * .98 + run * gal * .16 * Math.cos(ph), root = set(pool[0], o.x, o.y, o.z, o.pitch || 0, o.yaw, o.roll || 0, q.k || 1), sy = up > sit ? q.R[2] * Math.sin(.98) + Math.abs(q.R[2]) * .72 : L + .02 * q.H - q.F[1] + q.F[2] * Math.sin(.85), y = q.H + (sy - q.H) * rest + run * (gal ? .16 * Math.max(0, b) : .03 * Math.abs(b)) * L * 1.4, B = sub(1, root, 0, y, 0, pitch); this.put(g.body, B, o.tint);
    const hd = sub(2, B, ...q.neck, -pitch + (o.hp || 0) - run * .28 * (k === 'gorani' ? 1 : .6), o.hy || 0, 0); this.put(g.head, hd, o.tint); if (g.tail) this.put(g.tail, sub(3, B, ...q.tail, (o.tp || 0) - pitch * (up ? .75 : k === 'cat' ? 1.35 : 1) - run * (q.S ? .95 : .2), o.wag || 0, (o.wag || 0) * .4), o.tint);
    for (let i = 0; i < 4; i++) { const hind = i > 1, sd = i % 2 ? -1 : 1, at = hind ? q.R : q.F, len = hind ? q.Q : q.L, p = ph + (gal ? (hind ? 2.6 : 0) + (sd > 0 ? .45 : 0) : (hind === sd > 0 ? 0 : Math.PI)), sw = Math.sin(p) * run * (gal ? .95 : .6), lift = Math.max(0, Math.cos(p)) * run * (gal ? 1.3 : .9); let a = sw, c = hind ? 0 : 0;
      if (hind) { a += .34 + 1.66 * rest; c = -.72 - 1.75 * rest - lift * .7; } else { a += up * 1.15; c = -lift + up * .75; }
      const U = sub(4, B, at[0] * sd, at[1], at[2], a - pitch); this.put(hind ? g.hup : g.up, U, o.tint); this.put(g.low, sub(5, U, 0, -len[0], 0, c), o.tint); }
  }
  /** 새. fly 0이면 앉은 모습, 아니면 flap 각도로 난다 */
  bird(k, o) { const g = this.kits[k]; if (!g) return; const M = set(pool[0], o.x, o.y + (o.fly ? 0 : BIRD[k].h * (o.s || 1) * (BIRD[k].k || 1)), o.z, o.pitch || 0, o.yaw, o.roll || 0, (o.s || 1) * (BIRD[k].k || 1)); if (!o.fly) { this.put(g.stand, M, o.tint); return; } this.put(g.fly || g.stand, M, o.tint); const a = o.glide ? .12 : Math.sin(o.ph) * o.amp, b = o.glide ? .02 : a * .6 + Math.sin(o.ph - 1.1) * o.amp * .75; this.put(g.wing, M, o.tint, [a, b]); }
  bug(k, o) { const g = this.kits[k]; if (!g) return; this.put(g.wing, set(pool[0], o.x, o.y, o.z, o.pitch || 0, o.yaw, 0, o.s || 1), o.tint, [o.a, o.a]); }
  /** 어르신. wave 0~1: 오른손을 들어 흔든다 */
  farmer(o) { const g = this.kits.farmer; if (!g) return; const F = FARMER, R = set(pool[0], o.x, o.y, o.z, 0, o.yaw, 0), w = o.wave; this.put(g.body, R); const H = sub(1, R, ...F.neck, o.hp || 0, o.hy || 0, w * .06 * Math.sin(o.t * 5)); this.put(g.head, H); this.put(g.brim, H);
    const s = Math.sin(o.t * 7.5); { const U = sub(2, R, F.arm[0], F.arm[1], F.arm[2], .15 + w * .25, 0, .12 + w * 2.05); this.put(g.up, U); this.put(g.fore, sub(3, U, 0, -F.up, 0, .25 * (1 - w), 0, w * (.78 + .42 * s))); } { const U = sub(2, R, -F.arm[0], F.arm[1], F.arm[2], .55, 0, -.14); this.put(g.up, U); this.put(g.fore, sub(3, U, 0, -F.up, 0, .75, 0, .08)); } this.put(g.hoe, sub(4, R, -.24, 0, -.40, .04, .3, 0)); }
}
