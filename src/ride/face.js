// 얼굴 그림: 머리를 감싸는 원통 좌표에 미터 단위로 그린다
import * as THREE from 'three';
export const FACE = { cz: -.25, top: 1.72, k: 5390, r: 502, w: 2048, h: 1024 };
export const faceUV = (x, y, z) => [.5 + Math.atan2(x, -(z - FACE.cz)) * FACE.r / FACE.w, 1 - (FACE.top - y) * FACE.k / FACE.h];
export function faceTexture(o) {
  const c = document.createElement('canvas'); c.width = FACE.w; c.height = FACE.h; const g = c.getContext('2d'), K = FACE.k, X = (x, z = -.350) => FACE.w / 2 + Math.atan2(x, -(z - FACE.cz)) * FACE.r, Y = (y) => (FACE.top - y) * K;
  g.fillStyle = o.skin; g.fillRect(0, 0, c.width, c.height);
  const soft = (x, y, rx, ry, col, a, z) => { g.save(); g.translate(X(x, z), Y(y)); g.scale(rx * K, ry * K); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); q.addColorStop(.5, col + Math.round(a * 140).toString(16).padStart(2, '0')); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (const s of [-1, 1]) { soft(s * .038, 1.625, .024, .017, o.blush, o.f ? .42 : .24, -.342); soft(s * .012, 1.655, .010, .016, o.shade, .30); soft(s * .031, 1.665, .022, .010, o.shade, .22, -.345); soft(s * .055, 1.585, .03, .035, o.shade, .25, -.31); }
  soft(0, 1.619, .012, .006, o.blush, .35, -.365); soft(0, 1.581, .016, .005, o.shade, .30); soft(0, 1.540, .07, .016, o.shade, .5, -.32); if (!o.f) soft(0, 1.578, .04, .028, '#6d6a63', .13, -.34);
  for (const s of [-1, 1]) { // 눈: 옅은 쌍꺼풀, 안쪽 눈구석이 살짝 덮인 모양
    g.save(); g.translate(X(s * .0305, -.347), Y(1.6525)); g.scale(s * K, -K); const W = .0146, up = o.f ? .0059 : .0046, lo = .0034; // +x가 눈꼬리 쪽
    const eye = () => { g.beginPath(); g.moveTo(-W, -.0014); g.bezierCurveTo(-W * .62, up * .95, W * .22, up * 1.42, W, .0014); g.bezierCurveTo(W * .55, -lo * 1.05, -W * .35, -lo * 1.25, -W, -.0014); g.closePath(); };
    g.save(); eye(); g.clip(); g.fillStyle = '#e4dad2'; g.fillRect(-.02, -.02, .04, .04); const ix = -.0002, iy = .0006, R = .0060; let q = g.createRadialGradient(ix, iy, 0, ix, iy, R); q.addColorStop(0, '#0c0705'); q.addColorStop(.40, '#0f0906'); q.addColorStop(.48, '#3d2314'); q.addColorStop(.80, '#2c180e'); q.addColorStop(1, '#130b07'); g.fillStyle = q; g.beginPath(); g.arc(ix, iy, R, 0, 7); g.fill();
    q = g.createLinearGradient(0, up * 1.1, 0, -.001); q.addColorStop(0, 'rgba(40,22,16,.62)'); q.addColorStop(1, 'rgba(40,22,16,0)'); g.fillStyle = q; g.fillRect(-.02, -.02, .04, .04); g.fillStyle = 'rgba(214,140,122,.75)'; g.beginPath(); g.arc(-W * .95, -.0010, .0016, 0, 7); g.fill(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(s * .0017, .0026, .00115, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(-s * .0018, -.0010, .0007, 0, 7); g.fill();
    g.lineCap = 'round'; g.strokeStyle = '#1c110d'; for (const [w, dy] of o.f ? [[.00125, 0], [.0009, .0004]] : [[.0009, 0]]) { g.lineWidth = w; g.beginPath(); g.moveTo(-W, -.0012 + dy); g.bezierCurveTo(-W * .62, up * .95 + dy, W * .22, up * 1.42 + dy, W * (o.f ? 1.08 : 1), .0016 + dy); g.stroke(); }
    if (o.f) { g.lineWidth = .00042; for (let i = 0; i < 6; i++) { const t = .60 + i * .076, u = 1 - t, x = u ** 3 * -W + 3 * u * u * t * -W * .62 + 3 * u * t * t * W * .22 + t ** 3 * W, y = u ** 3 * -.0012 + 3 * u * u * t * up * .95 + 3 * u * t * t * up * 1.42 + t ** 3 * .0016; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + .0006, y + .0009, x + .0012 + i * .00016, y + .0015); g.stroke(); } }
    g.strokeStyle = o.crease; g.lineWidth = .00055; g.beginPath(); g.moveTo(-W * .82, .0022); g.bezierCurveTo(-W * .5, up + .0021, W * .25, up * 1.42 + .0021, W * 1.02, .0036); g.stroke(); g.strokeStyle = 'rgba(120,72,56,.55)'; g.lineWidth = .00045; g.beginPath(); g.moveTo(W, .0012); g.bezierCurveTo(W * .55, -lo * 1.1, -W * .35, -lo * 1.3, -W * .9, -.0018); g.stroke();
    // 눈썹: 결을 따라 짧은 선을 겹친다
    const N = 90, th = o.f ? .0022 : .0031; g.strokeStyle = o.brow; g.lineWidth = .0005; for (let i = 0; i < N; i++) { const t = i / N, x = -W * .98 + t * W * 2.16, y = .0158 + .0030 * Math.sin(t * 2.5) - .0022 * t, e = th * Math.min(1, t * 6 + .45) * (1 - t * .55); for (let k = -1; k <= 1; k++) { g.globalAlpha = .38 + .2 * ((i * 7 + k * 3) % 3) / 2; g.beginPath(); g.moveTo(x, y + k * e * .55 - e * .3); g.lineTo(x + .0018 + t * .0012, y + k * e * .4 + e * (.55 - t * .6)); g.stroke(); } } g.globalAlpha = 1; g.restore(); }
  // 콧구멍은 옅게, 입은 끝이 살짝 올라간 미소
  for (const s of [-1, 1]) soft(s * .0058, 1.6165, .0032, .0017, '#5e3324', .6, -.362);
  g.save(); g.translate(X(0), Y(1.5960)); g.scale(K, -K); const M = o.f ? .0205 : .0225, c1 = .0032;
  g.fillStyle = o.lip; g.globalAlpha = o.f ? .82 : .5; g.beginPath(); g.moveTo(-M, c1); g.bezierCurveTo(-M * .6, .0042, -.0055, .0062, -.0030, .0060); g.quadraticCurveTo(0, .0044, .0030, .0060); g.bezierCurveTo(.0055, .0062, M * .6, .0042, M, c1); g.bezierCurveTo(M * .62, -.0052, M * .3, -.0080, 0, -.0080); g.bezierCurveTo(-M * .3, -.0080, -M * .62, -.0052, -M, c1); g.fill(); g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,236,228,.20)'; g.beginPath(); g.ellipse(0, -.0044, .0075, .0014, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(92,38,32,.85)'; g.lineWidth = .0009; g.lineCap = 'round'; g.beginPath(); g.moveTo(-M * 1.02, c1 + .0004); g.bezierCurveTo(-M * .55, -.0010, -.004, .0008, 0, -.0002); g.bezierCurveTo(.004, .0008, M * .55, -.0010, M * 1.02, c1 + .0004); g.stroke(); g.restore();
  for (const s of [-1, 1]) soft(s * (M + .0022), 1.6000, .0035, .0040, o.shade, .5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
