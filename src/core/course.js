// 코스 고르기: 출발 화면의 선택, 주소의 course, 마지막 선택 순서로 정한다
import { pick } from './pick.js';
const KEYS = ['country', 'uiam', 'soyang'];
export const COURSE = (() => { let k = pick.course; if (!k) try { k = new URLSearchParams(location.search).get('course') || localStorage.getItem('r731.course'); } catch { /* 브라우저 밖이거나 저장이 막힌 환경 */ } return KEYS.includes(k) ? k : 'country'; })();
export const REAL = COURSE !== 'country', SOY = COURSE === 'soyang'; // REAL: 실제 지도로 만든 춘천의 두 코스
/** 땅 위에 따로 깐 바닥: [x, z, 길이 방향 x, z, 반길이, 반폭]. 여기에는 풀이 나지 않는다 */
export const PAVED = [], paved = (L, x, z, m = 0) => L.some(([a, b, u, v, l, w]) => { const p = x - a, q = z - b; return Math.abs(p * u + q * v) < l + m && Math.abs(p * v - q * u) < w + m; });
