// 먼 나무 그림자: 태양에서 본 나무 실루엣 카드(나무당 삼각형 2개)를 넓은 지도에 그려 두고,
// 가까운 그림자맵이 끝나는 곳부터 이어받는다. 카메라가 몇 미터 움직였을 때만 다시 그린다.
import * as THREE from 'three';
import { PHONE } from '../core/phone.js';
import { U } from './atmosphere.js';
const RF = 150, RES = 1024, MAX = 9000;
export class FarShade {
  constructor(renderer, forest) {
    this.r = renderer; this.f = forest; this.rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const mk = () => new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('iA', this.a = mk()); g.setAttribute('iB', this.b = mk());
    const n = forest.types.length; this.u = { tA: { value: forest.atA.texture }, dim: { value: forest.types.map((t) => new THREE.Vector2(t.w, t.h)) }, X: { value: new THREE.Vector3() }, Y: { value: new THREE.Vector3() }, Z: { value: new THREE.Vector3() }, F: { value: new THREE.Vector3() } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: `attribute vec4 iA, iB; uniform vec2 dim[${n}]; uniform vec3 X, Y, Z, F; varying vec2 vU; varying float vZ; void main(){ int sp = int(iB.x); vec2 d = dim[sp]*iA.w; float ce = Y.y, se = Z.y;
      vec2 q = vec2(dot(iA.xyz, X) + position.x*d.x, dot(iA.xyz, Y) + mix(-.2*d.x*se, d.y*ce + .4*d.x*se, position.y)) - F.xy; vZ = (dot(iA.xyz, Z) + .5*d.y*se - F.z)/400.;
      float v = mod(floor((atan(Z.x, Z.z) - iB.y)/6.2831853*4. + .5), 4.); vU = vec2((v + position.x*.496 + .5)/4., (float(sp)+.004+position.y*.992)/${n}.); gl_Position = vec4(q/${RF}., clamp(-vZ, -.99, .99), 1.); }`,
      fragmentShader: 'uniform sampler2D tA; varying vec2 vU; varying float vZ; void main(){ float a = smoothstep(.12, .75, texture2D(tA, vU).a); if(a < .15) discard; gl_FragColor = vec4(a, a*vZ, 0., 1.); }' }));
    m.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(m); this.cam = new THREE.Camera(); this.at = new THREE.Vector3(1e9, 0, 0); this.sun = new THREE.Vector3(); this.nc = -1; U.tFS.value = this.rt.texture; this.c = new THREE.Color();
  }
  update(p, dx, dz) {
    const s = U.uSunDir.value, B = U.basis, f = this.f, tx = p.x + dx * RF * .55, tz = p.z + dz * RF * .55; if (Math.hypot(tx - this.at.x, tz - this.at.z) < 7 && this.sun.distanceToSquared(s) < 1e-7 && this.nc === f.chunks.size && this.se === f.season) return false; this.se = f.season;
    this.at.set(tx, p.y, tz); this.sun.copy(s); this.nc = f.chunks.size; const u = this.u, X = u.X.value, Y = u.Y.value, Z = u.Z.value, F = u.F.value, tt = 2 * RF / RES; B.extractBasis(X, Y, Z); F.set(Math.round(X.dot(this.at) / tt) * tt, Math.round(Y.dot(this.at) / tt) * tt, Z.dot(this.at));
    let n = 0; const v = new THREE.Vector3(); for (const c of f.chunks.values()) { if (!c.n || Math.abs(X.dot(v.copy(c.sphere.center)) - F.x) > RF + c.sphere.radius || Math.abs(Y.dot(v) - F.y) > RF + c.sphere.radius || Math.hypot(v.x - tx, v.z - tz) > 600 || n + c.n > MAX) continue; this.a.array.set(c.a, n * 4); this.b.array.set(c.b, n * 4); n += c.n; }
    for (const a of [this.a, this.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } this.g.instanceCount = this.n = n;
    const r = this.r, old = r.getRenderTarget(), oa = r.getClearAlpha(); r.getClearColor(this.c); r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(old); r.setClearColor(this.c, oa); U.uFS1.value.set(.5 / RF, F.x, F.y, F.z); return true;
  }
}

/** 자전거 전용 그림자 지도. 자전거와 함께 움직이므로 달려도 윤곽이 칸에 걸려 떨리지 않는다 */
const BR = 1.3, BN = 160;
export class BikeShade {
  constructor(renderer) { this.r = renderer; this.every = PHONE ? 2 : 1; this.n = 9; this.was = null; this.rt = new THREE.WebGLRenderTarget(BN, BN, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.cam = new THREE.Camera(); this.c = new THREE.Color(); this.v = new THREE.Vector3(); U.tBS.value = this.rt.texture; }
  update(root, m) {
    if (!m) return; if (this.scene.children[0] !== m) { this.scene.clear(); this.scene.add(m); } const u = m.material.uniforms, X = u.X.value, Y = u.Y.value, Z = u.Z.value, C = u.C.value; U.basis.extractBasis(X, Y, Z); this.v.copy(root.position); this.v.y += .85; C.set(X.dot(this.v), Y.dot(this.v), Z.dot(this.v)); m.matrixWorld.copy(root.matrixWorld); U.uBS.value.set(C.x, C.y, .5 / BR, C.z);
    if (++this.n < this.every && this.was === m) return; this.n = 0; this.was = m; // 지도는 자전거에 붙어 다니므로 몇 프레임 묵은 자세여도 자리는 어긋나지 않는다
    const r = this.r, old = r.getRenderTarget(), oa = r.getClearAlpha(); r.getClearColor(this.c); r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(old); r.setClearColor(this.c, oa);
  }
}
/** 그림자용으로 묶은 부품을 태양 쪽에서 본 높이로 그리는 재질. uB는 부품마다의 관절 행렬 */
export const bikeShadeMat = (uB, n) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uB, X: { value: new THREE.Vector3() }, Y: { value: new THREE.Vector3() }, Z: { value: new THREE.Vector3() }, C: { value: new THREE.Vector3() } },
  vertexShader: `attribute float aB; uniform mat4 uB[${n}]; uniform vec3 X, Y, Z, C; varying float vZ; void main(){ vec3 p = (modelMatrix*(uB[int(aB + .5)]*vec4(position, 1.))).xyz; vZ = dot(p, Z) - C.z; gl_Position = vec4((dot(p, X) - C.x)/${BR}, (dot(p, Y) - C.y)/${BR}, -vZ/4., 1.); }`,
  fragmentShader: 'varying float vZ; void main(){ gl_FragColor = vec4(1., vZ/8. + .5, 0., 1.); }' });
