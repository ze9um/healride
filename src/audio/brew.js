// 소리 합성만 하는 별도 스레드
import { brew } from './bank.js';
onmessage = (e) => { for (const j of e.data) { const r = brew(j); postMessage(r, [r[2].buffer]); } };
