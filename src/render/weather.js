// 비(화면 합성 뒤에 그림)와 바람에 날리는 낙엽
import * as THREE from 'three';
import { hook, U } from './atmosphere.js';
import { T } from '../core/assets.js';
export class Weather {
  constructor(scene, post) {
    const N = 1500, g = new THREE.InstancedBufferGeometry(), sd = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) sd[i] = Math.random(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('sd', new THREE.InstancedBufferAttribute(sd, 4)); this.N = N;
    this.u = { dp: { value: null }, res: { value: new THREE.Vector2(1, 1) }, uTime: U.uTime, vel: { value: new THREE.Vector3() }, cv: { value: new THREE.Vector3() }, am: { value: 0 }, col: { value: new THREE.Vector3() } }; this.post = post;
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 sd; uniform float uTime; uniform vec3 vel, cv; varying float vA; void main(){ vec3 B = vec3(20.,13.,20.), v = vel*(.85+.3*sd.w); vec3 p = mod(sd.xyz*B + v*uTime - cameraPosition, B) - B*.5; float d = length(p); vec3 tail = (v-cv)*.021; vec3 q = p - tail*position.y; vec3 sdv = normalize(cross(tail, p)+1e-5); q += sdv*position.x*(.0011+d*.00058); vA = smoothstep(.7,1.8,d)*(1.-smoothstep(6.,10.,d))*(1.-abs(position.y*2.-1.)*.6); gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*q,1.); }`,
      fragmentShader: `uniform sampler2D dp; uniform vec2 res; uniform float am; uniform vec3 col; varying float vA; void main(){ if(gl_FragCoord.z > texture2D(dp, gl_FragCoord.xy/res).r) discard; gl_FragColor = vec4(col, vA*am*.42); }` });
    this.rain = new THREE.Mesh(g, m); this.rain.frustumCulled = false; this.rain.visible = false; post.overlay.add(this.rain);
    // 낙엽: 가운데가 접힌 잎
    const L = this.L = 110, lg = new THREE.InstancedBufferGeometry(), sl = new Float32Array(L * 4); for (let i = 0; i < L * 4; i++) sl[i] = Math.random(); lg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, .55, .12, -.25, .42, .12, .45, 0, 0, 1, -.42, .12, .45, -.55, .12, -.25], 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, -.2, 1, 0, -.2, 1, 0, 0, 1, 0, .2, 1, 0, .2, 1, 0], 3)); lg.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4]); lg.setAttribute('sd', new THREE.InstancedBufferAttribute(sl, 4)); lg.instanceCount = 0;
    const lm = hook(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), (sh) => { sh.uniforms.lv = this.lv; const rot = `float tt = uTime*(1.5+3.*sd.w) + sd.x*40.; float a=tt, b=tt*.73+sd.y*9.; mat3 LR = mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(b),sin(b),0.,-sin(b),cos(b));`;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 sd; uniform vec3 lv; varying vec3 vLc;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${rot} objectNormal = LR*objectNormal;`).replace('#include <begin_vertex>', `vec3 LB = vec3(34.,9.,34.); vec3 lp = sd.xyz*LB + lv*(.6+.8*sd.w); lp.xz += vec2(sin(tt*.8),cos(tt*.67))*.45; lp = mod(lp - cameraPosition, LB) - LB*.5; vec3 transformed = LR*position*(.026+.022*sd.z)*smoothstep(1.2,2.5,length(lp)) + lp + cameraPosition; vLc = sd.y<.35 ? vec3(.62,.36,.05) : sd.y<.7 ? vec3(.50,.17,.05) : vec3(.33,.20,.09);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLc;').replace('#include <map_fragment>', 'diffuseColor.rgb = vLc;'); }, 'fall'); this.lv = { value: new THREE.Vector3() };
    this.leaves = new THREE.Mesh(lg, lm); this.leaves.frustumCulled = false; this.leaves.receiveShadow = true; scene.add(this.leaves); this.pc = new THREE.Vector3(); this.cv = new THREE.Vector3();
  }
  update(dt, cam, atm, w) {
    const wind = U.uWind.value, gust = .7 + .3 * Math.sin(U.uTime.value * .7) * Math.sin(U.uTime.value * .31 + 1), rain = atm.rain; if (dt > 1e-4) { const d = cam.position.clone().sub(this.pc).divideScalar(dt); if (d.length() > 25) d.setLength(0); this.cv.lerp(d, 1 - Math.exp(-dt * 8)); } this.pc.copy(cam.position);
    this.lv.value.x += 1.9 * wind * gust * dt; this.lv.value.z += 1.05 * wind * gust * dt; this.lv.value.y -= (.75 + .1 * wind) * dt;
    const leafy = Math.min(1, w[0] + .55 * w[3] + .25 * w[2] + .12 * w[1]); this.leaves.geometry.instanceCount = Math.round(this.L * Math.min(1, leafy * Math.max(.14, (wind - 1) * 1.0) * (1 - rain * .7))); this.leaves.visible = this.leaves.geometry.instanceCount > 0;
    this.rain.visible = rain > .02; if (!this.rain.visible) return; const u = this.u; this.rain.geometry.instanceCount = Math.round(this.N * rain); u.am.value = rain; u.vel.value.set(1.7 * wind, -8.6, .95 * wind); u.cv.value.copy(this.cv); u.dp.value = this.post.main.depthTexture; u.res.value.set(this.post.w, this.post.h_); const h = U.uHorizon.value; u.col.value.set(.62 + h.x * .3, .65 + h.y * .3, .69 + h.z * .3);
  }
}
