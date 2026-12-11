/** Worker 가 쓰는 값. 웹·스크립트와 함께 쓰는 규칙은 저장소 루트 shared/ 에 있다 */
import reportRules from '@shared/report-rules.json';
import seoul from '@shared/seoul.json';

/* ---------- 캐시·응답 ---------- */

const HOUR = 60 * 60;
/** Worker 캐시(caches.default)에 원본 응답을 두는 시간 (빠른 환승은 wrangler.toml 의 CACHE_TTL_SECONDS 가 우선) */
export const SERVER_CACHE_SECONDS = 24 * HOUR;
/** 브라우저가 Worker 응답을 다시 쓰는 시간 */
export const BROWSER_CACHE_SECONDS = HOUR;
/** CORS 사전 요청(OPTIONS) 결과를 브라우저가 기억하는 시간 */
export const PREFLIGHT_MAX_AGE_SECONDS = 24 * HOUR;
export const ALLOWED_METHODS = 'GET, POST';
/** 오류 로그에 남기는 원본 응답 앞부분 길이 */
export const LOG_SNIPPET = 200;

/* ---------- 공공데이터포털 ---------- */

/** 원본 API 한 번에 받는 행 수 (공공데이터포털 최대) */
export const PER_PAGE = 1000;

/** 국토교통부_철도역 빠른 환승 정보 (15151816). 뒤에 DATASET_UDDI 를 붙인다 */
export const TRANSFERS_API = 'https://api.odcloud.kr/api/15151816/v1/';
/** 한 스냅샷 약 1만 행. 원본이 totalCount 를 잘못 주어도 끝없이 돌지 않도록 */
export const TRANSFERS_MAX_PAGES = 50;

/** 서울교통공사 열차시간표(15143847)·빠른하차정보(15143840) */
export const SEOUL_API = 'https://apis.data.go.kr/B553766';
/** 정상 응답의 resultCode (resultMsg: NORMAL_CODE) */
export const NORMAL_CODE = '00';
/** 한 번에 받는 쪽 수 상한: 시간표는 역·방향마다 수백 건, 빠른하차는 전체 약 2,400건 */
export const SCHEDULE_MAX_PAGES = 10;
export const FASTEXIT_MAX_PAGES = 5;

/* ---------- 서울교통공사 노선 (shared/seoul.json) ---------- */

/** 노선도 노선명 → 시간표 노선명. 여기 없는 노선은 시간표가 없다 (경의중앙·우이신설·김포골드라인 등) */
export const SCHEDULE_LINES: Record<string, string> = seoul.schedule;
/** 빠른하차정보가 있는 노선 (서울교통공사 1~8호선) */
export const FASTEXIT_LINES = new Set(seoul.fastExit);
/** 노선 → { 노선도 역명(stationKey) → 원본 역명 }. 7호선은 원본이 '이수', 노선도는 '총신대입구(이수)' */
export const DIAGRAM_TO_API: Record<string, Record<string, string>> = seoul.stationAliases;
/** 원본 역명 → 노선도 역명 */
export const API_TO_DIAGRAM: Record<string, string> = Object.fromEntries(
  Object.values(DIAGRAM_TO_API).flatMap((m) => Object.entries(m).map(([ours, api]) => [api, ours])),
);
/** 2호선은 본선·지선 모두 내선/외선, 나머지는 상행/하행 */
export const LOOP_LINE = '2호선';
export const LOOP_DIRS = ['내선', '외선'];
export const UP_DOWN = ['상행', '하행'];
export const DAY_TYPES = ['평일', '주말'];
/** 이 시각(시) 전은 전날 운행. 원본은 자정 넘은 열차를 00:xx 로도 적는다 */
export const SERVICE_DAY_START_HOUR = seoul.serviceDayStartHour;
export const HOURS_PER_DAY = 24;
/** 한국 표준시 = UTC + 9시간 */
export const KST_OFFSET_MS = 9 * HOUR * 1000;
/** 시간표·빠른하차는 수도권 노선만 */
export const METRO_REGION = '수도권';

/* ---------- 제보 (shared/report-rules.json) ---------- */

/** 칸·문·분 범위, 글자 수, 출구 형식 (웹 양식·scripts/apply-report.mjs 와 같은 규칙) */
export const REPORT_RULES = reportRules;
export const EXIT_RE = new RegExp(reportRules.exit.pattern);
/** 요청 본문 최대 길이. 가장 긴 설명(messageMax)에 토큰과 다른 칸을 더해도 넉넉하게 */
export const MAX_BODY = 8 * 1024;
/** Turnstile 응답 토큰 최대 길이 (문서상 2048자) */
export const MAX_TOKEN = 2048;
export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const GITHUB_API = 'https://api.github.com';
export const GITHUB_API_VERSION = '2022-11-28';
export const GITHUB_USER_AGENT = 'fast-transfer-report';
/** 새 이슈에 붙이는 라벨. 검토자가 '승인'을 붙이면 반영 PR 이 만들어진다 */
export const REPORT_LABEL = '제보';
