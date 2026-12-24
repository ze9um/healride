// 화면 문구의 한국어/영어. 코드는 한국어로 쓰고, 영어일 때만 이 표에서 찾는다
const EN = {
  // 로딩
  '아스팔트가 마르길 기다리는 중': 'Waiting for the asphalt to dry', '구례에서 산을 빌려 오는 중': 'Borrowing mountains from Gurye', '이장님께 인사드리는 중': 'Saying hello to the village head',
  '나무를 한 그루씩 심는 중, 허리가 조금 아픕니다': 'Planting trees one by one. My back hurts a little', '풀벌레에게 자리를 안내하는 중': 'Showing the crickets to their seats', '타이어에 바람 넣는 중': 'Pumping up the tires',
  '해를 알맞은 높이에 거는 중': 'Hanging the sun at the right height', '다 왔습니다. 헬멧 끈을 조여 주세요': 'Almost there. Please fasten your helmet',
  '이 브라우저에서 WebGL 2를 켤 수 없습니다. 하드웨어 가속을 켜고 새로고침하세요': 'WebGL 2 is not available in this browser. Turn on hardware acceleration and reload', '불러오지 못했습니다. 새로고침해 주세요': 'Could not load. Please reload the page',
  // 출발 화면
  '점수도 순위도 없이, 한국 시골길 한 바퀴': 'No scores. Just a quiet Korean country road', '의견 보내기': 'Feedback', 'GitHub에서 소개 보기와 별 주기': 'Read more and star on GitHub',
  '코스': 'Course', '시골길': 'Country', '춘천 의암호': 'Uiam Lake', '춘천에서 호수를 담아 오는 중': 'Bringing the lake over from Chuncheon', '춘천 소양강': 'Soyang River', '춘천에서 강을 담아 오는 중': 'Bringing the river over from Chuncheon', '지도 자료': 'Map data',
  '힐라이드': 'Heal Ride', '자동': 'Auto', '자동 운전': 'Autopilot', '직접 운전': 'Ride it yourself', '둘러보기': 'Look around', '벨': 'Bell',
  '가운데 누르면 멈춤': 'Tap center to pause', '길게 누르면 버튼 숨김': 'Hold to hide buttons', '출발': 'Start riding',
  // 달리는 화면
  '자전거 주행 화면': 'Bike ride view', '거리': 'Distance', '경사': 'Slope', '음량': 'Volume', '전체 화면': 'Full screen', '왼쪽': 'Left', '오른쪽': 'Right',
  '자동 운전 켜짐': 'Auto', '자동 운전 꺼짐': 'Auto off', '1인칭': '1st', '3인칭': '3rd', '소리': 'Sound', '소리 꺼짐': 'Muted', '여성': 'Woman', '남성': 'Man',
  '아침': 'Morning', '오후': 'Day', '노을': 'Sunset', '저녁': 'Dusk', '밤': 'Night', '봄': 'Spring', '여름': 'Summer', '가을': 'Autumn', '겨울': 'Winter', '맑음': 'Clear', '흐림': 'Cloudy', '바람': 'Wind', '비': 'Rain', '눈': 'Snow',
  '자동 운전 켜기/끄기 (A)': 'Autopilot on/off (A)', '라이더 바꾸기 (G)': 'Change rider (G)', '시점 전환 (C)': 'Change view (C)', '시간대 전환 (T)': 'Change time of day (T)', '계절 바꾸기 (E)': 'Change season (E)', '날씨 바꾸기 (R)': 'Change weather (R)', '음소거 (M)': 'Mute (M)', '전체 화면 (F)': 'Full screen (F)',
  '지금 오른쪽으로': 'turn right now', '들어갑니다. 다시 누르면 취소': 'Taking it. Tap again to cancel', '들어갑니다. ← 키로 취소': 'Taking it. Press ← to cancel', '여기를 누르면 들어가요': 'Tap here to take it', '→ 키를 누르면 들어가요': 'Press → to take it',
  '실제 빗길은 미끄러워 위험해요. 속도를 줄이고 브레이크는 미리 잡으세요': 'Real wet roads are slippery and dangerous. Slow down and brake early', '실제 눈길과 빙판길은 매우 위험해요. 이런 날에는 자전거를 쉬게 해 주세요': 'Real snow and ice are very dangerous. Let your bike rest on days like this',
  '폰을 가로로 눕히세요': 'Turn your phone sideways', '입체 화면 1 · 위쪽을 누르면 다른 비율': 'Stereo 1 · tap the top for the other ratio', '입체 화면 2 · 위쪽을 누르면 끄기': 'Stereo 2 · tap the top to turn off',
  '입체 화면: AR 안경의 3D 모드용 (V)': 'Stereo view for AR glasses in 3D mode (V)', '입체 화면 · V 끄기 · [ ] 입체감 · X 좌우 바꾸기': 'Stereo · V off · [ ] depth · X swap eyes', 'AR 안경이 있다면 출발한 뒤': 'Have AR glasses? After you start, press', '이제 안경을 3D 모드로 바꾸세요 · V 끄기': 'Now switch your glasses to 3D mode · V off', '입체감': 'Depth', '좌우 바꿈': 'Eyes swapped',
  '일시정지': 'Paused', '가운데를 길게 누르면 다시 보여요': 'Hold the center to show it again', '가운데를 길게 클릭하면 다시 보여요': 'Click and hold the center to show it again',
  // 성능 정보
  '프레임': 'Frames', '평균 / 최대': 'Avg / max', '화면': 'Screen', '내부': 'Internal', '단계': 'Level', '발열 절약 (30 fps)': 'Cooling (30 fps)', '그리기': 'Draw calls', '삼각형': 'Triangles', '버전': 'Version', '정밀 측정': 'Benchmark', '닫기': 'Close', '재는 중': 'Measuring', '기준': 'Baseline', '해상도': 'Resolution',
  '내부 해상도 절반': 'Half internal res', '화면 해상도 절반': 'Half screen res', '그림자 끔': 'No shadows', '풀 끔': 'No grass', '나무 끔': 'No trees', '땅 끔': 'No ground', '자전거 끔': 'No bike', '나머지 물체 끔': 'No other objects', '모든 물체 끔': 'No objects', '다중 샘플 켬': 'MSAA on', '다중 샘플 끔': 'MSAA off',
};
const root = document.documentElement, kept = [], ATTR = ['title', 'aria-label', 'alt'];
export const isEn = () => root.lang === 'en';
export const tr = (s) => (isEn() && EN[s]) || s;
/** index.html에 적힌 문구를 지금 언어로 바꾼다. 처음 부를 때 한국어 원문을 기억해 둔다 */
export function apply() {
  if (!kept.length) {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (EN[t]) { const node = n; kept.push([t, (v) => { node.nodeValue = v; }]); } }
    for (const a of ATTR) for (const e of document.querySelectorAll(`[${a}]`)) { const t = e.getAttribute(a); if (EN[t]) kept.push([t, (v) => e.setAttribute(a, v)]); }
  }
  for (const [t, put] of kept) put(tr(t)); for (const i of document.querySelectorAll('img[data-title]')) i.src = isEn() ? './title-en.svg' : './title.svg';
}
