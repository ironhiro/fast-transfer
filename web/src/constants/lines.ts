import regions from '@shared/regions.json';

/** 노선 이름·권역 */

/** 권역 이름. 수도권은 운영기관과 상관없이 노선명으로 구분한다 */
export const METRO_REGION = regions.default;

/** 화면에 보일 권역 순서. 없는 권역은 맨 뒤 */
export const REGION_ORDER = ['수도권', '부산·울산권', '대구권', '광주권', '대전권', '기타'];

/**
 * 운영기관 → 권역, 운영기관만으로는 권역을 알 수 없는 노선 → 권역 (한국철도공사 동해선은 부산).
 * 수도권 1·3·4·7호선은 운영기관이 여럿(서울교통공사·한국철도공사·인천교통공사)이고
 * 원본도 역마다 운영기관 표기가 들쭉날쭉해서, 노선은 권역 + 노선명으로 구분한다.
 * scripts/build-lines.mjs 와 같은 shared/regions.json. 여기 없으면 수도권
 */
export const OPERATOR_REGION: Record<string, string> = regions.operator;
export const LINE_REGION: Record<string, string> = regions.line;
/** 권역 → regionOf() 가 그 권역으로 돌려주는 운영기관 (제보로 새 행을 만들 때) */
export const REGION_OPERATOR: Record<string, string> = { '부산·울산권': '부산교통공사', 대구권: '대구교통공사' };

/** 화면에 보일 노선 이름. 빠른 환승 데이터는 '경의중앙'처럼 '선'을 뺀 이름을 쓴다 */
export const FULL_NAMES: Record<string, string> = {
  경의중앙: '경의중앙선',
  경춘: '경춘선',
  수인분당: '수인분당선',
  경강: '경강선',
  동해: '동해선',
  우이신설: '우이신설선',
};

/** 노선 기호에 쓰는 줄임 이름 (숫자 노선은 숫자만) */
export const BADGE_SHORT: Record<string, string> = {
  경의중앙: '경의중앙',
  경춘: '경춘',
  수인분당: '수인분당',
  신분당선: '신분당',
  공항철도: '공항',
  경강: '경강',
  우이신설: '우이신설',
  의정부경전철: '의정부',
  용인에버라인: '에버라인',
  인천1호선: '인천1',
  인천2호선: '인천2',
  자기부상: '자기부상',
  서해선: '서해',
  김포골드라인: '김포골드',
  신림선: '신림',
  동해: '동해',
  부산김해경전철: '부산김해',
  대경선: '대경',
};
