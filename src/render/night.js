// 저녁과 밤의 불빛. 실제 조명을 늘리지 않고, 가까운 가로등 네 개와 전조등만 공통 셰이더(atmosphere.js의 hook)가 계산한다. 먼 가로등은 빛 번짐 그림 한 묶음으로 그린다.
import * as THREE from 'three';
import { U, SKY_GLSL } from './atmosphere.js';
import { S } from '../world/season.js';
const FAR = 78;
export class Night {
  /** lamps: [x, y, z] 등불 자리 목록 */
  constructor(scene, lamps) {
    this.lamps = lamps; this.near = []; this.age = 9; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flat()), 3)); g.instanceCount = lamps.length;
    const u = { uNt: U.uNt }; for (const k of ['uSunDir', 'uSunGlow', 'uHorizon', 'uZenith', 'uFog', 'uGlowAmt']) u[k] = U[k];
    /* 알파는 자전거 표시로 쓰이므로 건드리지 않고 빛만 더한다 */ const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec3 at; varying vec2 q; varying float a; ${SKY_GLSL} void main(){ q = position.xy; vec3 r = at - cameraPosition; float d = length(r); a = (1.-fogAmount(cameraPosition.y, r/max(d,.01), d))*(1.-smoothstep(1100.,1500.,d))*smoothstep(1.5,5.,d); vec4 v = viewMatrix*vec4(at,1.); v.xy += q*(.75 + d*.0075); v.z += .35; gl_Position = projectionMatrix*v; }`,
      fragmentShader: `varying vec2 q; varying float a; uniform float uNt; void main(){ float r = dot(q,q); if(r > 1.) discard; float e = 1.-r; gl_FragColor = vec4(vec3(1.,.68,.36)*(e*e*e*.16 + smoothstep(.05,.008,r)*3.2)*a*uNt, 0.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
    /* 여름밤 반딧불이: 길가 풀숲 높이에서 천천히 떠다니며 깜빡인다 */ const N = 46, f = new THREE.InstancedBufferGeometry(), sd = new Float32Array(N * 4).map(() => Math.random()); f.setAttribute('position', g.attributes.position); f.setIndex([0, 1, 2, 0, 2, 3]); f.setAttribute('sd', new THREE.InstancedBufferAttribute(sd, 4)); f.instanceCount = N; const fu = (this.fu = { uTime: U.uTime, am: { value: 0 }, gy: { value: 0 }, ax: { value: new THREE.Vector2() } });
    const fm = m.clone(); fm.uniforms = fu; fm.vertexShader = `attribute vec4 sd; uniform float uTime, gy; uniform vec2 ax; varying vec2 q; varying float a; void main(){ q = position.xy; float t = uTime*.35 + sd.w*40.; vec2 B = vec2(52.); vec2 p = mod(sd.xy*B + vec2(sin(t)+sin(t*.37+sd.x*9.), cos(t*.8)+sin(t*.53))*1.6 - cameraPosition.xz, B) - B*.5; float d = length(p), side = abs(dot(p, ax)); a = smoothstep(2.2,4.2,side)*(1.-smoothstep(18.,25.,d))*smoothstep(.15,.9,sin(uTime*(.9+.5*sd.z)+sd.w*50.)); vec4 v = viewMatrix*vec4(p.x+cameraPosition.x, gy+.5+1.3*sd.z+.35*sin(t*1.7), p.y+cameraPosition.z, 1.); v.xy += q*(.10+d*.0035); gl_Position = projectionMatrix*v; }`;
    fm.fragmentShader = 'varying vec2 q; varying float a; uniform float am; void main(){ float r = dot(q,q); if(r > 1.) discard; float e = 1.-r; gl_FragColor = vec4(vec3(.72,1.,.22)*(e*e*e*.35 + smoothstep(.10,.01,r)*2.2)*a*am, 0.); }';
    this.fly = new THREE.Mesh(f, fm); this.fly.frustumCulled = false; this.fly.visible = false; this.fly.renderOrder = 6; scene.add(this.fly);
  }
  update(dt, cam, bike, ride, grade, w, rain) {
    const on = U.uNt.value > .01, L = U.uLp.value; this.mesh.visible = on && this.lamps.length > 0; { const k = on ? S.uSea.value.y * Math.max(0, 1 - 1.6 * w[3]) * (1 - rain) * Math.max(0, U.uSky.value * 2 - 1) : 0; this.fu.am.value = k; this.fly.visible = k > .02; this.fu.gy.value = ride.y ?? bike.root.position.y; this.fu.ax.value.set(Math.cos(ride.yaw), -Math.sin(ride.yaw)); } if (!on) return; const c = cam.position, fx = -Math.sin(ride.yaw), fz = -Math.cos(ride.yaw), b = bike.root.position;
    if ((this.age += dt) > .4 || Math.hypot(c.x - this.x, c.z - this.z) > 8) { this.age = 0; this.x = c.x; this.z = c.z; this.near = this.lamps.filter((l) => Math.abs(l[0] - c.x) < 110 && Math.abs(l[2] - c.z) < 110); }
    /* 멀어지거나 뒤로 가면 서서히 꺼져서 네 개만 골라도 갑자기 바뀌지 않는다 */ const s = this.near.map((l) => { const x = l[0] - b.x, z = l[2] - b.z, f = x * fx + z * fz, d = Math.hypot(x, z) * (f < 0 ? 2.2 : 1); return [d, l]; }).sort((p, q) => p[0] - q[0]), lim = Math.min(FAR, s[4] ? s[4][0] : FAR);
    for (let i = 0; i < 4; i++) { const q = s[i]; if (!q || q[0] >= lim) { L[i].w = 0; continue; } const k = Math.min(1, (lim - q[0]) / (lim * .3)); L[i].set(q[1][0] - c.x, q[1][1] - c.y, q[1][2] - c.z, k * k * (3 - 2 * k)); }
    U.uHd.value.set(fx, grade - .062, fz).normalize(); U.uHl.value.set(b.x + fx * .5 - c.x, b.y + .92 - c.y, b.z + fz * .5 - c.z, 1);
  }
}
