// 출발 화면. 게임 본체와 풍경은 출발을 누른 뒤 고른 코스 것만 불러오고, 여기서는 두 코스가 함께 쓰는 것만 미리 받는다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './ui/style.css';
import { count, visit } from './core/count.js';
import { tr, apply } from './ui/lang.js';
import { pick } from './core/pick.js';

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), load = $('load');
const mem = { get(k) { try { return localStorage.getItem('r731.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('r731.' + k, v); } catch { /* 저장이 막힌 환경 */ } } };
const courses = [...document.querySelectorAll('#course button')], langs = [...$('lang').children]; let gone = false;
const choose = (c) => { pick.course = c; for (const e of courses) { const on = e.dataset.c === c; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on); } $('credit').hidden = c === 'country'; };
const speak = () => { apply(); for (const e of langs) e.setAttribute('aria-pressed', e.lang === document.documentElement.lang); $('say').href = `https://github.com/ze9um/healride/issues/new?template=feedback-${document.documentElement.lang}.yml&version=${__VERSION__}`; };
const common = () => { import('./core/assets.js').then((m) => m.preload()); import('./audio/bank.js').then((m) => m.begin()); };

async function go() {
  if (gone) return; gone = true;
  /* 아이폰은 손이 닿은 순간에만 소리를 켤 수 있어 불러오기 전에 켜 둔다 */
  if (!q.has('auto')) { try { pick.ctx = new (window.AudioContext || window.webkitAudioContext)(); pick.ctx.resume().catch(() => {}); } catch { /* 소리를 쓸 수 없는 환경 */ } count('start', '출발', true); }
  $('start').hidden = true; load.classList.remove('wait');
  try { await import('./main.js'); } catch (e) { console.error(e); $('loadt').textContent = tr('불러오지 못했습니다. 새로고침해 주세요'); }
}

{ const c = q.get('course') || mem.get('course'); choose(courses.some((e) => e.dataset.c === c) ? c : 'country'); } speak(); visit();
for (const e of courses) e.onclick = () => { choose(e.dataset.c); mem.set('course', e.dataset.c); };
for (const e of langs) e.onclick = () => { document.documentElement.lang = e.lang; mem.set('lang2', e.lang); speak(); };
$('go').onclick = go;
if (q.has('auto')) go();
else { $('start').hidden = false; $('go').focus(); addEventListener('keydown', (e) => { if (!gone && e.code === 'Enter' && !langs.includes(e.target) && !courses.includes(e.target) && !e.target.closest?.('#out')) { e.preventDefault(); go(); } }); setTimeout(common, 300); }
