# healride

한국 지방 도로를 달리는 3D 자전거 게임입니다. 숲길, 들녘, 강변, 마을을 잇는 6.5 km 순환 코스를 직접 또는 자동 운전으로 달립니다. Vite, Three.js(WebGL 2), Web Audio API로 만들었습니다.

## 실행

```
npm install
npm run dev      # 개발 서버
npm run build    # dist/에 정적 파일 생성
npm run verify   # 헤드리스 크로미움 검증 (Playwright 필요), 결과는 verify_out/
```

## 조작

| 키 | 동작 |
|---|---|
| ↑ / W, ↓ / S | 페달, 브레이크 |
| ← / Q, → / D | 조향 |
| A | 자동 운전 |
| C | 1인칭 / 3인칭 |
| T | 시간대: 아침, 오후, 노을 |
| E | 계절: 봄, 여름, 가을, 겨울 |
| R | 날씨: 맑음, 흐림, 바람, 비(겨울에는 눈) |
| G | 라이더 바꾸기 |
| M | 음소거 |
| 드래그 | 둘러보기 |

구조, 소재 출처, 수정 기록은 [DEVELOPMENT.md](DEVELOPMENT.md)에 있습니다.
