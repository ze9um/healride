// 접속자 수 세기(GoatCounter). 공개된 주소에서만 보내고, 외부 스크립트와 쿠키는 쓰지 않는다.
// 주소 뒤에 #nocount를 붙여 열면 그 브라우저는 세지 않는다. 한 번 더 열면 다시 센다.
const KEY = 'r731.nocount', live = location.hostname === 'ze9um.github.io';
const store = (f) => { try { return f(localStorage); } catch { return null; } };

export function count(path, title, event) {
  if (!live || navigator.webdriver || new URLSearchParams(location.search).has('live') || store((s) => s.getItem(KEY))) return;
  const d = new URLSearchParams({ p: path, t: title, r: document.referrer, s: screen.width, q: location.search, rnd: Math.random().toString(36).slice(2, 7) });
  if (event) d.set('e', 'true');
  try { navigator.sendBeacon('https://ze9um.goatcounter.com/count?' + d); } catch { /* 통계는 실패해도 게임에 영향이 없다 */ }
}

export function visit() {
  if (live && location.hash === '#nocount') {
    const off = !store((s) => s.getItem(KEY)); store((s) => off ? s.setItem(KEY, '1') : s.removeItem(KEY));
    history.replaceState(null, '', location.pathname + location.search);
    alert(off ? '이 브라우저는 접속자 수에서 뺍니다.' : '이 브라우저도 다시 접속자 수에 넣습니다.');
  }
  count('/healride/', 'Heal Ride');
}
