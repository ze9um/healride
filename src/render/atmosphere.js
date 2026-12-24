// 하늘색·대기 원근·바람을 모든 재질이 공유한다.
import { PHONE } from '../core/phone.js';
import * as THREE from 'three';
import { SEASONS } from '../world/season.js';
// 가까운 그림자맵이 끝나는 곳부터 먼 나무 그림자 지도(shade.js)로 서서히 넘어간다
THREE.ShaderChunk.shadowmap_pars_fragment = `uniform sampler2D tFS, tBS; uniform vec4 uFS0, uFS1, uBS;
float bikeShade(vec3 sc){ vec3 l = vec3((sc.xy*2.-1.)*uFS0.x + uFS0.yz, uFS0.w + 219. - sc.z*419.); vec2 uv = (l.xy - uBS.xy)*uBS.z + .5; if(max(abs(uv.x-.5), abs(uv.y-.5)) > .49) return 1.;
  float a = 0.; for(int i=0;i<5;i++){ vec2 o = i==0 ? vec2(0.) : i==1 ? vec2(.012,.005) : i==2 ? vec2(-.005,.012) : i==3 ? vec2(-.012,-.005) : vec2(.005,-.012); vec2 q = textureLod(tBS, uv+o, 0.).rg; a += q.r*smoothstep(.03, .08, (q.g/max(q.r,.01)-.5)*8. + uBS.w - l.z); } return 1. - a*.2; }
float farShade(vec3 sc){ vec3 l = vec3((sc.xy*2.-1.)*uFS0.x + uFS0.yz, uFS0.w + 219. - sc.z*419.); vec2 uv = (l.xy - uFS1.yz)*uFS1.x + .5, e = abs(uv - .5); float k = 1. - smoothstep(.40, .5, max(e.x, e.y)); if(k <= 0.) return 1.;
  vec2 q = textureLod(tFS, uv, 0.).rg; return 1. - k*.86*q.r*smoothstep(.0, 3., q.g/max(q.r,.01)*400. + uFS1.w - l.z); }
` + THREE.ShaderChunk.shadowmap_pars_fragment.replace('return mix( 1.0, shadow, shadowIntensity );', 'shadow *= bikeShade( shadowCoord.xyz ); vec2 fdE = abs( shadowCoord.xy - 0.5 ); float fdK = smoothstep( 0.36, 0.48, max( fdE.x, fdE.y ) ); if ( fdK > 0.0 ) shadow = mix( shadow, farShade( shadowCoord.xyz ), fdK ); return mix( 1.0, shadow, shadowIntensity );');
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const U = {
  tFS: { value: null }, tBS: { value: null }, uBS: { value: new THREE.Vector4(0, 0, 0, 0) }, uFS0: { value: new THREE.Vector4(1, 0, 0, 0) }, uFS1: { value: new THREE.Vector4(1, 1e6, 0, 0) }, basis: new THREE.Matrix4(), uDi: { value: 0 }, uCv: { value: 0 },
  uTime: { value: 0 }, uSunDir: { value: v3(0, 1, 0) }, uSunGlow: { value: v3(1, 1, 1) }, uHorizon: { value: v3(1, 1, 1) }, uZenith: { value: v3(1, 1, 1) },
  uFog: { value: new THREE.Vector4(.0006, .004, .012, 0) }, // 기본 농도, 저층 안개 농도, 저층 감쇠, 기준 높이
  uSunLight: { value: v3(1, 1, 1) }, uAmb: { value: v3(1, 1, 1) }, uGlowAmt: { value: 1 }, uWind: { value: 1 }, uWet: { value: 0 }, uRain: { value: 0 }, uFall: { value: 0 }, uSnow: { value: 0 }, uClouds: { value: new THREE.Vector4(.45, 1, 1, 1) }, uCloudDark: { value: v3(.6, .65, .75) },
  uNt: { value: 0 }, uSky: { value: 0 }, uLp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uHl: { value: new THREE.Vector4() }, uHd: { value: v3(0, 0, -1) }, // 밤: 불빛 세기, 별과 달, 가까운 가로등 넷(카메라 기준 위치·세기), 전조등 자리와 방향
};
export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir, uSunGlow, uHorizon, uZenith; uniform vec4 uFog; uniform float uGlowAmt;
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.0), mu = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-h * 4.2));
  float low = exp(-h * 5.0);
  c += uSunGlow * uGlowAmt * (pow(mu, 6.0) * .32 * (.35 + .65 * low) + pow(mu, 48.0) * .5 + pow(mu, 700.0) * 1.6);
  return c;
}
float fogAmount(float camY, vec3 dir, float dist){
  float b = uFog.z, k = b * dir.y * dist;
  float layer = abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-clamp(k, -30.0, 30.0))) / k;
  float od = uFog.x * dist + uFog.y * exp(-b * max(camY - uFog.w, 0.0)) * min(layer, 12.0) * dist;
  return 1.0 - exp(-od);
}
vec3 applyFog(vec3 col, vec3 camPos, vec3 rel){
  float dist = length(rel); vec3 dir = rel / max(dist, 1e-3);
  float f = fogAmount(camPos.y, dir, dist);
  vec3 fc = skyBase(normalize(vec3(dir.x, max(dir.y * .5, 0.012), dir.z)));
  // 파장별 소산: 가까운 거리에서 푸른 산란이 먼저 나타난다
  vec3 f3 = 1.0 - pow(vec3(1.0 - f), vec3(.86, 1.0, 1.16));
  return mix(col, fc, f3);
}`;
/* 밤 불빛: 가로등은 아래로 퍼지고 전조등은 앞으로 모인다. 표지판과 시선유도표지(RETRO)는 전조등을 되비춘다 */
const LIT_GLSL = /* glsl */`
#if defined(LAMBERT) || defined(STANDARD)
 if(uNt > .01){ vec3 nr = vAtm*mat3(viewMatrix), nn = normal*mat3(viewMatrix), nL = vec3(0.);
  for(int i=0;i<4;i++){ vec3 d = uLp[i].xyz - nr; float q = dot(d,d), l = inversesqrt(q+.01), f = max(1.-q/900., 0.); nL += vec3(1.,.67,.36)*uLp[i].w*f*f*max(dot(nn,d)*l*.8+.2, 0.)*smoothstep(-.05,.65,d.y*l)*62./(q+20.); }
  vec3 h = nr - uHl.xyz; float z = dot(h,uHd); if(z > .2){ float c = length(h-uHd*z)/z, b = smoothstep(.40,.04,c)*.55 + smoothstep(.17,.0,c)*.9; b *= max(dot(nn,-h)/length(h)*.35+.2, 0.)*7./(1.+z*z*.010)*smoothstep(75.,30.,z); b /= pow(1.+b*b*b*5.6, .3333);
  #ifdef RETRO
   b *= RETRO;
  #endif
   nL += vec3(1.,.95,.86)*b*uHl.w; }
  gl_FragColor.rgb += diffuseColor.rgb*nL*uNt; }
#endif
`;
const TO_RESTORE = '#include <fog_fragment>';
/** 거리 d에 있고 꼭대기 높이가 top인 물체가 안개에 완전히 묻혔는가. 위 fogAmount와 같은 식이고 99.3%를 넘으면 묻힌 것으로 본다 */
export const fogged = (camY, top, d) => { const f = U.uFog.value, k = Math.max(-30, Math.min(30, f.z * (top - camY))), layer = Math.abs(k) < 1e-3 ? 1 : (1 - Math.exp(-k)) / k; return d > 200 && (f.x + f.y * Math.exp(-f.z * Math.max(camY - f.w, 0)) * Math.min(layer, 12)) * d > 5; };
const skyU = ['uSunDir', 'uSunGlow', 'uHorizon', 'uZenith', 'uFog', 'uGlowAmt'];
/** 재질에 공통 대기 셰이더를 붙인다. mod(shader)로 추가 변형 */
export function hook(mat, mod, key = '', rider = false) {
  mat.fog = false;
  mat.onBeforeCompile = (sh, renderer) => {
    for (const k of skyU) sh.uniforms[k] = U[k]; sh.uniforms.tFS = U.tFS; sh.uniforms.tBS = U.tBS; sh.uniforms.uBS = U.uBS; sh.uniforms.uFS0 = U.uFS0; sh.uniforms.uFS1 = U.uFS1; sh.uniforms.uDi = U.uDi; sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uWet = U.uWet; sh.uniforms.uRain = U.uRain; sh.uniforms.uSunLight = U.uSunLight; sh.uniforms.uAmb = U.uAmb; for (const k of ['uNt', 'uLp', 'uHl', 'uHd']) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAtm; uniform float uTime, uWind;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vAtm = mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAtm; uniform float uTime, uDi; uniform vec3 uSunLight, uAmb, uHd; uniform float uNt; uniform vec4 uLp[4], uHl;\nfloat ditherT(){ return fract(52.98*fract(dot(gl_FragCoord.xy + uDi, vec2(.0671,.00583)))); }\n' + SKY_GLSL)
      .replace(TO_RESTORE, LIT_GLSL + 'gl_FragColor.rgb = applyFog(gl_FragColor.rgb, cameraPosition, vAtm * mat3(viewMatrix));' + (rider ? ' gl_FragColor.a = 4.;' : ''));
    if (mod) mod(sh, renderer);
  };
  mat.customProgramCacheKey = () => (key || mat.uuid) + (rider ? 'R' : '');
  return mat;
}
export const WIND_GLSL = /* glsl */`
vec2 windAt(vec3 p, float t){
  float g = sin(dot(p.xz, vec2(.045,.032)) - t*1.1)*.5 + sin(dot(p.xz, vec2(-.021,.057)) - t*.73)*.5;
  float f = sin(p.x*.61 + p.z*.37 + t*2.3) * .35 + sin(p.z*.83 - p.x*.29 + t*3.1)*.2;
  return vec2(.8,.45) * (.35 + .65*g + f);
}`;

/* ---------- 시간대 ---------- */
const hex = (h, m = 1) => { const c = new THREE.Color(h); return [c.r * m, c.g * m, c.b * m]; };
export const TIMES = {
  morning: { label: '아침', az: 62, el: 15, sun: hex('#ffd9a8', 3.1), glow: hex('#ffd2a0', .9), horizon: hex('#d3d8da', .92), zenith: hex('#6f9cc9', .72), sky: hex('#b4c8dc', 1.75), ground: hex('#7c7a5e', .75), fog: [.00055, .0062, .018, 6], cloud: .42, exposure: 1.42, warm: .02, shaft: .85 },
  day: { label: '오후', az: 238, el: 47, sun: hex('#fff0d8', 4.4), glow: hex('#ffeccc', .5), horizon: hex('#c3d3df', .86), zenith: hex('#4a80bf', .62), sky: hex('#9cc0ea', 1.2), ground: hex('#87815c', .62), fog: [.00023, .00055, .012, 0], cloud: .5, exposure: 1.42, warm: 0, shaft: .45 },
  sunset: { label: '노을', az: 284, el: 9.5, sun: hex('#ffb878', 4.3), glow: hex('#ffa45c', .95), horizon: hex('#e8c4a0', .74), zenith: hex('#5f86b8', .5), sky: hex('#a3b4d4', 1.0), ground: hex('#8a7458', .5), fog: [.0003, .0016, .02, 2], cloud: .56, exposure: 1.42, warm: .025, shaft: .9 },
  dusk: { label: '저녁', az: 290, el: 6, sun: hex('#ffa88c', .8), glow: hex('#ff8a58', .5), horizon: hex('#c0a0a6', .5), zenith: hex('#3b5f9c', .46), sky: hex('#94a6d6', .95), ground: hex('#6b6468', .5), fog: [.00032, .0016, .02, 2], cloud: .5, exposure: 1.42, warm: 0, shaft: .25, night: .6 },
  night: { label: '밤', az: 128, el: 29, sun: hex('#b9ccf4', .42), glow: hex('#8fa6d8', .035), horizon: hex('#3c4c70', .62), zenith: hex('#141f40', .85), sky: hex('#8199d0', .40), ground: hex('#4a5064', .22), fog: [.00030, .0013, .018, 2], cloud: .36, exposure: 1.42, warm: 0, shaft: 0, night: 1 },
};
export const TIME_KEYS = Object.keys(TIMES);
export const WEATHER = { clear: '맑음', cloud: '흐림', wind: '바람', rain: '비' }; export const WEATHER_KEYS = Object.keys(WEATHER);
export const weatherName = (wx, sea) => wx === 'rain' && sea === 'winter' ? '눈' : WEATHER[wx];
const flat = (t, wx = 'clear', sea = 'autumn') => {
  const c = base(t); c.push(1, 0, 0, 0, sea === 'winter' ? .66 : 0, wx === 'cloud' ? .9 : wx !== 'rain' ? 0 : sea === 'winter' ? .97 : .72, t.night || 0); // [28] 바람, [29] 젖은 정도, [30] 빗줄기, [31] 눈발, [32] 쌓인 눈, [33] 하늘을 덮은 층구름, [34] 밤
  const tone = (i, k) => { for (let j = 0; j < 3; j++) c[i + j] *= k[j]; }; c[1] += SEASONS[sea].el * (t.el > 30 ? 1 : .05); // 계절마다 해의 높이가 다르다
  if (sea === 'spring') { tone(8, [1.03, 1.01, .98]); tone(11, [1.12, 1.06, .96]); c[20] *= 1.35; c[21] *= 1.3; }
  if (sea === 'summer') { tone(2, [1.04, 1.03, 1.02]); tone(11, [.92, 1.0, 1.04]); c[20] *= 1.2; c[21] *= 1.5; c[24] += .06; }
  if (sea === 'winter') { tone(2, [.92, .92, .95]); tone(8, [.98, 1.0, 1.04]); tone(11, [.96, 1.0, 1.04]); tone(14, [.90, .92, .98]); tone(17, [1.25, 1.35, 1.7]); c[20] *= .85; c[24] -= .08; c[25] *= .93; }
  const grey = (i, m, t3, keep = .15) => { const l = c[i] * .3 + c[i + 1] * .55 + c[i + 2] * .15; for (let k = 0; k < 3; k++) c[i + k] = (l * t3[k] * (1 - keep) + c[i + k] * keep) * m; };
  if (wx === 'cloud') { for (let i = 2; i < 5; i++) c[i] *= .17; for (let i = 5; i < 8; i++) c[i] *= .2; grey(8, .84, [.97, 1, 1.04], .28); grey(11, 1.42, [.96, 1, 1.05], .22); grey(14, 1.36, [.97, 1, 1.04], .2); c[20] = c[20] * 1.35 + .0002; c[21] = c[21] * .85 + .0004; c[24] = 1.04; c[27] *= .12; c[28] = .8; c[26] *= .5; }
  if (wx === 'wind') { c[28] = 2.3; c[24] += .07; c[20] *= .85; c[21] *= .7; }
  if (wx === 'rain') { for (let i = 2; i < 5; i++) c[i] *= .09; for (let i = 5; i < 8; i++) c[i] *= .12; grey(8, .74, [.95, 1, 1.05]); grey(11, 1.25, [.95, 1, 1.06]); grey(14, 1.12, [.95, 1, 1.06]); c[20] = c[20] * 1.6 + .0009; c[21] = c[21] * .7 + .0012; c[24] = 1.12; c[26] -= .012; c[27] *= .05; c[28] = 1.35; c[29] = 1; c[30] = 1;
    if (sea === 'winter') { c[28] = .8; c[29] = .25; c[30] = 0; c[31] = 1; c[32] = .95; tone(8, [1.16, 1.16, 1.16]); tone(14, [1.1, 1.1, 1.1]); c[20] += .0012; } }
  return c; };
const base = (t) => [t.az, t.el, ...t.sun, ...t.glow, ...t.horizon, ...t.zenith, ...t.sky, ...t.ground, ...t.fog, t.cloud, t.exposure, t.warm, t.shaft];

export class Atmosphere {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.shEvery = PHONE ? 3 : 1; renderer.shadowMap.autoUpdate = false;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true;
    const sh = this.sun.shadow; this.res = Math.min(1024, renderer.capabilities.maxTextureSize); sh.mapSize.set(this.res, this.res); sh.camera.near = 1; sh.camera.far = 420; this.R = 32; sh.camera.left = sh.camera.bottom = -this.R; sh.camera.right = sh.camera.top = this.R; sh.bias = -.0001; sh.normalBias = .04; sh.radius = 1; sh.intensity = .87;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.sun, this.sun.target, this.hemi);
    const geo = new THREE.SphereGeometry(1, 48, 24);
    const mk = (disk) => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...Object.fromEntries(skyU.map((k) => [k, U[k]])), uTime: U.uTime, uClouds: U.uClouds, uSunLight: U.uSunLight, uCloudDark: U.uCloudDark, uSky: U.uSky, tNoise: { value: null } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position*100.,1.); gl_Position = p.xyww; gl_Position.z = p.w * .999999; }',
      fragmentShader: `varying vec3 vD; uniform float uTime; uniform vec4 uClouds; uniform vec3 uSunLight, uCloudDark; uniform float uSky; uniform sampler2D tNoise; ${SKY_GLSL}
      float dens(vec2 p){ float a = texture2D(tNoise, p*.055).r*.60 + texture2D(tNoise, p*.15+.31).r*.31 + texture2D(tNoise, p*.52+.7).r*.09; return a; }
      void main(){ vec3 d = normalize(vD); vec3 c = skyBase(d);
        ${disk ? `if(uSky > .3 && d.y > .02){ vec3 g = d*95., ce = floor(g), f = g-ce-.5; vec3 h = fract(sin(vec3(dot(ce,vec3(127.1,311.7,74.7)), dot(ce,vec3(269.5,183.3,246.1)), dot(ce,vec3(113.5,271.9,124.6))))*43758.5453); float s = step(.955, h.x)*smoothstep(.15,.03,length(f-(h.yzx-.5)*.6)); c += mix(vec3(1.,.86,.7), vec3(.75,.86,1.), h.z)*s*(.12+1.1*h.y*h.y*h.y)*smoothstep(.02,.3,d.y)*smoothstep(.45,1.,uSky);
          float mo = distance(d,uSunDir); if(mo < .03) c += vec3(1.,.95,.82)*smoothstep(.0145,.0130,mo)*(1.15-.5*texture2D(tNoise,(d.xz-uSunDir.xz)*9.+.3).r)*smoothstep(.75,1.,uSky); }` : ''}
        if(d.y > .005){ vec2 p = d.xz/(d.y+.14)*.8 + uTime*.0016; float lo = 1.0-uClouds.x*.95;
          float n = dens(p); float a = smoothstep(lo-.03, lo+.24, n) ; float n2 = dens(p + uSunDir.xz*.16/(uSunDir.y+.35));
          float lit = clamp(.62 + (n-n2)*3.2, 0., 1.); float mu = max(dot(d,uSunDir),0.);
          vec3 cc = mix(uCloudDark, uSunLight*.27 + uZenith*.3, lit) + uSunGlow*pow(mu,10.)*(1.-a*.7)*.5;
          float ci = smoothstep(.5,.85, texture2D(tNoise, vec2(p.x*.07+p.y*.03, p.y*.045)+.4).r)*.12; c = mix(c, uSunLight*.24+uHorizon*.35, ci*smoothstep(.1,.5,d.y));
          c = mix(c, cc, a*smoothstep(.02,.2,d.y)*.9);
          if(uClouds.y > .01){ float big = texture2D(tNoise, p*.021+.13).r*.55 + n*.45, wis = (n-n2)*.9; vec3 st = mix(uHorizon, uZenith*.55 + uHorizon*.45, smoothstep(.05,.7,d.y)); st *= .80 + .55*smoothstep(.30,.72,big) + wis; c = mix(c, st, uClouds.y*smoothstep(.0,.10,d.y)); } } // 흐린 날: 결이 큰 층구름
        ${disk ? 'float m = dot(d,uSunDir); c += uSunLight * step(uSky,.05) * smoothstep(.99992,.99997,m) * 11.*(1.-smoothstep(.75,1.,uClouds.x));' : 'c = d.y < 0. ? mix(uHorizon*.6, vec3(.16,.17,.09)*uSunLight*.12, smoothstep(0.,.25,-d.y)) : c;'}
        gl_FragColor = vec4(c,1.); }`,
    });
    this.mesh = new THREE.Mesh(geo, mk(true)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    this.envScene = new THREE.Scene(); const em = new THREE.Mesh(geo, mk(false)); em.frustumCulled = false; this.envScene.add(em); this.envMesh = em;
    this.pmrem = new THREE.PMREMGenerator(renderer); this.env = null; this.envUsers = [];
    this.key = 'day'; this.wx = 'clear'; this.sea = 'autumn'; this.cur = flat(TIMES.day); this.goal = this.cur.slice(); this.envAge = 1e9; this.dirty = true;
  }
  setNoise(t) { this.mesh.material.uniforms.tNoise.value = t; this.envMesh.material.uniforms.tNoise.value = t; }
  set(key, instant, wx = this.wx, sea = this.sea) { this.key = key; this.wx = wx; this.sea = sea; this.goal = flat(TIMES[key], wx, sea); let da = this.goal[0] - this.cur[0]; if (Math.abs(da) > 180) this.goal[0] -= 360 * Math.sign(da); if (instant) { this.cur = this.goal.slice(); } this.dirty = true; }
  update(dt, focus, dirX, dirZ) {
    U.uTime.value += dt; const c = this.cur, k = 1 - Math.exp(-dt * .9); let moving = 0;
    for (let i = 0; i < c.length; i++) { const d = this.goal[i] - c[i]; if (Math.abs(d) > 1e-4) { c[i] += d * k; moving = Math.max(moving, Math.abs(d) / (Math.abs(this.goal[i]) + .1)); } }
    const az = c[0] * Math.PI / 180, el = c[1] * Math.PI / 180; // 태양은 시간대를 바꿀 때만 움직인다. 늘 조금씩 움직이면 그림자 가장자리가 기어간다
    U.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    U.uSunLight.value.fromArray(c, 2); U.uSunGlow.value.fromArray(c, 5); U.uHorizon.value.fromArray(c, 8); U.uZenith.value.fromArray(c, 11);
    U.uAmb.value.fromArray(c, 14); U.uFog.value.fromArray(c, 20); U.uClouds.value.x = c[24]; U.uClouds.value.y = c[33]; this.exposure = c[25]; this.warm = c[26]; this.shaft = c[27]; U.uWind.value = c[28]; U.uWet.value = c[29]; U.uRain.value = this.rain = c[30]; U.uFall.value = this.fall = c[31]; U.uSnow.value = c[32]; { const n = U.uSky.value = c[34], k = Math.max(0, Math.min(1, (n - .2) / .3)); U.uNt.value = k * k * (3 - 2 * k); }
    U.uCloudDark.value.copy(U.uHorizon.value).multiplyScalar(.62 + .24 * c[29]).addScaledVector(U.uZenith.value, .25);
    this.sun.color.setRGB(c[2], c[3], c[4]); this.sun.intensity = 1; this.hemi.color.setRGB(c[14], c[15], c[16]); this.hemi.groundColor.setRGB(c[17], c[18], c[19]); this.hemi.intensity = 1.9;
    // 그림자 영역: 시선 앞쪽으로 밀고 텍셀에 맞춰 떨림을 없앤다
    U.uDi.value = (U.uDi.value + 5.588238) % 357.6; const sm = this.renderer.shadowMap, far = Math.hypot(focus.x - (this.shX ?? 1e9), focus.z - (this.shZ ?? 1e9)) > 2.5; this.shN = (this.shN ?? 0) + 1;
    // 나무와 소품의 그림자는 거의 그대로라 폰에서는 세 프레임에 한 번만 다시 그린다. 자전거 그림자는 따로 매번 그린다
    if (!this.shOff && (far || this.shN >= this.shEvery)) { this.shN = 0; this.shX = focus.x; this.shZ = focus.z; sm.needsUpdate = true;
    const s = U.uSunDir.value, t = this.sun.target.position, off = this.R * .62; t.set(focus.x + dirX * off, focus.y, focus.z + dirZ * off);
    const cam = this.sun.shadow.camera, q = new THREE.Matrix4().lookAt(s, v3(0, 0, 0), v3(0, 1, 0)), inv = q.clone().invert(), tx = 2 * this.R / this.res; t.applyMatrix4(inv); t.x = Math.round(t.x / tx) * tx; t.y = Math.round(t.y / tx) * tx; U.uFS0.value.set(this.R, t.x, t.y, t.z); U.basis.copy(q); t.applyMatrix4(q);
    this.sun.position.copy(t).addScaledVector(s, 220); }
    this.envAge += dt; if (this.dirty || (moving > .02 && this.envAge > .7)) { this.dirty = moving > .02; this.envAge = 0; const old = this.env; this.env = this.pmrem.fromScene(this.envScene, .02, .1, 200); for (const m of this.envUsers) { m.envMap = this.env.texture; } if (old) old.dispose(); }
  }
}
