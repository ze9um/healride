// 전봇대, 표지판, 버스정류장, 농가, 비닐하우스, 돌담, 다리 구조물
import * as THREE from 'three';
import { addLevel, useLods } from '../render/lod.js';
import { curvature, LENGTH, N, STEP, CURV, frame, point, height, ground, mask, paddyAt, nearRiver, onBridge, bridges, sectionWeights, river, RIVER_W, roadY } from './route.js';
import { branches, nearBranch, nearMain } from './route.js';
import { hook, U } from '../render/atmosphere.js';
import { buildRails, railRuns } from './road.js';
import { T } from '../core/assets.js';
import { rng, clamp, lerp, snoise } from '../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), FONT = 'Pretendard Variable, Pretendard, "Noto Sans KR", sans-serif';
const RGB = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
class Bag { // 정점색 병합 버퍼, 256 m 구역별로 나눠 컬링한다
  constructor() { this.bins = new Map(); this.m = new THREE.Matrix4(); }
  bin(x, z) { const k = Math.floor(x / 256) + ',' + Math.floor(z / 256); let b = this.bins.get(k); if (!b) this.bins.set(k, b = { p: [], n: [], c: [], i: [] }); return b; }
  add(geo, m, col) { const e = m.elements, b = this.bin(e[12], e[14]), o = b.p.length / 3, P = geo.attributes.position, Nn = geo.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m), v = V(0, 0, 0); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z); b.c.push(...col); } if (geo.index) for (const i of geo.index.array) b.i.push(o + i); else for (let i = 0; i < P.count; i++) b.i.push(o + i); }
  build(scene, mat) { for (const b of this.bins.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); if (b.i.length > 3000) { addLevel(g, .14); addLevel(g, .4); } const m = new THREE.Mesh(g, mat); if (g.userData.lv) useLods(m, (c) => { const d = g.boundingBox.distanceToPoint(c.position); return d > 300 ? 2 : d > 130 ? 1 : 0; }); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -4; scene.add(m); } }
}
/** 지역 좌표계에서 부품을 쌓는 도우미: +x 오른쪽, -z 앞 */
class Local {
  constructor(bag, x, y, z, yaw) { this.bag = bag; this.base = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), V(1, 1, 1)); }
  put(geo, col, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, bag = this.bag) { const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)); bag.add(geo, m.premultiply(this.base), typeof col === 'string' ? RGB(col) : col); }
  box(col, x, y, z, w, h, d, rx, ry, rz, bag) { this.put(BOX, col, x, y, z, rx, ry, rz, w, h, d, bag); }
  cyl(col, x, y, z, r, h, rx, ry, rz, bag) { this.put(CYL, col, x, y, z, rx, ry, rz, r, h, r, bag); }
  obj(o, x, y, z, ry = 0) { o.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), V(1, 1, 1)).premultiply(this.base)); return o; }
}
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 12), CONE = new THREE.CylinderGeometry(.62, 1, 1, 14);

export function weathered(extra = {}) {
  return hook(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...extra }), (sh) => { sh.uniforms.tN = { value: T.noise }; sh.uniforms.uSnow = U.uSnow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw, vNw2;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vPw = (modelMatrix*${'vec4(position,1.)'}).xyz; vNw2 = normal;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw, vNw2; uniform sampler2D tN; uniform float uSnow;').replace('#include <color_fragment>', `#include <color_fragment>\n { vec3 w = abs(vNw2); vec2 q = w.y > .6 ? vPw.xz : (w.x > w.z ? vPw.zy : vPw.xy); float a = texture2D(tN, q*.23).r, b = texture2D(tN, q*1.1).g, st = texture2D(tN, vec2((vPw.x+vPw.z)*.55, vPw.y*.05)).g; diffuseColor.rgb *= .72 + .42*a + .22*(b-.5); if(w.y < .6) diffuseColor.rgb *= 1. - .34*smoothstep(.5,.75,st); if(uSnow > .01) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76,.80,.86), smoothstep(.55,.8,vNw2.y)*smoothstep(.72-uSnow*.62,.90-uSnow*.55, a*.6+b*.25+.15)); }`); }, 'prop');
}
export function metalMat(atm, o) { const m = hook(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: .75, ...o }), null, 'metal' + (o.vertexColors ? 'v' : '')); atm.envUsers.push(m); return m; }

/* ---------- 캔버스 그림 ---------- */
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, w, h); const r = rng(w + h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(60,55,45,${r() * .05})`; const y = r() * h; g.fillRect(r() * w, y, 1 + r() * 2, r() * h * .3); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const F = (px, w = 700) => `${w} ${px}px ${FONT}`;
function arrow(g, x, y, s, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .55, -s * .35); g.lineTo(s * .19, -s * .35); g.lineTo(s * .19, s); g.lineTo(-s * .19, s); g.lineTo(-s * .19, -s * .35); g.lineTo(-s * .55, -s * .35); g.closePath(); g.fill(); g.restore(); }
const direction = (rows, no) => canvasTex(768, 416, (g, w, h) => { g.fillStyle = '#f2f3ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#0d6b46'; rr(g, 9, 9, w - 18, h - 18, 20); g.fill(); g.fillStyle = '#f2f3ee'; rows.forEach(([ko, en, km, a], i) => { const y = 112 + i * 192; arrow(g, 82, y, 50, a); g.textAlign = 'left'; g.font = F(80); g.fillText(ko, 168, y - 18); g.font = F(34, 500); g.fillText(en, 170, y + 48); g.textAlign = 'right'; g.font = F(66, 600); g.fillText(km, 722, y - 14); }); g.fillStyle = 'rgba(242,243,238,.55)'; g.fillRect(40, h / 2 - 2, w - 80, 3); g.fillStyle = '#f0c419'; rr(g, 452, 64, 84, 60, 8); g.fill(); g.fillStyle = '#15233f'; g.textAlign = 'center'; g.font = F(38, 800); g.fillText(no, 494, 96); });
const forkPlate = (t) => canvasTex(512, 156, (g, w, h) => { g.fillStyle = '#f2f3ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b4f9c'; rr(g, 7, 7, w - 14, h - 14, 16); g.fill(); g.fillStyle = '#f2f3ee'; g.font = F(82); g.textAlign = 'center'; g.fillText(t, 224, 82); arrow(g, 446, 78, 34, Math.PI / 4); });
const speed = (n) => canvasTex(256, 256, (g) => { g.fillStyle = '#c8202a'; g.beginPath(); g.arc(128, 128, 127, 0, 7); g.fill(); g.fillStyle = '#f3f2ec'; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.fill(); g.fillStyle = '#17181a'; g.font = F(118, 800); g.fillText(n, 128, 134); });
const curveSign = (dir) => canvasTex(256, 228, (g) => { const tri = (k, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(128, 6 + k * 1.9); g.lineTo(250 - k * 1.65, 220 - k); g.lineTo(6 + k * 1.65, 220 - k); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = c; g.stroke(); g.fill(); }; tri(4, '#c8202a'); tri(22, '#f2bf1c'); g.save(); if (dir < 0) { g.translate(256, 0); g.scale(-1, 1); } g.strokeStyle = '#17181a'; g.lineWidth = 17; g.lineCap = 'butt'; g.beginPath(); g.moveTo(108, 198); g.lineTo(108, 160); g.quadraticCurveTo(108, 126, 138, 110); g.stroke(); g.fillStyle = '#17181a'; g.beginPath(); g.moveTo(164, 94); g.lineTo(126, 92); g.lineTo(147, 128); g.fill(); g.restore(); });
const chevron = (dir) => canvasTex(192, 224, (g, w, h) => { g.fillStyle = '#f0bd1b'; g.fillRect(0, 0, w, h); g.fillStyle = '#17181a'; g.save(); if (dir < 0) { g.translate(w, 0); g.scale(-1, 1); } g.beginPath(); g.moveTo(40, 18); g.lineTo(96, 18); g.lineTo(158, 112); g.lineTo(96, 206); g.lineTo(40, 206); g.lineTo(100, 112); g.closePath(); g.fill(); g.restore(); });
const busSign = (name) => canvasTex(256, 384, (g, w, h) => { g.fillStyle = '#eef0ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c5aa6'; g.fillRect(0, 0, w, 196); g.fillStyle = '#f2f4f0'; rr(g, 66, 34, 124, 118, 16); g.fill(); g.fillStyle = '#1c5aa6'; rr(g, 80, 52, 96, 46, 6); g.fill(); g.beginPath(); g.arc(92, 126, 10, 0, 7); g.arc(164, 126, 10, 0, 7); g.fill(); g.fillStyle = '#20262e'; g.font = F(50, 700); g.fillText(name, 128, 244); g.font = F(27, 500); g.fillStyle = '#4c5661'; g.fillText('버스정류장', 128, 290); g.fillText('731   731-1', 128, 338); });
const shelterBand = (name) => canvasTex(1024, 96, (g, w, h) => { g.fillStyle = '#2f5d50'; g.fillRect(0, 0, w, h); g.fillStyle = '#f1f2ec'; g.font = F(54, 700); g.fillText(name, w / 2, h / 2 + 3); });
const timetable = () => canvasTex(256, 360, (g, w, h) => { g.fillStyle = '#eceae0'; g.fillRect(0, 0, w, h); g.fillStyle = '#254f8f'; g.fillRect(0, 0, w, 52); g.fillStyle = '#fff'; g.font = F(26); g.fillText('버스 시간표', w / 2, 28); g.fillStyle = '#333'; g.font = F(20, 500); ['06:40', '08:10', '10:25', '12:50', '15:05', '17:30', '19:20'].forEach((t, i) => { g.fillText(t, 74, 84 + i * 38); g.fillText('읍내', 184, 84 + i * 38); g.fillStyle = '#b9b6a8'; g.fillRect(16, 103 + i * 38, w - 32, 1); g.fillStyle = '#333'; }); });
const stoneText = (t) => canvasTex(512, 640, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#22221f'; g.font = F(190, 800); [...t].forEach((c, i) => g.fillText(c, w / 2, 150 + i * 220)); });

/* ---------- 배치 ---------- */
const NB = {};
export class Props {
  constructor(scene, atm) {
    this.scene = scene; this.bag = new Bag(); this.gbag = new Bag(); this.foot = []; const r = this.r = rng(4242); this.atm = atm; this.f = {};
    this.mat = weathered(); this.metal = metalMat(atm, { color: 0xc2c4c0, roughness: .6, metalness: .18 }); this.glass = metalMat(atm, { vertexColors: true, roughness: .14, metalness: .25 });
    this.signGeo = new THREE.PlaneGeometry(1, 1);
    this.runs = railRuns(); const { posts, refl } = buildRails(scene, this.runs, this.metal);
    this.inst(new THREE.CylinderGeometry(.055, .055, 1.15, 8), this.metal, posts, 60); { const g = new THREE.BoxGeometry(.05, .09, .07); this.inst(g, this.lamp('#ffb03a'), refl, 60); }
    this.bridges(); this.houses(); this.greenhouses(); this.busStops(); this.stoneWalls(); this.poles(); this.signs(); this.riverRocks(); this.ford();
    this.bag.build(scene, this.mat); this.gbag.build(scene, this.glass);
  }
  lamp(c) { return hook(new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: .16 }), null, 'lamp'); }
  /* 맞은편 길 위도 빈자리가 아니다. side: 샛길을 꾸미는 중 */
  side = false; clear = (x, z, r) => { const o = (this.side ? nearMain : nearBranch)(x, z, NB); if (o && Math.abs(o.lat) < 4.4 + r) return true; for (const f of this.foot) { const dx = f[0] - x, dz = f[1] - z, q = f[2] + r; if (dx * dx + dz * dz < q * q) return true; } return false; };
  inst(geo, mat, mats, chunk = 200) { for (let i = 0; i < mats.length; i += chunk) { const s = mats.slice(i, i + chunk), m = new THREE.InstancedMesh(geo, mat, s.length); s.forEach((x, k) => m.setMatrixAt(k, x)); m.computeBoundingSphere(); if (geo.userData.lv) useLods(m, (c) => (c.position.distanceTo(m.boundingSphere.center) - m.boundingSphere.radius > 45 ? 1 : 0), 1); m.castShadow = m.receiveShadow = true; this.scene.add(m); } }
  /** 거리 한계를 정한다. 그 거리에서는 돌이나 표지판이 1~2픽셀이라 사라져도 티가 나지 않는다 */
  seal() { this.far = []; this.last = V(1e9, 0, 0); this.scene.traverse((m) => { if (!m.isMesh || !m.frustumCulled) return; const inst = m.isInstancedMesh, sign = m.geometry === this.signGeo; if (!inst && !sign && m.material !== this.mat && m.material !== this.glass) return; m.updateMatrixWorld(); const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = (inst ? m.boundingSphere : g.boundingSphere).clone().applyMatrix4(m.matrixWorld); this.far.push({ m, s, d: (inst ? 380 : sign ? 600 : 1500) + s.radius }); }); }
  cull(p) { if (this.last.distanceToSquared(p) < 36) return; this.last.copy(p); for (const { m, s, d } of this.far) m.visible = s.center.distanceToSquared(p) < d * d; }
  signMesh(tex, w, h, cut = 0) { const m = new THREE.Mesh(this.signGeo, hook(new THREE.MeshLambertMaterial({ map: tex, alphaTest: cut, alphaToCoverage: cut > 0 }), null, 'sign' + cut)); m.scale.set(w, h, 1); m.updateMatrix(); m.matrixAutoUpdate = true; m.castShadow = false; m.receiveShadow = true; return m; }
  /** 도로 위 s, 횡거리 lat 위치의 지역 좌표계. face: 주행자를 바라보는 방향(+1: 진행 차로용) */
  at(s, lat, face = 1) { const p = point(s, lat), y = ground(p.x, p.z), L = new Local(this.bag, p.x, y, p.z, p.yaw + (face < 0 ? Math.PI : 0)); L.x = p.x; L.y = y; L.z = p.z; return L; }
  hang(L, mesh, x, y, z) { const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), mesh.scale).premultiply(L.base); m.decompose(mesh.position, mesh.quaternion, mesh.scale); this.scene.add(mesh); }

  bridges() {
    for (const [a, b] of bridges) for (const side of [-1, 1]) { // 난간, 상판 측면, 교각
      const f = this.f, n = Math.ceil((b - a + 6) / 2); let pv = null;
      for (let i = 0; i <= n; i++) { const s = a - 3 + (b - a + 6) * i / n; frame(s, f); const L = new Local(this.bag, f.x, f.y, f.z, f.yaw); L.box('#8f8c82', side * 4.42, .02, 0, .3, .42, 2.12); L.box('#7d7a71', side * 4.46, -.55, 0, .22, .95, 2.12); L.box('#c3c8c6', side * 4.42, .62, 0, .09, .8, .09, 0, 0, 0); for (const h of [.42, .7, 1.0]) L.box('#cdd2d0', side * 4.42, h, 0, .06, h > .9 ? .09 : .045, 2.1, f.grade); if (side > 0) { L.box('#77746b', 0, -.72, 0, 8.7, .5, 2.12); if (i % 7 === 3 && i > 2 && i < n - 2) { const h = height(f.x, f.z), d = f.y - h + 1.5; L.box('#838076', 0, -1.2, 0, 7.6, .6, 1.3); for (const x of [-2.4, 2.4]) L.cyl('#87847a', x, -1.2 - d / 2, 0, .55, d); } } }
      for (const s of [a - 3.6, b + 3.6]) { frame(s, f); new Local(this.bag, f.x, f.y, f.z, f.yaw).box('#96938a', side * 4.45, .3, 0, .46, 1.5, .5); }
      const s0 = side > 0 ? a - 5 : b + 5, L = this.at(s0, side * 5.1, side); L.box('#8b8f92', 0, .75, 0, .07, 1.5, .07); const m = this.signMesh(canvasTex(384, 128, (g, w, h) => { g.fillStyle = '#23604a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0f1ec'; g.font = F(66); g.fillText(a < 4000 ? '물안교' : '솔내교', w / 2, h / 2 + 4); }), .95, .32); this.hang(L, m, 0, 1.4, .05);
    }
  }
  house(x, z, yaw, k) {
    const r = this.r, y = Math.max(height(x, z), ...[-6, 6].flatMap((a) => [-5, 5].map((b) => height(x + a, z + b)))) + .12, L = new Local(this.bag, x, y, z, yaw), w = 10.5 + r() * 2.5, d = 6.6, h = 2.7; this.foot.push([x, z, 8.5]);
    const wall = ['#e4dfd0', '#d9d2bf', '#e9e6dc', '#cfd3cb', '#dcc9ab'][k % 5], roof = ['#2c5f94', '#a34b2f', '#5a6067', '#2f6b5b', '#7b3a30', '#3f6fa3'][k % 6], low = ['#8f5a45', '#8d8a80', '#9c6a50'][k % 3];
    L.box('#8e8b82', 0, -.9, 0, w + .7, 1.9, d + .7); L.box(wall, 0, h / 2, 0, w, h, d); L.box(low, 0, .42, 0, w + .05, .85, d + .05);
    const pitch = .42, ov = .75, sl = (d / 2 + ov) / Math.cos(pitch), rise = (d / 2) * Math.tan(pitch); // 박공 지붕 + 골강판 주름
    for (const s of [-1, 1]) { const cy = h + rise - (d / 2 + ov) / 2 * Math.tan(pitch) + .07, cz = s * (d / 2 + ov) / 2; L.box(roof, 0, cy, cz, w + 1.3, .09, sl, s * pitch); const n = Math.floor((w + 1.2) / .42); for (let i = 0; i <= n; i++) L.box(roof, -(w + 1.2) / 2 + i * (w + 1.2) / n, cy + .06, cz, .07, .07, sl, s * pitch); L.box('#d6d3c8', 0, h - .13, s * (d / 2 + ov - .06), w + 1.3, .14, .1); }
    L.box(roof, 0, h + rise + .15, 0, w + 1.36, .14, .42);
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -d / 2, 0, 0, d / 2, 0, rise, 0], 3)); tri.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3)); L.put(tri, wall, w / 2, h, 0); L.put(tri, wall, -w / 2, h, 0, 0, Math.PI, 0);
    const win = (cx, cy, ww, hh, side) => { const Z = side * (d / 2 + .03); L.box('#c9ccca', cx, cy, Z, ww + .16, hh + .16, .08); L.box([.035, .045, .055], cx, cy, Z + side * .03, ww, hh, .05, 0, 0, 0, this.gbag); L.box('#c9ccca', cx, cy, Z + side * .06, .06, hh, .04); L.box('#a7a59c', cx, cy - hh / 2 - .1, Z + side * .06, ww + .3, .08, .2); };
    for (const s of [1, -1]) { win(-w * .3, 1.55, 1.9, 1.2, s); win(w * .33, 1.55, 1.5, 1.1, s); } win(w * .02, 1.22, 2.5, 2.0, 1); L.box('#a9a79e', w * .02, .12, d / 2 + .8, 4.2, .3, 1.5); L.box(roof, w * .02, 2.62, d / 2 + 1.15, 4.4, .07, 2.3, .1); for (const q of [-2, 2]) L.cyl('#b9bcba', w * .02 + q, 1.3, d / 2 + 2.05, .04, 2.6);
    L.box('#d7d6cf', -w / 2 - .25, .9, d * .2, .32, .7, .85); L.cyl('#9c9f9f', w * .2, h + rise + .5, -.8, .09, 1.3); // 실외기, 굴뚝
    const jars = 4 + (r() * 5 | 0); for (let i = 0; i < jars; i++) { const s = .22 + r() * .17; L.put(JAR, i % 3 ? '#43281a' : '#5a3724', -w / 2 - 2.2 + (i % 3) * .7, s * 1.0 - .02, -d / 2 + 1 + Math.floor(i / 3) * .72, 0, 0, 0, s, s, s); } L.box('#8a877e', -w / 2 - 1.5, -.12, -d / 2 + 1.7, 2.6, .36, 2.6);
    // 창고
    L.box('#a8a497', w / 2 + 3, 1.05, -1, 3.4, 2.1, 4.2); L.box(k % 2 ? '#6e7478' : '#8a4a34', w / 2 + 3, 2.25, -1, 4, .08, 4.9, .1); L.box('#5e4b38', w / 2 + 3, .95, 1.12, 1.5, 1.8, .06);
    // 마당 담: 시멘트 블록, 도로 쪽 출입구
    const X = w / 2 + 6.5, Z = d / 2 + 6.5; for (const [cx, cz, lw, ld] of [[-X, 0, .18, Z * 2], [X, 0, .18, Z * 2], [-X / 2 - 1.2, Z, X - 2.4, .18], [X / 2 + 1.2, Z, X - 2.4, .18]]) { const n = Math.ceil(Math.max(lw, ld) / 2.4); for (let i = 0; i < n; i++) { const t = (i + .5) / n - .5, px = cx + (lw > ld ? t * lw : 0), pz = cz + (ld > lw ? t * ld : 0), q = V(px, 0, pz).applyMatrix4(L.base), g = height(q.x, q.z) - y; if (mask.road < 7) continue; L.box('#aaa698', px, g + .3, pz, lw > ld ? lw / n + .02 : .16, 1.5, ld > lw ? ld / n + .02 : .16); L.box('#8f8c80', px, g + 1.08, pz, lw > ld ? lw / n + .02 : .26, .09, ld > lw ? ld / n + .02 : .26); } }
  }
  houses() {
    const r = this.r, w = [0, 0, 0, 0], ok = (x, z, R) => { for (let a = 0; a < 6.28; a += .52) for (const q of [R, R * .5]) { const X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; height(X, Z); if (mask.paddy > .1 || mask.gravel > .05 || mask.forest > .5 || mask.road < 9.5 || mask.river < 22) return false; } return true; }; let k = 0; this.housePos = [];
    for (let s = LENGTH * .3; s < LENGTH * .995; s += 9) { sectionWeights(s, w); const vil = w[3] > .7, val = w[1] > .7; if (!vil && !(val && r() < .2)) continue; for (const side of [1, -1]) { const lat = side * (19 + r() * 24), p = point(s, lat), R = 13; if (this.foot.some((f) => Math.hypot(f[0] - p.x, f[1] - p.z) < (vil ? 27 : 90)) || !ok(p.x, p.z, R)) continue; this.house(p.x, p.z, p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (r() - .5) * .3, k++); this.foot[this.foot.length - 1][2] = 13.5; this.housePos.push([s, side]); } }
  }
  greenhouses() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); const cap = new THREE.CircleGeometry(1, 20, 0, Math.PI); let n = 0; const w = [0, 0, 0, 0], r = this.r;
    for (let s = LENGTH * .27; s < LENGTH * .99 && n < 16; s += 8) { sectionWeights(s, w); if (w[1] + w[3] < .8) continue; for (const side of [-1, 1]) { const p = point(s, side * (44 + r() * 50)), pd = paddyAt(p.x, p.z, {}); if (!pd || this.clear(p.x, p.z, 30)) continue; const c = V(p.x, pd.h, p.z), yaw = -.42 + Math.PI / 2; let good = true; for (const q of [-16, 0, 16]) { const e = paddyAt(p.x + Math.sin(yaw) * q, p.z + Math.cos(yaw) * q, {}); if (!e || Math.abs(e.h - pd.h) > .05) good = false; } if (!good || pd.edge < 5) continue; const L = new Local(this.bag, c.x, c.y - .1, c.z, yaw), hw = 3.1; this.foot.push([c.x, c.z, 17]); for (const o of [0]) { L.put(g, '#eef1ee', o, .35, 0, 0, 0, 0, hw, 2.6, 34); for (const e of [-1, 1]) { L.put(cap, '#e2e6e2', o, .35, e * 17, 0, e > 0 ? 0 : Math.PI, 0, hw, 2.6, 1); L.box('#8c9695', o, 1.1, e * 17.04, 1.3, 2, .06); } for (let i = 0; i <= 17; i++) L.put(ARC, '#8f9a9a', o, .35, -17 + i * 2, 0, 0, 0, hw * 1.005, 2.62, 1); L.box('#3e4a42', o - hw, .35, 0, .1, .7, 34); L.box('#3e4a42', o + hw, .35, 0, .1, .7, 34); } n++; break; } }
  }
  busStops() {
    this.stops = []; for (const [u, name] of [[.79, '솔재마을'], [.93, '느티나무골'], [.36, '들말']]) {
      let s = u * LENGTH; for (let t = 0; t < 40 && (Math.abs(CURV[Math.round(s / STEP) % N]) > .006 || onBridge(s, 20)); t++) s += 6; const L = this.at(s, 7.3), y = roadY(s) - .06 - L.y, b = y; this.stops.push(s); this.foot.push([L.x, L.z, 4.4]);
      L.box('#9a978d', -.1, b - .55, 0, 3.4, 1.1, 5.6); // 콘크리트 승강장
      for (const z of [-1.9, 1.9]) for (const x of [-.55, 1.15]) L.box('#4b5358', x, b + 1.2, z, .09, 2.4, .09); L.box('#394a44', .3, b + 2.48, 0, 2.5, .1, 4.5, 0, 0, -.05); L.box('#59655f', .3, b + 2.4, 0, 2.4, .06, 4.3, 0, 0, -.05);
      for (const z of [-1.28, 0, 1.28]) L.box([.10, .13, .13], 1.15, b + 1.28, z, .03, 1.75, 1.2, 0, 0, 0, this.gbag); L.box([.10, .13, .13], .3, b + 1.28, -1.9, 1.5, 1.75, .03, 0, 0, 0, this.gbag); L.box('#5c666a', 1.15, b + .36, 0, .07, .08, 3.8); L.box('#5c666a', 1.15, b + 2.2, 0, .07, .08, 3.8);
      for (let i = 0; i < 4; i++) L.box('#8a5f3a', .62 + i * .12, b + .47, 0, .1, .045, 3.1); for (const z of [-1.3, 1.3]) L.box('#4b5358', .8, b + .22, z, .4, .45, .07);
      const band = this.signMesh(shelterBand(name), 4.3, .34); const m = new THREE.Matrix4().compose(V(-.96, b + 2.52, 0), new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2), band.scale).premultiply(L.base); m.decompose(band.position, band.quaternion, band.scale); this.scene.add(band); L.box('#394a44', -.9, b + 2.52, 0, .08, .38, 4.4);
      this.hang(L, this.signMesh(timetable(), .5, .7), .55, b + 1.45, -1.86); L.cyl('#7b8488', -1.25, b + 1.35, 2.75, .035, 2.7); this.hang(L, this.signMesh(busSign(name), .5, .75), -1.25, b + 2.25, 2.8); L.box('#7b8488', -1.25, b + 2.25, 2.77, .52, .77, .02);
    }
  }
  stoneWalls() {
    const r = this.r, stone = new THREE.IcosahedronGeometry(1, 1), P = stone.attributes.position, seen = new Map(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join(); if (!seen.has(k)) seen.set(k, .8 + r() * .36); const q = seen.get(k); P.setXYZ(i, P.getX(i) * q, P.getY(i) * q, P.getZ(i) * q); } stone.computeVertexNormals(); stone.setIndex(Array.from({ length: P.count }, (_, i) => i)); addLevel(stone, 1.02, false);
    const mat = hook(new THREE.MeshLambertMaterial({ map: T.rock, color: 0xffffff }), (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = position.xy*.22 + instanceMatrix[3].xz*.37;').replace('#include <common>', '#include <common>\n varying float vSh;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSh = fract(instanceMatrix[3].x*3.7+instanceMatrix[3].z*5.1);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying float vSh;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = diffuseColor.rgb*vec3(2.0,1.85,1.6)*(.65+.75*vSh);'); }, 'stone');
    const w = [0, 0, 0, 0], q = new THREE.Quaternion(), e = new THREE.Euler(); let n = 0; this.walls = [];
    for (let s = LENGTH * .262; s < LENGTH * .995; s += 6) { sectionWeights(s, w); const side = Math.floor(s / 130) % 2 ? 1 : -1; if ((w[1] < .6 && w[3] < .6) || onBridge(s, 40) || (Math.floor(s / 6) % 34) !== 3) continue; const len = 34 + r() * 26, lat = side * 6.7; let bad = false; for (let t = 0; t < len; t += 3) { const p = point(s + t, lat); if (this.clear(p.x, p.z, 1) || onBridge(s + t, 8) || this.runs.some(([sd, a, b]) => sd === side && s + t > a - 3 && s + t < b + 3)) bad = true; } if (bad) continue;
      const list = []; for (let row = 0; row < 4; row++) for (let t = (row % 2) * .19; t < len; t += .36 + r() * .06) { const end = Math.min(t, len - t); if (row > end * 1.6) continue; const p = point(s + t, lat + (r() - .5) * .07), y = ground(p.x, p.z); e.set(r() * .5, p.yaw + (r() - .5) * .7, r() * .5); q.setFromEuler(e); const k = .19 + r() * .06; list.push(new THREE.Matrix4().compose(V(p.x, y + .1 + row * .235, p.z), q, V(k * .95, k * .74, k * 1.15))); }
      this.inst(stone, mat, list, 260); this.walls.push([s, len, side]); for (let t = 0; t < len; t += 2) { const p = point(s + t, lat); this.foot.push([p.x, p.z, .6]); } if (++n > 13) break; }
    this.stone = stone; this.stoneMat = mat;
  }
  poles() {
    const w = [0, 0, 0, 0], r = this.r, wires = [], tops = []; let prev = null;
    for (let s = LENGTH * .235; s < LENGTH * 1.01; s += 43) { sectionWeights(s, w); let lat = -7.6, p = point(s, lat); if (onBridge(s, 9)) { lat = -9.5; p = point(s, lat); const v = nearRiver(p.x, p.z, {}); if (v && Math.abs(v.d) < 13) { continue; } } for (let t = 0; t < 5 && this.clear(p.x, p.z, .4); t++) { s += 3; p = point(s, lat); }
      const y = ground(p.x, p.z), L = new Local(this.bag, p.x, y, p.z, p.yaw), H = 10.5; this.foot.push([p.x, p.z, 1.6]);
      L.put(CONE, '#9b988f', 0, H / 2 - .5, 0, 0, 0, 0, .19, H + 1, .19); for (let i = 0; i < 6; i++) L.cyl(i % 2 ? '#1d1d1b' : '#d6a516', 0, .75 + i * .3, 0, .187 - i * .001, .3); // 하단 황흑 보호대
      L.box('#7d8385', 0, H - .9, 0, 2.3, .1, .1); L.box('#7d8385', 0, H - 2.1, 0, 1.5, .08, .08); for (const x of [-1.05, 0, 1.05]) { L.cyl('#cfd3d2', x, H - .72, 0, .05, .26); L.cyl('#6c3b25', x, H - .62, 0, .075, .05); }
      if (r() < .33) { L.cyl('#8d9496', .42, H - 3.1, 0, .27, .85); L.cyl('#767d7f', .42, H - 2.64, 0, .29, .06); L.cyl('#6c3b25', .42, H - 2.48, .1, .04, .3); } if (r() < .4) L.box('#c4c6c2', .02, 1.75 + 1.4, .22, .32, .44, .16); L.cyl('#474a4b', -.16, 2.4, .12, .035, 5);
      const top = [[-1.05, H - .58], [0, H - .58], [1.05, H - .58], [-.7, H - 2.05], [.7, H - 2.05], [0, H - 4.0]].map(([x, h]) => V(x, h, 0).applyMatrix4(L.base)); if (prev && s - prev.s < 100) for (let i = 0; i < 6; i++) { const a = prev.top[i], b = top[i], sag = (i === 5 ? .9 : .62) * a.distanceTo(b) / 43; let q = a; for (let k = 1; k <= 14; k++) { const t = k / 14, c = a.clone().lerp(b, t); c.y -= sag * 4 * t * (1 - t); wires.push(q.x, q.y, q.z, c.x, c.y, c.z); q = c; } }
      prev = { s, top }; tops.push(s); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const m = hook(new THREE.LineBasicMaterial({ color: 0x1b1c1e, transparent: true, opacity: .62 }), null, 'wire'); const l = new THREE.LineSegments(g, m); this.scene.add(l);
  }
  /* 샛길: 갈림목의 시선유도표지, 굽은 길 표지, 길가 돌담 */
  fork(one, cs, ch, sp3) {
    for (const b of branches) {
      let g = b.base; while (g < b.base + 140) { const p = point(g, 0), m = nearMain(p.x, p.z, NB); if (m && m.lat > 10.4) break; g += 1; } this.side = true;
      const p = point(g, -5.2), L = new Local(this.bag, p.x, ground(p.x, p.z), p.z, p.yaw + .1); L.x = p.x; L.z = p.z; this.foot.push([p.x, p.z, 1.2]); L.cyl('#9aa1a4', 0, .9, 0, .045, 2.4); L.box('#8d9497', 0, 1.75, -.03, 1.46, .42, .03); this.hang(L, this.signMesh(forkPlate(b.name), 1.5, .46), 0, 1.75, .0); // 갈림목 이름판
      const seen = []; for (let s = b.base + 120; s < b.end - 90; s += 4) { const c = curvature(s); if (Math.abs(c) < .0085) continue; const d = Math.sign(c), q = seen[seen.length - 1]; if (!q || s - q[1] > 40 || q[2] !== d) seen.push([s, s, d]); else q[1] = s; }
      for (const [a, e, d] of seen) { if (e - a < 14) continue; one(a - 50, 5.4, 1, cs[d > 0 ? 0 : 1], .95, .85, 2.3, .5); for (let s = a - 4; s < e + 8; s += 13) one(s, -d * (this.runs.some(([q, x, y]) => q === -d && s > x - 2 && s < y + 2) ? 5.3 : 5), 1, ch[d > 0 ? 0 : 1], .42, .5, 1.25, 0); }
      one(b.base + 150, 5.35, 1, sp3, .72, .72, 2.35, .5);
    }
    this.side = false;
  }
  signs() {
    const post = (L, x, h, y0 = 0) => L.cyl('#9aa1a4', x, h / 2 + y0 - .3, 0, .038, h + .6), cs = [curveSign(1), curveSign(-1)], ch = [chevron(1), chevron(-1)], sp = speed('50'), sp3 = speed('30');
    const railAt = (s, side) => this.runs.some(([q, a, b]) => q === side && s > a - 2 && s < b + 2);
    for (const [u, rows, no] of [[.255, [['들말', 'Deulmal', '1 km', 0], ['솔재', 'Soljae', '4 km', 0]], '731'], [.48, [['물안리', 'Muranni', '2 km', 0], ['솔재', 'Soljae', '3 km', 0]], '731'], [.772, [['솔재마을', 'Soljae', '1 km', 0], ['읍내', 'Eumnae', '12 km', Math.PI / 2]], '731'], [.955, [['솔고개', 'Solgogae', '1 km', 0], ['들말', 'Deulmal', '3 km', 0]], '731'], [.12, [['솔고개', 'Solgogae', '0.6 km', 0], ['들말', 'Deulmal', '2 km', 0]], '731'], ...branches.map((b, i) => [(b.s0 - 95) / LENGTH, [[i ? '솔고개' : '들말', i ? 'Solgogae' : 'Deulmal', i ? '2 km' : '3 km', 0], [b.name, b.eng, (b.len / 1000).toFixed(1) + ' km', Math.PI / 4]], '731'])]) { let s = u * LENGTH; while (onBridge(s, 14)) s += 8; const L = this.at(s, 6.7), b = roadY(s) - L.y; this.foot.push([L.x, L.z, 2.6]); for (const x of [-.95, .95]) L.cyl('#9aa1a4', x, 1.6 + b, 0, .055, 5.2); L.box('#8b9295', 0, 3.25 + b, .02, 3.0, 1.62, .04); for (const h of [2.8, 3.7]) L.box('#7f8689', 0, h + b, -.02, 2.7, .07, .05); this.hang(L, this.signMesh(direction(rows, no), 3.0, 1.62), 0, 3.25 + b, .06); }
    const one = (s, lat, face, tex, w, h, y, cut) => { const L = this.at(s, lat, face); if (this.clear(L.x, L.z, .3)) return; post(L, 0, y + h / 2); this.hang(L, this.signMesh(tex, w, h, cut), 0, y, .055); this.hang(L, new THREE.Mesh(this.signGeo, this.backMat ||= hook(new THREE.MeshLambertMaterial({ color: 0x8d9497, side: THREE.BackSide }), null, 'back')), 0, y, .052); const bk = this.scene.children[this.scene.children.length - 1]; bk.scale.set(w * .62, h * .55, 1); this.foot.push([L.x, L.z, .7]); };
    for (const u of [.02, .3, .43, .57, .7, .84]) { one(u * LENGTH, 5.35, 1, u > .8 ? sp3 : sp, .72, .72, 2.35, .5); one((u + .03) * LENGTH, -5.35, -1, sp, .72, .72, 2.35, .5); }
    const seen = []; for (let i = 0; i < N; i += 4) { const c = CURV[i], s = i * STEP; if (Math.abs(c) < .0105 || onBridge(s, 12)) continue; const dir = Math.sign(c), last = seen[seen.length - 1]; if (!last || s - last[1] > 40 || last[2] !== dir) { seen.push([s, s, dir]); } else last[1] = s; }
    for (const [a, b, dir] of seen) { if (b - a < 14) continue; one(a - 58, 5.4, 1, cs[dir > 0 ? 0 : 1], .95, .85, 2.3, .5); const side = -dir; for (let s = a - 4; s < b + 8; s += 13) one(s, side * (railAt(s, side) ? 5.3 : 5.0), 1, ch[dir > 0 ? 0 : 1], .42, .5, 1.25, 0); }
    // 시선유도봉
    const pst = [], ref = [], q = new THREE.Quaternion(), all = []; for (let s = 20; s < LENGTH; s += 38) all.push(s); for (const b of branches) for (let s = b.base + 30; s < b.end - 20; s += 38) all.push(s); for (const s of all) for (const side of [-1, 1]) { this.side = s > LENGTH; if (railAt(s, side) || onBridge(s, 8)) continue; const p = point(s, side * 4.55); if (this.clear(p.x, p.z, .5)) continue; const y = roadY(s) - .15; q.setFromAxisAngle(UP, p.yaw); pst.push(new THREE.Matrix4().compose(V(p.x, y + .38, p.z), q, V(1, 1, 1))); ref.push(new THREE.Matrix4().compose(V(p.x, y + .76, p.z), q, V(1, 1, 1))); }
    this.inst(new THREE.CylinderGeometry(.036, .036, .9, 8), hook(new THREE.MeshLambertMaterial({ color: 0xc9ccc9 }), null, 'dl'), pst, 40); const cg = new THREE.CylinderGeometry(.055, .055, .03, 14); cg.rotateX(Math.PI / 2); this.inst(cg, this.lamp('#f3a02c'), ref, 40);
    this.fork(one, cs, ch, sp3);
    // 도로반사경
    for (const u of [.066, .18, .81, .9]) { const L = this.at(u * LENGTH, -5.7, -1); if (this.clear(L.x, L.z, 1)) continue; L.cyl('#d9742a', 0, 1.3, 0, .05, 3.2); const disc = new THREE.CylinderGeometry(.45, .45, .05, 28); disc.rotateX(Math.PI / 2); L.put(disc, '#d9742a', 0, 2.75, .02); const dome = new THREE.SphereGeometry(1.3, 28, 10, 0, 6.29, 0, .32); dome.rotateX(Math.PI / 2); L.put(dome, [.5, .54, .57], 0, 2.75, -1.19, 0, 0, 0, 1, 1, 1, this.gbag); this.foot.push([L.x, L.z, 1]); }
    // 마을 표지석
    for (const [u, t] of [[.783, '솔재'], [.285, '들말']]) { const L = this.at(u * LENGTH, 8.2); const g = new THREE.IcosahedronGeometry(1, 12), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), yy = P.getY(i), z = P.getZ(i), m = Math.max(Math.abs(x), Math.abs(yy), Math.abs(z)), k = lerp(1, 1 / m, .62) * (1 + .05 * snoise(x * 1.7 + 3, yy * 1.9 + z) + .015 * snoise(x * 7, yy * 7 + z * 5)); P.setXYZ(i, x * k * .68 * (1 - .1 * yy), yy * k * 1.02 + 1, clamp(z * k * .42, -.4, .36)); } g.computeVertexNormals(); L.put(g, '#b3ada0', 0, -.1, 0); L.box('#8d897e', 0, -.75, 0, 2.0, 1.72, 1.2); const m = this.signMesh(stoneText(t), .86, 1.08, .4); m.material.transparent = false; this.hang(L, m, 0, 1.12, .385); this.foot.push([L.x, L.z, 2]); }
  }
  riverRocks() {
    const r = this.r, g0 = this.stone, mats = []; for (let i = 60; i < river.length - 40; i += 1) { if (r() > .42) continue; const p = river[i], l = (r() < .5 ? -1 : 1) * (r() < .22 ? r() * 9 : 9 + r() * 5.5), x = p.x - p.tz * l, z = p.z + p.tx * l, y = Math.max(height(x, z), p.y - .55); if (mask.road < 7) continue; const k = .16 + Math.pow(r(), 3) * .95; mats.push(new THREE.Matrix4().compose(V(x, y + k * .12, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r(), r() * 6, r())), V(k, k * .62, k * 1.2))); } this.inst(g0, this.stoneMat, mats, 60);
  }
  ford() { // 강 건너 밭으로 가는 작은 콘크리트 다리
    for (const u of [.587, .672]) { let best = 0, bd = 1e9; river.forEach((p, i) => { const d = Math.abs(p.u - u); if (d < bd) { bd = d; best = i; } }); const p = river[best], yaw = Math.atan2(-p.tx, -p.tz); const L = new Local(this.bag, p.x, p.y, p.z, yaw); const W = 19; L.box('#a19e94', 0, 1.35, 0, W * 2, .42, 3.4); for (let x = -W + 1; x < W; x += 1.95) for (const z of [-1.55, 1.55]) L.box('#b3b0a6', x, 1.68, z, .35, .26, .24); for (let x = -W + 5; x < W; x += 5.6) L.box('#8f8c82', x, .1, 0, .7, 2.4, 3); for (const e of [-1, 1]) L.box('#97948a', e * (W + 2), .75, 0, 5, 1.6, 3.6, 0, 0, -e * .06); for (let q = -W - 4; q <= W + 4; q += 3) { const v = V(q, 0, 0).applyMatrix4(L.base); this.foot.push([v.x, v.z, 2.6]); } }
  }
}
const JAR = new THREE.LatheGeometry([[.001, -1], [.55, -1], [.85, -.45], [1, .15], [.86, .7], [.62, .9], [.7, .98], [.7, 1.05], [.3, 1.2], [.001, 1.22]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
const ARC = (() => { const c = new THREE.EllipseCurve(0, 0, 1, 1, 0, Math.PI), pts = c.getPoints(16).map((p) => V(p.x, p.y, 0)); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, .012, 4); })();
