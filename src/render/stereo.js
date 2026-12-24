// 입체 화면: 화면을 좌우로 나눠 두 눈의 모습을 따로 그린다(AR 안경의 3D 모드용).
// 그림자·나무 고르기·날씨 계산은 한 번만 하고, 장면 그리기와 화면 처리만 눈마다 한다.
import * as THREE from 'three';
import { Post } from './post.js';
export class Stereo {
  constructor(renderer, post, weather, lite) { this.r = renderer; this.post = post; this.weather = weather; this.lite = lite; this.on = false; this.swap = false; this.gain = 1; this.half = false; this.eyes = [0, 1].map(() => { const c = new THREE.PerspectiveCamera(); c.matrixWorldAutoUpdate = true; return c; }); }
  /** w, h: 눈 하나의 화면 */
  size(w, h, iw, ih) { if (!this.post2) { this.post2 = new Post(this.r, this.post.main.samples, this.lite); this.post2.overlay = this.post.overlay; } this.w = w; this.h = h; for (const p of [this.post, this.post2]) p.size(w, h, iw, ih); }
  set(on) { this.on = on; if (!on) { this.post.vp = null; this.post2?.size(4, 4); this.weather.view(this.post, 0); } }
  /** 눈 사이 거리와 초점 거리. 1인칭은 실제 눈 간격, 3인칭은 자전거가 화면 깊이에 오도록 한다 */
  rig(fp) { return fp ? [.063 * this.gain, 2] : [.1 * this.gain, 4.4]; }
  place(cam, fp) {
    const [sep, C] = this.rig(fp); this.eyes.forEach((c, i) => { const s = i ? 1 : -1; c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = cam.far; c.position.copy(cam.position); c.quaternion.copy(cam.quaternion); c.translateX(s * sep / 2); c.updateMatrixWorld(true); c.updateProjectionMatrix(); const P = c.projectionMatrix; P.elements[8] = -s * sep / 2 / C * P.elements[0]; c.projectionMatrixInverse.copy(P).invert(); });
  }
  render(scene, cam, atm, dt, fp) {
    const A = this.post, B = this.post2; if (A.reset) B.reset = true; B.blurOn = A.blurOn; B.focus.copy(A.focus); this.place(cam, fp); let calls = 0, tris = 0; const I = this.r.info;
    [A, B].forEach((p, i) => { const x = (this.swap ? 1 - i : i) * this.w; p.vp = [x, 0, this.w, this.h]; this.weather.view(p, x); I.reset(); p.render(scene, this.eyes[i], atm, dt); calls += p.info.calls; tris += p.info.tris; }); A.info = { calls, tris };
  }
}
/** 계기판과 안내를 두 눈 화면에 똑같이 복사한다. 원본은 숨긴다 */
export class Panes {
  constructor(list) { this.src = list; this.box = null; }
  set(on, half = false) { document.body.classList.toggle('sbs', on); document.body.classList.toggle('half', on && half); if (on && this.box) return; if (!on) { this.box?.forEach((b) => b.remove()); this.box = null; return; } this.box = [0, 1].map((i) => { const b = document.createElement('div'); b.className = 'eye' + (i ? ' r' : ''); b.inert = true; b.setAttribute('aria-hidden', 'true'); return document.body.appendChild(b); }); this.cp = this.src.map((s) => this.box.map((b) => b.appendChild(s.cloneNode(true)))); this.was = []; }
  sync() { if (!this.box) return; this.src.forEach((s, i) => { const h = s.innerHTML, k = s.className.baseVal ?? s.className, key = k + s.hidden + h; if (this.was[i] === key) return; this.was[i] = key; for (const c of this.cp[i]) { c.innerHTML = h; c.className = k; c.hidden = s.hidden; } }); }
}
