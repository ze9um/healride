import * as THREE from 'three';
import { ground, frame, curvature } from '../world/route.js';
import { clamp, lerp, snoise } from '../core/noise.js';
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export class CamRig {
  constructor(dom, aspect) {
    this.cam = new THREE.PerspectiveCamera(56, aspect, .12, 24000); this.fp = false; this.look = { yaw: 0, pitch: 0, ty: 0, tp: 0, idle: 9, drag: false }; this.yaw = null; this.t = 0; this.pos = V(0, 0, 0); this.back = 4.3; this.calm = false; /* 입체 화면: 흔들림·기울기·화각 변화를 꺼 어지럽지 않게 */ this.zoom = 1; let px, py;
    dom.addEventListener('pointerdown', (e) => { this.look.drag = true; px = e.clientX; py = e.clientY; dom.setPointerCapture(e.pointerId); dom.classList.add('drag'); });
    dom.addEventListener('pointermove', (e) => { if (!this.look.drag) return; this.look.ty -= (e.clientX - px) * .0042; this.look.tp = clamp(this.look.tp - (e.clientY - py) * .003, -.7, .6); px = e.clientX; py = e.clientY; this.look.idle = 0; });
    const up = () => { this.look.drag = false; dom.classList.remove('drag'); }; dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
    // I J K L로도 둘러본다. 방향키로 달리면서 쓰거나, 안경을 써서 마우스가 안 보일 때 쓴다
    const K = { KeyJ: [1, 0], KeyL: [-1, 0], KeyI: [0, 1], KeyK: [0, -1] }; this.held = new Set(); this.turn = [0, 0]; this.dirs = K;
    addEventListener('keydown', (e) => { if (K[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) this.held.add(e.code); }); addEventListener('keyup', (e) => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear());
    dom.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(e.deltaY * .0009), .65, 2.1); }, { passive: false });
  }
  update(dt, r, snap) {
    this.gr = snap || this.gr === undefined ? r.pitch : this.gr + (r.pitch - this.gr) * (1 - Math.exp(-dt * 1.6)); const slope = this.stand ? 0 : clamp(this.gr, -.09, .09); // 오르막에서는 고개를 들고 내리막에서는 숙인다. 실제 경사보다 조금 더 움직여야 화면에서 느껴진다
    const L = this.look; this.t += dt; if (!L.drag) L.idle += dt; { let a = 0, b = 0; for (const c of this.held) { a += this.dirs[c][0]; b += this.dirs[c][1]; } const T = this.turn, k = 1 - Math.exp(-dt * 7); T[0] += (a - T[0]) * k; T[1] += (b - T[1]) * k; if (this.held.size) L.idle = 0; if (Math.abs(T[0]) + Math.abs(T[1]) > .01) { L.ty += T[0] * dt * (this.calm ? 1 : 1.5); L.tp = clamp(L.tp + T[1] * dt * .7, -.7, .6); } } if (L.idle > 3.5) { const k = 1 - Math.exp(-dt * .9); L.ty = Math.atan2(Math.sin(L.ty), Math.cos(L.ty)); L.ty -= L.ty * k; L.tp -= L.tp * k; }
    const kl = 1 - Math.exp(-dt * 11); L.yaw += (L.ty - L.yaw) * kl; L.pitch += (L.tp - L.pitch) * kl; const cam = this.cam, calm = this.calm, buzz = calm ? 0 : Math.min(1, r.v / 9), ef = calm ? 0 : r.effort;
    if (this.stand) { // 길가에 세워 둔 카메라가 지나가는 자전거를 따라 돈다
      const S = this.stand, tx = r.x, ty = r.y + 1.02, tz = r.z, d = Math.hypot(tx - S.x, ty - S.y, tz - S.z); cam.position.set(S.x, S.y, S.z); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); cam.fov = clamp(2 * Math.atan(2.3 / d) * 57.3, 15, 50); this.yaw = null;
    } else if (this.fp) {
      const bob = Math.sin(r.phase * 2) * .006 * ef, sway = Math.sin(r.phase) * .009 * ef, vib = snoise(this.t * 9, 1) * .0022 * buzz, h = 1.61 + bob + vib, sl = Math.sin(r.lean * .85);
      const rx = Math.cos(r.yaw), rz = -Math.sin(r.yaw), fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw), o = .15 + .16 * (this.fwd = smooth(Math.max((-L.pitch + Math.max(0, -slope) * 2.2) / .4, Math.abs(Math.atan2(Math.sin(L.yaw), Math.cos(L.yaw))) / .7))); /* 고개를 숙이거나 돌리면 눈이 앞으로 나가 어깨가 뒤로 빠진다. */ /* 눈은 실제 머리 자리에 둔다. 어깨와 소매가 화면 아래 모서리로 들어온다 */ /* 몸은 자전거와 함께 기운다. 눈도 같은 만큼 앞뒤로 옮겨야 내리막에서 어깨 뒤로 밀려나지 않는다 */ const f = o * Math.cos(r.pitch) - h * Math.sin(r.pitch); cam.position.set(r.x + rx * (sl * h + sway) + fx * f, r.y + h * Math.cos(r.lean) * Math.cos(r.pitch) + o * Math.sin(r.pitch), r.z + rz * (sl * h + sway) + fz * f);
      const turn = clamp(curvature(r.s + 9) * 7, -.13, .13); this.ft = lerp(this.ft ?? turn, turn, 1 - Math.exp(-dt * 2)); cam.rotation.order = 'YXZ'; cam.rotation.y = r.yaw + L.yaw - this.ft; cam.rotation.x = clamp(r.pitch + slope * (slope > 0 ? .65 : 1.1) - (calm ? .49 : .56) + L.pitch + vib * .8, -1.35, 1.2); cam.rotation.z = calm ? 0 : -r.lean * .55 + sway * .35; cam.fov += ((cam.aspect < .8 ? 84 : 76) + (calm ? -1 : Math.min(r.v, 14) * .5) - cam.fov) * (snap ? 1 : 1 - Math.exp(-dt * 6)); this.yaw = null;
    } else {
      if (this.yaw === null || snap) { this.yaw = r.yaw; this.py = r.pitch; this.pos.set(r.x, r.y, r.z); } let dy = r.yaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * (1 - Math.exp(-dt * 2.6)); this.py += (r.pitch - this.py) * (1 - Math.exp(-dt * 2)); const a = this.yaw + L.yaw, D = (this.back - .35 + r.v * .03) * this.zoom, el = .165 - L.pitch - this.py * .75 - slope * .9, tx = r.x, ty = r.y + 1.18, tz = r.z;
      const ce = Math.cos(el), side = -.22; let x = tx + Math.sin(a) * D * ce + Math.cos(a) * side, z = tz + Math.cos(a) * D * ce - Math.sin(a) * side, y = ty + Math.sin(el) * D + .06; y += snoise(this.t * .8, 4) * .018 * buzz; y = Math.max(y, ground(x, z) + .35); cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(tx + Math.cos(a) * side * .75, ty + .3, tz - Math.sin(a) * side * .75); cam.rotateX(slope * .55); if (!calm) cam.rotateZ(-r.lean * .12); cam.fov += (54 + (calm ? 0 : Math.min(r.v, 14) * 1.15) - cam.fov) * (snap ? 1 : 1 - Math.exp(-dt * 3));
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
