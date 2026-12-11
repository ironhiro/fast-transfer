import seoul from '@shared/seoul.json';

/** 열차시간표·빠른하차정보가 있는 수도권 노선. Worker 와 같은 shared/seoul.json */
export const SCHEDULE_LINES = new Set(Object.keys(seoul.schedule));
export const FASTEXIT_LINES = new Set(seoul.fastExit);

/** 공식 빠른하차에서 시설을 보여 주는 순서 */
export const FACILITY_ORDER = ['엘리베이터', '에스컬레이터', '계단'];

/** 시간표·빠른하차 원본의 방향 구분. 2호선은 본선·지선 모두 내선/외선 */
export const LOOP_DIRS = ['내선', '외선'];
export const UP_DOWN = ['상행', '하행'];
/** 내선 → 노선도의 순환 방향 이름 '내선순환' */
export const LOOP_SUFFIX = '순환';
