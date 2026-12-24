// 합성한 소리 창고: 출발 화면이 떠 있는 동안 별도 스레드에서 하나씩 만들어 두고, 달리기가 시작되면 넘겨준다
import VOICES from './voices.js';
export const RATE = { bell: 22050, thunder: 22050, loopTractor: 22050, dove: 22050, dog: 22050, crow: 22050, geese: 22050, cuckoo: 22050, scops: 22050, mengkong: 22050, duck: 22050, owl: 16000, woodpecker: 22050, loopFrogs: 22050, loopTrain: 22050, loopStream: 22050, horn: 22050, pedal: 22050, inhale: 22050, exhale: 22050, hyu: 22050, flutter: 22050, meow: 22050, rustle: 22050 };
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** [소리 이름, 몇 번째 변주] 하나를 만든다 */
export const brew = ([k, n]) => { const sr = RATE[k] || 32000; return [k, sr, VOICES[k](sr, seeded(1234 + n * 777 + k.length * 91))]; };
const jobs = Object.keys(VOICES).flatMap((k) => (k.startsWith('loop') ? [[k, 0]] : [[k, 0], [k, 1]])).sort((a, b) => a[1] - b[1]), made = []; let sink = null, on = false;
const put = (r) => { if (sink) sink(...r); else made.push(r); };
const here = () => { const j = jobs.shift(); if (!j) return; put(brew(j)); setTimeout(here, 40); }; // 별도 스레드를 못 쓰는 환경
export function begin() {
  if (on) return; on = true;
  try { const w = new Worker(new URL('./brew.js', import.meta.url), { type: 'module' }); let bad = false; w.onmessage = (e) => { if (bad) return; jobs.shift(); put(e.data); if (!jobs.length) w.terminate(); }; w.onerror = (e) => { e.preventDefault?.(); if (bad) return; bad = true; w.terminate(); here(); }; w.postMessage(jobs); } catch { here(); }
}
export function listen(fn) { sink = fn; for (const r of made.splice(0)) fn(...r); begin(); }
