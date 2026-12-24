// 코스 고르기: 주소의 course, 마지막 선택 순서로 정하고 그 코스의 길·땅 함수만 내려받는다. 두 코스는 같은 이름의 함수를 내보낸다
import { pick as picked } from '../core/pick.js';
export const COURSE = (() => { let k = picked.course; if (k) return k; try { k = new URLSearchParams(location.search).get('course') || localStorage.getItem('r731.course'); } catch { /* 브라우저 밖이거나 저장이 막힌 환경 */ } return k === 'uiam' ? k : 'country'; })();
const R = COURSE === 'uiam' ? await import('./uiam.js') : await import('./country.js');
export const { ROAD_HALF, DS, SECTIONS, WORLD, LENGTH, N, STEP, PX, PZ, PY, TX, TZ, CURV, GRADE, branches, CROSS, REV, isRev, flip, toMain, branchOf, wrapS, roadY, grade, curvature, frame, point, sectionWeights, sectionIndex, RIVER_W, river, streams, nearMain, nearDeck, layer, halfAt, canon, nearBranch, nearRoad, nearRiver, field, PAD, paddyAt, mask, loadDem, dem, height, bridges, bridgeAt, onBridge, ditches, DITCH, ditchAt, STOPS, stopAt, stripDrop, ground, onRail, onBallast, surface, RAIL_TOP, CULV, rail, railX, nearRail, underRail } = R;
export const RING = R.RING ?? 1960, lakes = R.lakes ?? null, AVENUES = R.AVENUES ?? [];
