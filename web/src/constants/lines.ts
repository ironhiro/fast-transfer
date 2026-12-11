import regionsData from '@shared/regions.json';

/** 노선 이름·권역. 키는 코드에서 쓰는 영어 이름, 값의 name 은 데이터·화면에 쓰는 한국어 이름 */

interface Region {
  /** 데이터·화면에 쓰는 권역 이름 */
  name: string;
  /** 이 권역으로 보는 운영기관. 첫 번째는 제보로 새 행을 만들 때 쓰는 운영기관 */
  operators?: string[];
  /** 운영기관만으로는 권역을 알 수 없는 노선 (한국철도공사 동해선은 부산) */
  lines?: string[];
}

/**
 * 권역 (shared/regions.json, scripts/build-lines.mjs 와 같은 규칙). 적힌 순서가 화면에 보일 순서.
 * 수도권 1·3·4·7호선은 운영기관이 여럿(서울교통공사·한국철도공사·인천교통공사)이고
 * 원본도 역마다 운영기관 표기가 들쭉날쭉해서, 노선은 권역 + 노선명으로 구분한다. 규칙에 없으면 수도권
 */
export const REGIONS: Record<string, Region> = regionsData.regions;
const regionList = Object.values(REGIONS);

/** 수도권 이름. 수도권은 운영기관과 상관없이 노선명으로 구분한다 */
export const METRO_REGION = REGIONS[regionsData.default].name;

/** 화면에 보일 권역 순서. 없는 권역은 맨 뒤 */
export const REGION_ORDER = regionList.map((r) => r.name);

// 아래는 데이터의 한국어 이름으로 찾아보는 표 (위 정의에서 만든다)

/** 운영기관 이름 → 권역 이름 */
export const OPERATOR_REGION: Record<string, string> = Object.fromEntries(
  regionList.flatMap((r) => (r.operators ?? []).map((op) => [op, r.name])),
);
/** 노선 이름 → 권역 이름 */
export const LINE_REGION: Record<string, string> = Object.fromEntries(
  regionList.flatMap((r) => (r.lines ?? []).map((line) => [line, r.name])),
);
/** 권역 이름 → regionOf() 가 그 권역으로 돌려주는 운영기관 (제보로 새 행을 만들 때) */
export const REGION_OPERATOR: Record<string, string> = Object.fromEntries(
  regionList.flatMap((r) => (r.operators?.length ? [[r.name, r.operators[0]]] : [])),
);

interface LineName {
  /** 빠른 환승 데이터에 쓰인 노선 이름 ('경의중앙'처럼 '선'을 뺀 이름도 있다) */
  name: string;
  /** 화면에 보일 이름. 없으면 name 그대로 */
  full?: string;
  /** 노선 기호에 쓰는 줄임 이름 */
  badge: string;
}

/** 이름 노선 (숫자 노선은 기호에 숫자만 쓰므로 여기 없다) */
export const LINE_NAMES: Record<string, LineName> = {
  gyeonguiJungang: { name: '경의중앙', full: '경의중앙선', badge: '경의중앙' },
  gyeongchun: { name: '경춘', full: '경춘선', badge: '경춘' },
  suinBundang: { name: '수인분당', full: '수인분당선', badge: '수인분당' },
  sinbundang: { name: '신분당선', badge: '신분당' },
  airportRailroad: { name: '공항철도', badge: '공항' },
  gyeonggang: { name: '경강', full: '경강선', badge: '경강' },
  uiSinseol: { name: '우이신설', full: '우이신설선', badge: '우이신설' },
  uijeongbu: { name: '의정부경전철', badge: '의정부' },
  everline: { name: '용인에버라인', badge: '에버라인' },
  incheon1: { name: '인천1호선', badge: '인천1' },
  incheon2: { name: '인천2호선', badge: '인천2' },
  maglev: { name: '자기부상', badge: '자기부상' },
  seohae: { name: '서해선', badge: '서해' },
  gimpoGoldline: { name: '김포골드라인', badge: '김포골드' },
  sillim: { name: '신림선', badge: '신림' },
  donghae: { name: '동해', full: '동해선', badge: '동해' },
  busanGimhae: { name: '부산김해경전철', badge: '부산김해' },
  daegyeong: { name: '대경선', badge: '대경' },
};
const lineList = Object.values(LINE_NAMES);

/** 데이터 노선 이름 → 화면에 보일 이름 */
export const FULL_NAMES: Record<string, string> = Object.fromEntries(
  lineList.flatMap((l) => (l.full ? [[l.name, l.full]] : [])),
);

/** 데이터 노선 이름 → 노선 기호 줄임 이름 */
export const BADGE_SHORT: Record<string, string> = Object.fromEntries(lineList.map((l) => [l.name, l.badge]));
