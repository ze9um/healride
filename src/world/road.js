// 도로 띠, 다리, 가드레일, 하천 수면
import * as THREE from 'three';
import { addIndex, useLods } from '../render/lod.js';
import { PHONE } from '../core/phone.js';
import { REAL, SOY, ditches, DITCH, STOPS, stopAt, halfAt, canon, underRail, branches, nearBranch, nearMain, surface, curvature, N, STEP, LENGTH, frame, PX, PZ, PY, bridgeAt, bridges, stripDrop, sectionWeights, river, streams, RIVER_W, nearRiver, height, mask, onBridge } from './route.js';
import { hook, U, SKY_GLSL } from '../render/atmosphere.js';
import { T } from '../core/assets.js';
import { S } from './season.js';
import { rng, smooth } from '../core/noise.js';

const LATF = [0, 3.6, 4.3, 5.6, 7.2], LAT = [-7.2, -5.6, -4.3, -3.66, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 3.66, 4.3, 5.6, 7.2];
/* 중앙선: 0 점선, 1 실선 1줄, 2 실선 2줄(급커브) */
function centerType(s) { let k = 0; for (let d = -60; d <= 60; d += 12) k = Math.max(k, Math.abs(curvature(s + d))); return k > .0095 ? 2 : k > .0042 || onBridge(s, 30) ? 1 : 0; }

export function roadMaterial(fork) { // fork: 갈림목 조각만 겹친 면을 버린다. 나머지는 깊이 검사를 먼저 할 수 있게 discard를 뺀다
  const m = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0 });
  return hook(m, (sh) => {
    Object.assign(sh.uniforms, { uTg: S.uTg, uSnow: U.uSnow, uFall: U.uFall, tA: { value: T.asphalt }, tAn: { value: T.asphalt_n }, tK: { value: T.roadmask }, tG: { value: T.grass }, tD: { value: T.grass_dry }, tS: { value: T.dirt }, tV: { value: T.gravel }, tN: { value: T.noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nflat varying float vK; attribute vec4 aR; attribute float aJ; varying float vJ; varying vec4 vR; varying vec3 vW; varying vec3 vT; attribute vec3 aT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vR = aR; vK = aR.z; vJ = aJ; vW = position; vT = mat3(viewMatrix)*aT;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      flat varying float vK; varying vec4 vR; varying float vJ; varying vec3 vW; varying vec3 vT; uniform sampler2D tA,tAn,tK,tG,tD,tS,tV,tN; uniform float uWet, uRain, uSnow, uFall; uniform vec4 uTg; vec3 gN; float gRo, gPud, gVg;
      float band(float x, float c, float w){ float a = fwidth(x)*.75+.004; return smoothstep(w+a, w-a, abs(x-c)); }`)
      .replace('#include <lights_pars_begin>', `vec2 ripple(vec2 p){ vec2 r = vec2(0.); for(int i=0;i<2;i++){ vec2 q = p*(i==0?3.1:4.3)+float(i)*7.3, c = floor(q), f = fract(q)-.5; float h = fract(sin(dot(c,vec2(12.99,78.23)))*43758.5), t = fract(uTime*1.3+h); vec2 o = f - (vec2(fract(h*17.),fract(h*31.))-.5)*.4; float d = length(o); r += o/max(d,.01)*sin((d-t*.45)*42.)*smoothstep(.09,.0,abs(d-t*.45))*(1.-t); } return r; }
#include <lights_pars_begin>`)
      .replace('#include <map_fragment>', `
      { /* vJ: 갈림목에서 맞은편 길 중심까지의 거리. 1000을 더한 값이면 샛길의 면 */ bool side = vJ > 500.; float oj = side ? vJ - 1000. : abs(vJ); ${fork ? 'if(side ? oj < 3.57 : (oj < 3.6 && abs(vR.x) > 3.62)) discard;' : ''} float mth = side ? 0. : smoothstep(3.75,3.5,oj);
        float l = vR.x, s = vR.y, al = abs(l), dist = length(vAtm); vec2 p = vW.xz; vec2 uv = vec2(l, s);
        vec3 nt = texture2D(tN, p*.0031).rgb, nz = texture2D(tN, p*.021).rgb, nl = texture2D(tN, p*.0037+.3).rgb; vec3 mk = texture2D(tK, uv/12.).rgb, mk2 = texture2D(tK, uv/41.+.37).rgb;
        vec3 as = texture2D(tA, uv*.5).rgb; float av = dot(as, vec3(.333)); as = mix(as, vec3(.118), smoothstep(12.,70.,dist)*.5);
        as *= .90 + .2*mk2.b + .04*nl.r; as *= vec3(1.02,1.,.97);
        float wt = exp(-pow((mod(al,3.2)-.85)/.3,2.)) + exp(-pow((mod(al,3.2)-2.4)/.3,2.)); if(vK > 2.5) { wt = 0.; if(vK < 3.5) as = ${REAL ? 'as*1.04' : 'mix(as, vec3(dot(as,vec3(.333)))*vec3(1.22,.86,.74)*1.12, .75)'}; } as *= 1. - .13*wt*(.6+.6*mk.b); // 바퀴 자국
        as *= 1. - .09*mk.g*mk2.g; as *= 1. - .1*exp(-pow((al-1.62)/.35,2.))*mk2.g;
        // 덧씌우기 보수 자국
        float seg = floor(s/53.), h = fract(sin(seg*12.99)*43758.5); float pc = step(.62,h); vec2 pq = vec2(l - (h>.8?1.7:-1.75), s - (seg+.5)*53. - (h-.8)*60.); vec2 hs = vec2(1.25, 2.+h*5.); float inb = pc*smoothstep(.03,.0,max(abs(pq.x)-hs.x, abs(pq.y)-hs.y)); float edgeb = pc*smoothstep(.022,.006,abs(max(abs(pq.x)-hs.x, abs(pq.y)-hs.y)));
        as = mix(as, as*vec3(.80,.80,.82), inb*.9); as *= 1.-.42*edgeb;
        if(vK > 3.5){ /* 물가 데크: 붉은 갈색 도막 포장. 2 m마다 이음매가 있고 바퀴가 지나는 곳이 바랜다 */ float pj = abs(mod(s, 2.)-1.); vec3 wd = mix(vec3(.150,.082,.062), vec3(.185,.112,.088), nz.r)*(.86+.28*mk2.b); wd = mix(wd, wd*1.22+.012, exp(-pow((al-.95)/.45,2.))*.5); if(vK > 4.5 && vK < 5.5){ /* 가로 널판 */ float pf = smoothstep(34.,10.,dist), id = floor(s/.146), gp = abs(fract(s/.146)-.5); wd = mix(vec3(.112,.072,.052), vec3(.165,.105,.076), mix(.5, texture2D(tN, vec2(id*.137,.31)).r, .35+.65*pf))*(.86+.28*mk2.b)*(1.-.62*pf*smoothstep(.43,.48,gp)); pj = 0.; } as = wd*mix(.62, 1., smoothstep(.985,.965,pj))*(.93+.14*texture2D(tN,p*1.9).r); inb = 1.; edgeb = 0.; mk.r = 0.; }
        ${SOY ? `if(vK > 5.5){ if(vK < 6.5) as = vec3(.205,.198,.18)*(.80+.30*mk2.b+.16*nz.r)*mix(.62, 1., smoothstep(.0,.03, abs(mod(s, 5.)-2.5))); /* 콘크리트. 5 m마다 줄눈 */ else if(l < 0.) as = (vK > 7.5 ? vec3(.15,.15,.143) : vec3(.085,.128,.095))*(.82+.36*mk2.b); /* 강 쪽 보행로: 7 초록, 8 회색 */ }` : ''}
        float crack = vK > 3.5 ? 0. : max(mk.r*(1.-inb), texture2D(tK, uv/12.*.53+.21).r*.5)*smoothstep(90.,20.,dist); as = mix(as, vec3(.028), crack*.8); // 균열
        // 차선: 황색 중앙선, 백색 길가장자리선. 마모와 골재가 비친다
        float wear = smoothstep(.12,.5, mk.b*.7 + av*.9 - crack*.5 + .12) * (.74+.26*mk2.b);
        float ce = vK, y; bool bk = ce > 2.5; if(bk) ce = 0.; float dbl = band(al, .13, .06), one = band(l, 0., .075), dash = one*smoothstep(-.02,.02, 2.5-abs(mod(s,8.)-4.)*1.-.0); y = ce < .5 ? dash : ce < 1.5 ? one : dbl;
        float w = band(al, 3.12, .075); if(l > 0.) w *= mix(1., step(1.6, mod(s,3.2)), mth); float blu = ${REAL && !SOY ? '' : '0.*'}1. > .5 && vK > 2.85 && vK < 4.15 && (l > 0. || vK > 3.5) ? 1. : 0.; vec3 yel = vec3(.62,.36,.045), whi = vec3(.60,.59,.56);
        ${SOY ? 'if(vK > 5.5){ y = 0.; if(vK < 6.5) w = 0.; else { w = max(band(al, 3.12, .075), one); y = band(l, 1.78, .06)*step(1.6, mod(s,3.2)); if(vK < 7.5) { w = max(w, y); y = 0.; } } }' : ''}
        as = mix(as, yel*(.72+av*1.1), y*wear*.94); as = mix(as, mix(whi, vec3(.035,.20,.46), blu)*(.72+av*1.1), w*wear*.92); gRo = mix(.9, .62, max(y,w)*wear); gRo -= .1*wt;
        // 길가 흙·풀 침범
        float cw = min(vR.w, 1.), dz = max(vR.w-1., 0.); float ae = min(al, mix(9., oj, mth)); float ed = 0., vg = 0.; vec3 col = as;
        if(ae > 2.75){ // 길섶 재질은 길섶에서만 읽는다. 화면을 가장 넓게 덮는 아스팔트가 가벼워진다
        ed = ae + (nz.r-.5)*.55 + (texture2D(tN,p*.13).g-.5)*.3; vec3 soil = texture2D(tS, p*.33).rgb*vec3(1.35,1.2,1.); as = mix(as, soil*.62, smoothstep(3.25,3.6,ed)*.55*(1.-cw)); vg = smoothstep(3.56,3.66, ae + (nz.g-.5)*.22*(1.-cw)); col = as;
        if(vg > 0.){ vec3 gv = mix(texture2D(tV, p*1.7).rgb, vec3(.17,.155,.13), .55);
        vec3 g1 = texture2D(tG, p*.37).rgb, g2 = texture2D(tD, p*.29+.3).rgb; vec3 gr = mix(g1*vec3(1.35,1.12,.9), g2*vec3(1.75,1.55,1.05), smoothstep(.36,.62, nz.r*.6+nt.g*.4)); vec3 g3 = texture2D(tG, p*.043).rgb; gr = mix(gr, gr*(.55+g3*2.4), .45); gr *= .78+.5*nt.r; gr = mix(gr, dot(gr, vec3(.42))*uTg.rgb, uTg.w);
        vec3 verge = mix(mix(soil*vec3(1.1,1.12,1.1), gv, .6), gr, smoothstep(3.95,4.75,ed));
        vec3 conc = vec3(.36,.35,.325)*(.75+.5*nz.r)*(.85+.3*mk2.b); // 다리 상판 연석, 배수로
        if(al > 4.3 && al < 5.05){ float mo = abs(mod(s, 2.)-1.); conc *= mix(.62, 1., smoothstep(.0,.022, mo)*.8+.2); conc = mix(conc, conc*vec3(.74,.78,.66), smoothstep(.45,.7, nz.g)*.8); conc *= 1.-.55*dz; conc = mix(conc, soil*.34, smoothstep(.35,.75, dz + (nz.r-.5)*.9)*.85); } // 이음매, 이끼, 바닥에 쌓인 흙
        verge = mix(verge, conc, cw); col = mix(as, verge, vg); if(vK > 3.5 && cw > .5 && al < 4.31){ col = as; vg = 0.; } } }
        gN = vec3(0.,0.,1.); if(dist < 45.){ gN = texture2D(tAn, uv*.5).rgb*2.-1.; gN.xy *= .75*(1.-vg)*smoothstep(45.,8.,dist); } gRo = mix(gRo, 1., vg);
        // 젖은 노면: 바퀴 자국과 낮은 곳에 물이 고인다
        gPud = 0.; if(uWet > .01){ float low = texture2D(tN, uv*vec2(.11,.05)+.13).r*.6 + texture2D(tN, uv*vec2(.31,.17)).g*.4; float pd = smoothstep(.50,.64, low + .10*wt)*(1.-vg); gPud = uWet*mix(.38, 1., pd)*(1.-vg); col *= mix(1., mix(.62,.50,pd), uWet*(1.-vg*.45)); gN.xy *= 1.-.85*pd*uWet; float rk = uRain*(1.-smoothstep(9.,20.,dist)); if(rk > .01) gN.xy += ripple(p)*rk*.16*(.35+pd); }
        if(uSnow > .01){ float n = nz.r*.5 + texture2D(tN,p*.13).g*.35 + nz.b*.15, bank = smoothstep(3.15, 4.1, ae + (n-.5)*1.5)*mix(1., .8, cw), dust = uFall*(1.-.88*clamp(wt,0.,1.))*smoothstep(.34,.62, n + .10*exp(-pow(l/.5,2.)) + .1*smoothstep(2.4,3.2,al)); float sn = max(uSnow*bank*(.72+.5*n), dust*.62); col = mix(col, vec3(.74,.78,.84)*(.93+.1*n), clamp(sn,0.,.96)); gRo = mix(gRo, .95, sn); } // 길섶에 쌓인 눈과 노면의 얇은 눈
        diffuseColor.rgb = col; gVg = vg; }`)
      .replace('#include <opaque_fragment>', `outgoingLight -= totalSpecular*gVg*(1.-gPud); /* 풀밭은 번들거리지 않는다. 옆 땅과 밝기가 이어진다 */ if(gPud > .01){ vec3 Vw = normalize(vAtm*mat3(viewMatrix)), Nw = normalize(mix(vec3(0.,1.,0.), normal*mat3(viewMatrix), .55)); float cv = max(dot(-Vw,Nw),0.); vec3 Rw = reflect(Vw,Nw); Rw.y = abs(Rw.y)+.02; vec3 sk = skyBase(normalize(Rw)); sk = mix(sk*.42, sk, smoothstep(.10,.40,Rw.y)); outgoingLight = mix(outgoingLight, sk, gPud*(.03+.72*pow(1.-cv,4.2))); }
      #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRo;')
      .replace('#include <normal_fragment_maps>', '{ vec3 t = normalize(vT), b = normalize(cross(t, normal)); normal = normalize(normal*max(gN.z,.3) + b*gN.x + t*gN.y); }');
  }, fork ? 'roadFork' : 'road');
}
/* 배수로 단면 [길 중심에서의 거리, 깊이 비율, 법선(바깥, 위), 콘크리트 정도(1을 넘는 만큼 어둡다)] */
const GUT = (() => { const { a, b, wall: w } = DITCH, i = a + w, o = b - w; return [[a, 0, 0, 1, 0], [a, 0, 0, 1, 1], [i, 0, 0, 1, 1], [i, 0, 1, .15, 1.1], [i + .02, 1, 1, .15, 1.75], [i + .02, 1, 0, 1, 1.75], [o - .02, 1, 0, 1, 1.75], [o - .02, 1, -1, .15, 1.75], [o, 0, -1, .15, 1.1], [o, 0, 0, 1, 1], [b, 0, 0, 1, 1], [b, 0, 0, 1, 0]]; })();
/** 배수로 자리: 가드레일·다리·굴다리·갈림목을 피하고, 산 쪽이나 논과 집 앞을 따라 길게 놓는다. 논·집으로 들어가는 자리는 덮는다 */
function planDitches() {
  const f = {}, o = {}, runs = railRuns(), stops = STOPS.map(([u]) => stopAt(u)), w = [0, 0, 0, 0];
  for (const P of [{ n: N, step: STEP, base: 0 }, ...branches.map((b) => ({ n: b.n - 1, step: b.step, base: b.base, b }))]) {
    const D = [new Uint8Array(P.n + 1), new Uint8Array(P.n + 1)]; D.step = P.step; ditches.set(P.base, D);
    for (const k of [0, 1]) { const side = k ? 1 : -1, A = D[k], r = rng(97 + k + Math.round(P.base)); let left = 0, on = true, drive = 30;
      for (let i = 0; i <= P.n; i++) { const s = P.base + Math.min(i * P.step, P.b ? P.b.len - 1 : 1e9); if ((left -= P.step) < 0) { on = r() < .72; left = on ? 90 + r() * 220 : 30 + r() * 90; } if (!on || i < 3 || i > P.n - 3) continue;
        if (onBridge(s, 14) || underRail(s, 16) || halfAt(s) < 3.59 || runs.some(([d, a, b]) => d === side && s > a - 5 && s < b + 5)) continue; frame(s, f); const q = (P.b ? nearMain : nearBranch)(f.x, f.z, o); if (q && Math.abs(q.lat) < 17) continue;
        if (!P.b) { sectionWeights(s, w); if (w[0] > .6 && height(f.x + f.rx * side * 12, f.z + f.rz * side * 12) < f.y + .4) continue; } /* 숲길에서는 물이 내려오는 산 쪽에만 */
        if ((drive -= P.step) < -5) drive = 34 + r() * 60; A[i] = drive < 0 || (side > 0 && !P.b && stops.some((q) => Math.abs(q - s) < 5)) ? 2 : 1; }
      for (let i = 0; i <= P.n;) { if (!A[i]) { i++; continue; } let j = i; while (j <= P.n && A[j]) j++; if ((j - i) * P.step < 24) A.fill(0, i, j); else A[i] = A[j - 1] = 2; i = j; } }
  }
}
export function buildRoad(scene) {
  planDitches(); const mats = [roadMaterial(false), roadMaterial(true)], CH = 60, f = {}, o = {}, group = new THREE.Group();
  for (const P of [{ n: N, step: STEP, base: 0 }, ...branches.map((b) => ({ n: b.n - 1, step: b.step, base: b.base, b }))]) for (let c = 0, len = 0; c < P.n; c += len) {
    const D = ditches.get(P.base), has = (k, i) => D[k][i] > 0 && D[k][i + 1] > 0, gl = has(0, c), gr = has(1, c); /* 덮개와 열린 곳의 경계는 두 줄을 바짝 붙여 수직으로 끊는다 */ const cut = (i) => { for (const A of D) if (A[i] === 2) { if (A[i - 1] === 1) return i - .97; if (A[i + 1] === 1) return i + .97; } return i; }; len = 1; while (len < CH && c + len < P.n && has(0, c + len) === gl && has(1, c + len) === gr) len++;
    const COL = [...(gl ? [[-7.2], [-5.6], ...GUT.map((g) => [-g[0], g, 0]).reverse()] : [[-7.2], [-5.6]]), ...LAT.slice(2, -2).map((l) => [l]), ...(gr ? GUT.map((g) => [g[0], g, 1]) : []), [5.6], [7.2]], W = COL.length;
    const pos = [], nor = [], ar = [], at = [], aj = [], ix = [], rows = len + 1;
    for (let r = 0; r < rows; r++) {
      const s0 = cut(c + r) * P.step, s = P.b ? Math.min(P.base + s0, P.b.end - 1e-3) : s0; frame(s, f); const br = bridgeAt(s), hw = halfAt(s), nar = 3.6 - hw, bike = nar > .01 ? 1 - (hw - 2.1) / 1.5 : 0, ct = bike > .5 ? 3 : centerType(s), un = underRail(s, .5);
      for (let k = 0; k < W; k++) {
        const [L0, G, gs] = COL[k]; let l = L0, a = Math.abs(l), y = stripDrop(a); if (G && D[gs][c + r] === 1) y -= G[1] * DITCH.deep; if (nar > .01) l = Math.sign(l) * (a <= 3.6 ? a * hw / 3.6 : a - nar);
        if (br > .02 && a > 4.31) { l = Math.sign(l) * (4.3 - Math.max(0, nar) + (a - 4.3) * (1 - Math.min(1, br * 4))); y = y * (1 - br) - br * .9; }
        const x = f.x + f.rx * l, z = f.z + f.rz * l, q = (P.b ? nearMain : nearBranch)(x, z, o), near = q && Math.abs(q.lat) < 14, h = P.b && near && a <= 4.3 ? surface(x, z) : f.y + y;
        pos.push(x, h, z); aj.push(P.b ? 1000 + (near ? Math.abs(q.lat) : 99) : near ? q.lat : 99); const sl = a > 4.2 ? .1 * Math.sign(l) : a > .5 ? .018 * Math.sign(l) : 0; const n = G && G[2] ? new THREE.Vector3(f.rx * G[2] * Math.sign(l), G[3], f.rz * G[2] * Math.sign(l)).normalize() : new THREE.Vector3(f.rx * sl - f.tx * f.grade, 1, f.rz * sl - f.tz * f.grade).normalize(); nor.push(n.x, n.y, n.z); ar.push(L0, s0, ct, G ? (D[gs][c + r] === 1 ? G[4] : Math.min(1, G[4])) : br > .3 || un ? 1 : 0); at.push(f.tx, f.grade, f.tz);
      }
      if (r) for (let k = 0; k < W - 1; k++) { const a = (r - 1) * W + k, b = a + W; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 4)); g.setAttribute('aJ', new THREE.Float32BufferAttribute(aj, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeBoundingSphere(); g.computeBoundingBox();
    /* 멀어지면 줄과 칸을 건너뛴다. 노면 표시는 좌표로 그리므로 달라지지 않는다 */ if (len > 7) for (const [st, keep] of [[2, (k) => COL[k][1] || LATF.includes(Math.abs(COL[k][0]))], [4, (k) => !COL[k][1] && LATF.includes(Math.abs(COL[k][0]))]]) { const cs = COL.map((_, k) => k).filter((k) => keep(k) || k === 0 || k === W - 1), ex = []; for (let r = 0; r < len; r += st) { const e = Math.min(len, r + st); for (let q = 0; q < cs.length - 1; q++) { const a = r * W + cs[q], a1 = r * W + cs[q + 1], b = e * W + cs[q], b1 = e * W + cs[q + 1]; ex.push(a, a1, b, a1, b1, b); } } addIndex(g, ex); }
    const m = new THREE.Mesh(g, mats[aj.some((v) => v % 1000 < 50) ? 1 : 0]); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -1.5; m.userData.far = PHONE ? 1600 : 2600; if (g.userData.lv) useLods(m, (c) => { const d = g.boundingBox.distanceToPoint(c.position); return d > 380 ? 2 : d > 110 ? 1 : 0; }); group.add(m);
  }
  scene.add(group); return group;
}

/* 가드레일 구간: 강변 오른쪽 전부, 낙차가 있는 곳 */
let RUNS = null;
export function railRuns() {
  if (RUNS) return RUNS; const runs = [], f = {}, q = {};
  for (const P of [{ base: 0, len: LENGTH }, ...branches]) for (const side of [-1, 1]) {
    let cur = null; const flags = [], D = STEP * 2, cnt = Math.floor(P.len / D), S = (i) => P.base + i * D, other = P.base ? nearMain : nearBranch, cut = (i) => { frame(S(i), f); const o = other(f.x + f.rx * side * 4.8, f.z + f.rz * side * 4.8, q); return !!o && Math.abs(o.lat) < 8; };
    for (let i = 0; i < cnt; i++) { frame(S(i), f); let need = false; if (!onBridge(S(i), 2) && halfAt(S(i)) > 3.55 && !underRail(S(i), 9)) { const h = height(f.x + f.rx * side * 12, f.z + f.rz * side * 12), v = nearRiver(f.x + f.rx * side * 20, f.z + f.rz * side * 20, {}); need = f.y - h > 1.7 || (v && Math.abs(v.d) < 34 && side > 0); } flags.push(need); }
    const n = flags.length, sm = flags.map((_, i) => { if (onBridge(S(i), 2) || cut(i) || underRail(S(i), 9) || halfAt(S(i)) < 3.55) return false; for (let k = -6; k <= 6; k++) if (flags[P.base ? Math.max(0, Math.min(n - 1, i + k)) : (i + k + n) % n]) return true; return false; });
    for (let i = 0; i < n; i++) { if (sm[i] && !cur) cur = [side, S(i)]; if ((!sm[i] || i === n - 1) && cur) { cur.push(S(i)); if (cur[2] - cur[1] > 28) runs.push(cur); cur = null; } }
  }
  return RUNS = runs;
}
const RAIL = 4.72;
export function buildRails(scene, runs, metal) {
  const prof = [[0, .0], [.055, .03], [.06, .08], [.0, .13], [.0, .17], [.06, .22], [.055, .27], [0, .305]], f = {}, posts = [], refl = [];
  for (const [side, a, b] of runs) for (let c = a; c < b; c += 96) {
    const e = Math.min(b, c + 96), n = Math.max(2, Math.ceil((e - c) / 2)), pos = [], ix = [], nor = [], W = prof.length;
    for (let i = 0; i <= n; i++) {
      const s = c + (e - c) * i / n; frame(s, f); const end = Math.min(1, Math.min(s - a, b - s) / 5), y0 = f.y - .12 + .48 * (.35 + .65 * end), out = RAIL + (1 - end) * .5; // 끝단은 낮추고 바깥으로 벌린다
      prof.forEach(([o, h], k) => { const l = side * (out - o); pos.push(f.x + f.rx * l, y0 + h, f.z + f.rz * l); const p = prof[Math.max(0, k - 1)], q = prof[Math.min(W - 1, k + 1)], dn = q[1] - p[1], dy = q[0] - p[0], L = Math.hypot(dn, dy); nor.push(-side * f.rx * dn / L, -dy / L * -1 * -1, -side * f.rz * dn / L); });
      if (i) for (let k = 0; k < W - 1; k++) { const p = (i - 1) * W + k, q = p + W; ix.push(p, q, p + 1, p + 1, q, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, metal); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (const [side, a, b] of runs) { let k = 0; for (let s = a + 1; s < b; s += 4, k++) { frame(s, f); const end = Math.min(1, Math.min(s - a, b - s) / 5), l = side * (RAIL + .09 + (1 - end) * .5); q.setFromAxisAngle(Y, f.yaw); mt.compose(new THREE.Vector3(f.x + f.rx * l, f.y - .5 + .62 * (.5 + .5 * end) - .24, f.z + f.rz * l), q, new THREE.Vector3(1, 1, 1)); posts.push(mt.clone()); if (k % 2 === 0 && end === 1) { mt.compose(new THREE.Vector3(f.x + f.rx * side * (RAIL - .03), f.y + .72, f.z + f.rz * side * (RAIL - .03)), q, new THREE.Vector3(1, 1, 1)); refl.push(mt.clone()); } } }
  return { posts, refl };
}

/* 하천 수면 */
export function buildWater(scene) {
  const pos = [], ar = [], ix = [], K = [-1.25, -1, -.6, 0, .6, 1, 1.25], W = K.length;
  river.forEach((p, i) => { const W1 = p.w + 1, first = streams.some(([a]) => a === i); K.forEach((k) => { const l = k * W1; pos.push(p.x - p.tz * l, p.y, p.z + p.tx * l); ar.push(k * (RIVER_W + 1), p.t); }); if (!first) for (let k = 0; k < W - 1; k++) { const a = (i - 1) * W + k, b = a + W; ix.push(a, a + 1, b, a + 1, b + 1, b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 2)); g.setIndex(ix);
  const u = { uSnow: U.uSnow, tW: { value: T.water_n }, tN: { value: T.noise }, uTime: U.uTime, uSunLight: U.uSunLight, uAmb: U.uAmb }; for (const k of ['uSunDir', 'uSunGlow', 'uHorizon', 'uZenith', 'uFog', 'uGlowAmt']) u[k] = U[k];
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aR; varying vec2 vR; varying vec3 vW; void main(){ vR = aR; vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vR; varying vec3 vW; uniform sampler2D tW, tN; uniform float uTime, uSnow; uniform vec3 uSunLight, uAmb; ${SKY_GLSL}
    void main(){ vec3 rel = vW - cameraPosition; float dist = length(rel); vec3 V = rel/dist; vec2 fl = vec2(vR.x, vR.y);
      float bend = texture2D(tN, fl*.006).r; float sp = 1.15*(1.-pow(abs(vR.x)/12.,2.)*.6); float riff = smoothstep(.52,.66, texture2D(tN, vec2(vR.y*.0045, .3)).r); // 여울
      vec2 a = vec2(fl.x*.16 + bend, fl.y*.085 - uTime*.10*sp), b = vec2(fl.x*.31 - bend, fl.y*.19 - uTime*.17*sp);
      vec3 n1 = texture2D(tW,a).rgb*2.-1., n2 = texture2D(tW,b).rgb*2.-1., n3 = texture2D(tW, b*2.7+vec2(0.,-uTime*.12)).rgb*2.-1.;
      float amp = mix(.09,.27,riff)*(1.-smoothstep(60.,500.,dist)*.6); vec2 nn = (n1.xy*.5+n2.xy*.6+n3.xy*.45)*amp; vec3 N = normalize(vec3(nn.x,1.,nn.y));
      float depth = clamp((11.2-abs(vR.x))/6. ,0.,1.); depth *= .75+.5*texture2D(tN, fl*.013+.6).g; float cosV = max(dot(-V,N),0.); float F = .02+.98*pow(1.-cosV,5.); F = min(F, .85);
      vec3 R = reflect(V,N); R.y = abs(R.y)*.9+.06; vec3 sky = skyBase(normalize(R)); float mount = smoothstep(.34,.12,R.y+nn.x*.3); sky = mix(sky, uAmb*vec3(.10,.15,.07)+uSunLight*vec3(.018,.024,.008), mount*.72); // 산 그림자 반영
      vec3 amb = uAmb*.5 + uSunLight*.28*max(uSunDir.y,.15); vec3 deep = vec3(.030,.082,.070)*amb*1.5, shallow = vec3(.13,.17,.11)*amb; vec3 body = mix(shallow, deep, smoothstep(.1,.9,depth));
      vec3 c = mix(body, sky, F); vec3 H = normalize(uSunDir - V); c += uSunLight*pow(max(dot(N,H),0.), 420.)*3.5*(.3+.7*F);
      float foam = riff*smoothstep(.62,.95, texture2D(tN, vec2(fl.x*.3, fl.y*.09 - uTime*.12)).g + n3.x*.22)*.55; c = mix(c, vec3(.62)*amb*1.2, foam);
      float al = mix(.18,.94, smoothstep(.0,.85,depth)); al = max(al, F); al *= smoothstep(12.4,11.2,abs(vR.x)); al = max(al, foam*smoothstep(12.,10.5,abs(vR.x)));
      if(uSnow > .01){ float ie = abs(vR.x) + (texture2D(tN, fl*.05).r-.5)*5. + (texture2D(tN, fl*.21).g-.5)*1.6, ice = smoothstep(7.4,8.0,ie)*smoothstep(12.4,11.4,abs(vR.x)); vec3 ic = mix(vec3(.34,.42,.45), vec3(.70,.75,.80), smoothstep(.42,.62, texture2D(tN, fl*.09+.2).r + .06*(ie-8.)))*(amb*.9+uSunLight*.10*max(uSunDir.y,.1)); ic = mix(ic, sky, F*.5); c = mix(c, ic, ice*uSnow); al = mix(al, .97, ice*uSnow); } // 물가 살얼음
      gl_FragColor = vec4(applyFog(c, cameraPosition, rel), al); }` });
  const w = new THREE.Mesh(g, m); w.renderOrder = 4; w.frustumCulled = false; scene.add(w); return w;
}
