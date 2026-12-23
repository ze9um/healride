// 터치 기기: 병목이 삼각형과 드로콜이라(아이폰 16 실측) 같은 풍경을 더 성긴 모델로 그린다
export const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
