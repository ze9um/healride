// HDR 합성: 시간축 안티앨리어싱·업스케일(내부 해상도 → 화면 해상도) → 블룸 + 빛줄기 → 카메라 모션 블러 + 톤매핑/색보정.
// 메인 타깃의 알파가 1보다 크면 자전거·라이더: 화면에 붙어 움직이므로 재투영과 블러에서 뺀다.
import * as THREE from 'three';
import { U } from './atmosphere.js';
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }';
export class Post {
  /** lite: 폰용. 화면 전체 계산이 가장 큰 짐이라 이웃 표본과 흐림 표본 수를 줄인다 */
  constructor(renderer, samples = 2, lite = false) {
    const LT = lite ? 1 : 0, MB = lite ? 4 : 8, FB = lite ? 3 : 6, RB = lite ? 12 : 24; this.lite = lite;
    this.r = renderer; this.quad = new THREE.Mesh(new THREE.BufferGeometry(), null); this.quad.frustumCulled = false;
    this.quad.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.Camera();
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); U.uCv.value = samples ? 0 : 1; this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o); this.c = new THREE.WebGLRenderTarget(4, 4, o); this.d = new THREE.WebGLRenderTarget(4, 4, o);
    this.h = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, o)); this.hi = 0; this.reset = true; this.fr = 0; this.PV = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.M = new THREE.Matrix4(); this.overlay = new THREE.Scene(); this.blurOn = true;
    const m = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false });
    this.taa = m({ t: { value: null }, z: { value: null }, hs: { value: null }, M: { value: this.M }, px: { value: new THREE.Vector2() }, ip: { value: new THREE.Vector2() }, jt: { value: new THREE.Vector2() }, k: { value: 1 } }, `uniform sampler2D t, z, hs; uniform mat4 M; uniform vec2 px, ip, jt; uniform float k;
      vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 un(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
      vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0.,-.5)), dot(c,vec3(-.25,.5,-.25))); } vec3 rg(vec3 c){ return vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z); }
      float hA = 1.; vec3 hist(vec2 u){ vec2 sz = 1./px, p = u*sz, c = floor(p-.5)+.5, f = p-c, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w12 = w1+w2; vec2 a = (c-1.)*px, b = (c+w2/w12)*px, d = (c+2.)*px;
        vec4 hb = texture2D(hs,b); hA = hb.a; vec4 s = vec4(texture2D(hs,vec2(b.x,a.y)).rgb,1.)*w12.x*w0.y + vec4(texture2D(hs,vec2(a.x,b.y)).rgb,1.)*w0.x*w12.y + vec4(hb.rgb,1.)*w12.x*w12.y + vec4(texture2D(hs,vec2(d.x,b.y)).rgb,1.)*w3.x*w12.y + vec4(texture2D(hs,vec2(b.x,d.y)).rgb,1.)*w12.x*w3.y; return max(s.rgb/s.a, 0.); }
      void main(){ vec2 sp = vUv/ip + jt, bs = floor(sp)+.5; float up = min(px.x/ip.x, 1.), near = 9.; /* 내부/화면 해상도 비 */ vec4 c0 = texture2D(t,bs*ip); vec3 m1 = vec3(0.), m2 = vec3(0.), sm = vec3(0.); float ws = 0., mk = c0.a, zz = 1., fd = 0.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ if(${LT} == 1 && x*y != 0) continue; vec2 o = vec2(x,y); vec2 su = (bs+o)*ip, dd = bs+o-sp; vec4 s = ${LT} == 1 && x == 0 && y == 0 ? c0 : texture2D(t, su); if(abs(s.a-3.) < .02) fd = 1.; if(any(isnan(s.rgb))||any(isinf(s.rgb))) s.rgb = vec3(0.); vec3 q = yc(tm(clamp(s.rgb,vec3(0.),vec3(60.)))); m1 += q; m2 += q*q; float d2 = dot(dd,dd), w = exp(-d2*mix(2.6, 1.25, up)); near = min(near, d2); sm += q*w; ws += w; if(${LT} == 1 || abs(o.x)==abs(o.y)){ float d = texture2D(z, su).r; if(d < zz){ zz = d; } } }
        m1 /= ${LT ? 5 : 9}.; m2 = sqrt(max(m2/${LT ? 5 : 9}.-m1*m1,0.))${LT ? '*1.12' : ''}; vec3 cur = sm/ws; if(fd > 0. && mk < 3.5) mk = 3.; float rider = smoothstep(1.2,2.5,mk);
        vec4 pc = M*vec4(vUv*2.-1., zz*2.-1., 1.); vec2 pu = mix(pc.xy/pc.w*.5+.5, vUv, step(.5,rider)); vec2 vel = (vUv-pu)/px; 
        vec3 hh; if(rider > .99 || (${LT} == 1 && dot(vel,vel) > 64.)){ vec4 q = texture2D(hs, pu); hA = q.a; hh = q.rgb; } else hh = hist(pu); /* 화면에 붙어 있는 라이더와, 빨리 지나가 흐려질 노면은 한 번만 읽는다 */ if(any(isnan(hh))||any(isinf(hh))) hh = un(clamp(rg(cur),0.,.995)); vec3 h = yc(tm(hh)); vec3 e = m2*mix(1.35, 1., rider) + 1e-4, dl = h-m1; vec3 a = abs(dl/e); float mx = max(a.x,max(a.y,a.z)); if(mx > 1.) h = m1+dl/mx; // 이웃 색 범위로 잘라 잔상을 막는다
        float f = mix(.07, .16, clamp(length(vel)/40.,0.,1.)); float cf = mix(mix(.3, 1.25, exp(-near*1.4/(up*up))), 1., smoothstep(.85,1.,up)); f = mix(f*cf, mix(.24, .45, up*up), rider); if(fd > 0. && mk < 3.5) f = .09; if(mk < 1.2 && hA > 1.3) f = 1.; /* 자전거가 비켜난 자리의 이전 화면은 쓰지 않는다 */ if(pu.x<0.||pu.y<0.||pu.x>1.||pu.y>1.) f = 1.; f = max(f, k);
        gl_FragColor = vec4(un(clamp(rg(mix(h, cur, f)),0.,.995)), mk); }`);
    this.bright = m({ t: { value: null }, z: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t, z; uniform vec2 px;
      void main(){ vec3 c = vec3(0.); float s=0.; for(int i=0;i<4;i++){ vec2 u = vUv + (vec2(i&1,i>>1)*2.-1.)*px; c += min(texture2D(t,u).rgb, vec3(12.)); s += step(.99999, texture2D(z,u).r); }
      gl_FragColor = vec4(c*.25, s*.25); }`);
    this.rays = m({ t: { value: null }, sun: { value: new THREE.Vector3() }, asp: { value: 1 } }, `uniform sampler2D t; uniform vec3 sun; uniform float asp;
      void main(){ vec2 d = (sun.xy - vUv); float j = fract(52.98*fract(dot(gl_FragCoord.xy, vec2(.0671,.00583)))); vec3 a = vec3(0.); float w = 1.; d *= .82/${RB}.;
      for(int i=0;i<${RB};i++){ vec4 s = texture2D(t, vUv + d*(float(i)+j)); vec2 q = (vUv + d*float(i) - sun.xy)*vec2(asp,1.); a += min(s.rgb,vec3(2.5))*s.a*w*exp(-dot(q,q)*3.); w *= ${lite ? '.912' : '.955'}; }
      gl_FragColor = vec4(a/${RB}.*sun.z, 1.); }`);
    this.blur = m({ t: { value: null }, d: { value: new THREE.Vector2() }, th: { value: 0 } }, `uniform sampler2D t; uniform vec2 d; uniform float th;
      vec3 g(vec2 u){ vec3 c = texture2D(t,u).rgb; if(th>0.){ float l = max(c.r,max(c.g,c.b)); c *= smoothstep(th, th*2.2, l); } return c; }
      void main(){ vec3 c = g(vUv)*.196; c += (g(vUv+d*1.41)+g(vUv-d*1.41))*.297*.99; c += (g(vUv+d*3.29)+g(vUv-d*3.29))*.094; c += (g(vUv+d*5.18)+g(vUv-d*5.18))*.0104; gl_FragColor = vec4(c,1.); }`);
    this.comp = m({ t: { value: null }, bl: { value: null }, ry: { value: null }, sunCol: U.uSunGlow, ex: { value: 1 }, warm: { value: 0 }, M: { value: this.M }, sp: { value: 0 }, dp: { value: null }, res: { value: new THREE.Vector2() }, iP: { value: (this.iP = new THREE.Matrix4()) }, fo: { value: (this.focus = new THREE.Vector3(1e6, 0, 0)) } }, `uniform sampler2D t, bl, ry, dp; uniform vec3 sunCol; uniform float ex, warm, sp; uniform mat4 M, iP; uniform vec2 res; uniform vec3 fo;
      vec3 aces(vec3 v){ v = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a = v*(v+.0245786)-.000090537, b = v*(.983729*v+.4329510)+.238081; v = a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){ vec4 c4 = texture2D(t, vUv); float zd = texture2D(dp, vUv).r; vec3 c = c4.rgb; vec2 vel = vec2(0.);
        if (sp > 0. && c4.a < 1.5) { vec4 nd = vec4(vUv*2.-1., zd*2.-1., 1.), p = M*nd, wp = iP*nd; vel = (vUv - (p.xy/p.w*.5+.5))*sp*smoothstep(1.3, 3.6, length(wp.xz/wp.w-fo.xz)); /* 자전거 그림자는 카메라를 따라 움직이므로 뭉개지 않는다 */ float l = length(vel*vec2(res.x/res.y,1.)); vel *= min(1., .03/max(l,1e-5)); }
        if (length(vel*res) > 1.2) { float j = fract(52.98*fract(dot(gl_FragCoord.xy, vec2(.0671,.00583))))-.5; vec4 a = vec4(c,1.); for (int i=0;i<${MB};i++) { vec4 q = texture2D(t, vUv + vel*((float(i)+.5+j*.7)/${MB}.-.5)); float w = q.a > 1.3 ? 0. : 1.; a += vec4(min(q.rgb,vec3(12.))*w, w); } c = a.rgb/a.a; } // 셔터가 열린 동안 지나간 거리만큼
        else { float far = zd < .9999999 ? smoothstep(160., 1500., .12/max(1.-zd, 1e-7)) : 0.; vec2 o = 1./res; vec3 n = (texture2D(t,vUv+vec2(o.x,0.)).rgb+texture2D(t,vUv-vec2(o.x,0.)).rgb+texture2D(t,vUv+vec2(0.,o.y)).rgb+texture2D(t,vUv-vec2(0.,o.y)).rgb)*.25; c = max(c+(c-n)*.4*(1.-far*2.), min(c,n)*.6);
          if (far > .02) { float rd = res.y*.0021*far; vec4 a = vec4(c,1.); for (int i=0;i<${FB};i++) { float an = float(i)*${(6.2832 / FB).toFixed(4)}+.4; vec2 u = vUv + vec2(cos(an),sin(an))*o*rd*(i%2==0?1.:.55); float w = step(.9988, texture2D(dp,u).r); a += vec4(min(texture2D(t,u).rgb,vec3(12.))*w, w); } c = a.rgb/a.a; } } // 먼 곳은 공기에 풀어지듯 살짝 흐리다. 앞 물체의 색은 섞지 않는다
        vec3 b = texture2D(bl, vUv).rgb; c += b*.16; c += texture2D(ry, vUv).rgb*sunCol;
        c *= ex*1.32; vec2 q = (vUv-.5); c *= 1. - dot(q,q)*.36;
        c = aces(c); float l = dot(c, vec3(.2126,.7152,.0722)); { /* 필름처럼 진한 색부터 눌러 준다. 하늘과 노면은 그대로 두고 풀·잎·단풍의 형광기를 뺀다 */ float hi = max(c.r,max(c.g,c.b)), lo = min(c.r,min(c.g,c.b)), sa = (hi-lo)/max(hi,1e-3), gr = clamp((c.g-max(c.r*.96,c.b))/max(c.g,1e-3),0.,1.); c.rb += c.g*gr*vec2(.12,.05); c = mix(vec3(l), c, 1. - .27*smoothstep(.30,.85,sa)); }
        c = mix(c, c*c*(3.-2.*c), .14); c = c*.985 + .008; c *= vec3(1.+warm, 1., 1.-warm);
        c = mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308,c));
        float n = fract(sin(dot(gl_FragCoord.xy , vec2(12.9898,78.233)))*43758.5453); c += (n-.5)*.006;
        gl_FragColor = vec4(c,1.); }`);
    this.copy = m({ t: { value: null } }, 'uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vUv); }'); this.sunV = new THREE.Vector3();
  }
  inner(w, h) { this.main.setSize(w, h); this.iw = w; this.ih = h; } // 화면 해상도와 누적 화면은 그대로라 바뀌는 순간이 보이지 않는다
  size(w, h, iw = w, ih = h) { this.inner(iw, ih); { const k = this.hi ^ 1, old = this.h[k]; /* 크기만 바뀌면 쌓아 둔 화면을 새 크기로 옮겨 담아 깜빡이지 않게 한다 */
      if (this.w && !this.reset && Math.abs(old.width / old.height / (w / h) - 1) < .01) { if (old.width !== w || old.height !== h) { const n = old.clone(); n.setSize(w, h); this.copy.uniforms.t.value = old.texture; this.pass(this.copy, n); this.r.setRenderTarget(null); old.dispose(); this.h[k] = n; this.h[this.hi].setSize(w, h); } } else { for (const t of this.h) t.setSize(w, h); this.reset = true; } }
    this.glow = 0; const q = (t, k) => t.setSize(Math.max(2, w >> k), Math.max(2, h >> k)); q(this.a, 2); q(this.b, 2); q(this.c, 3); q(this.d, 3); this.w = w; this.h_ = h; this.comp.uniforms.res.value.set(w, h); }
  aa(n) { if (this.main.samples === n) return; this.main.samples = n; this.main.dispose(); U.uCv.value = n ? 0 : 1; }
  screen() { const v = this.vp; if (v) { this.r.setViewport(...v); this.r.setScissor(...v); this.r.setScissorTest(true); } this.r.setRenderTarget(null); } // 입체 화면에서는 눈마다 제 자리에만 그린다
  pass(m, target) { this.quad.material = m; if (target) this.r.setRenderTarget(target); else this.screen(); this.r.render(this.scene, this.cam); }
  render(scene, camera, atm, dt = 1 / 60) {
    const r = this.r, P = camera.projectionMatrix, e = P.elements, e8 = e[8], e9 = e[9], H = (i, b) => { let f = 1, v = 0; while (i > 0) { f /= b; v += f * (i % b); i = Math.floor(i / b); } return v - .5; };
    this.PV.multiplyMatrices(P, camera.matrixWorldInverse); if (this.reset) this.prev.copy(this.PV); this.iP.copy(this.PV).invert(); this.M.copy(this.iP).premultiply(this.prev); this.prev.copy(this.PV);
    this.fr = this.fr % (this.iw < this.w * .9 ? 16 : 8) + 1; const jx = H(this.fr, 2), jy = H(this.fr, 3); e[8] -= jx * 2 / this.iw; e[9] -= jy * 2 / this.ih; // 픽셀 안에서 표본 위치를 조금씩 옮긴다
    r.setRenderTarget(this.main); r.render(scene, camera); e[8] = e8; e[9] = e9;
    this.info = { calls: r.info.render.calls, tris: r.info.render.triangles };
    const A = this.taa.uniforms, out = this.h[this.hi], old = this.h[this.hi ^= 1]; A.t.value = this.main.texture; A.z.value = this.main.depthTexture; A.hs.value = old.texture; A.px.value.set(1 / this.w, 1 / this.h_); A.ip.value.set(1 / this.iw, 1 / this.ih); A.jt.value.set(jx, jy); A.k.value = this.reset ? 1 : 0; this.reset = false; this.pass(this.taa, out);
    if (!this.lite || (this.glow ^= 1)) { // 폰에서는 빛 번짐과 빛줄기를 두 프레임에 한 번만 새로 만든다. 크게 흐린 빛이라 한 프레임 늦어도 보이지 않는다
    const px = this.bright.uniforms; px.t.value = out.texture; px.z.value = this.main.depthTexture; px.px.value.set(1 / this.w, 1 / this.h_); this.pass(this.bright, this.a);
    const s = this.sunV.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera), f = camera.getWorldDirection(new THREE.Vector3()).dot(U.uSunDir.value);
    const vis = Math.max(0, f - .1) * Math.max(0, 1 - Math.max(0, Math.hypot(s.x, s.y) - 1.1) / 1.2) * atm.shaft;
    this.rays.uniforms.sun.value.set(s.x * .5 + .5, s.y * .5 + .5, vis); this.rays.uniforms.asp.value = this.w / this.h_; this.rays.uniforms.t.value = this.a.texture; if (vis > .002) { this.pass(this.rays, this.b); this.rayOn = true; } else if (this.rayOn !== false) { this.rayOn = false; r.setRenderTarget(this.b); r.setClearColor(0, 1); r.clear(); } // 해를 등지고 달리면 빛줄기 계산을 건너뛴다
    const B = this.blur.uniforms; B.t.value = this.a.texture; B.th.value = 1.25; B.d.value.set(1 / this.c.width, 0); this.pass(this.blur, this.c); B.th.value = 0; B.t.value = this.c.texture; B.d.value.set(0, 1 / this.c.height); this.pass(this.blur, this.d); B.t.value = this.d.texture; B.d.value.set(2.4 / this.c.width, 0); this.pass(this.blur, this.c); B.t.value = this.c.texture; B.d.value.set(0, 2.4 / this.c.height); this.pass(this.blur, this.d);
    }
    const C = this.comp.uniforms; C.t.value = out.texture; C.bl.value = this.d.texture; C.ry.value = this.b.texture; C.ex.value = atm.exposure; C.warm.value = atm.warm; C.sp.value = this.blurOn && dt > .001 ? .0065 / dt : 0; C.dp.value = this.main.depthTexture; this.pass(this.comp, null);
    if (this.overlay.visible && this.overlay.children.length) { const ac = r.autoClear; r.autoClear = false; this.screen(); r.render(this.overlay, camera); r.autoClear = ac; }
  }
}
