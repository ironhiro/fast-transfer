/** 스크립트가 쓰는 값 */

/* ---------- 공공데이터포털 ---------- */

/** 빠른 환승 데이터셋 스냅샷 (worker/wrangler.toml 의 DATASET_UDDI 와 같게) */
export const TRANSFER_UDDI = 'uddi:b8bda9da-3261-4363-a404-e12aa91a7b7f';
export const FETCH_TIMEOUT_MS = 30_000;
/** 한 번에 받는 행 수 (두 API 모두 최대 1000) */
export const PER_PAGE = 1000;
/** 원본이 totalCount 를 잘못 주어도 끝없이 돌지 않도록: 경유역 약 1만 행, 빠른 환승 약 1만 행 */
export const ROUTES_MAX_PAGES = 20;
export const TRANSFERS_MAX_PAGES = 50;
/** 오류 메시지에 싣는 응답 앞부분 길이 */
export const LOG_SNIPPET = 200;

/* ---------- build-lines ---------- */

/** --date 를 안 주면 쓰는 운행 기준일 */
export const DEFAULT_LINES_DATE = '20261101';
/** config/line-overrides.mjs 의 순번 범위에서 '구간 끝까지' */
export const END = Infinity;

/* ---------- build-walks ---------- */

/** 원본 소요시간의 기준 걷는 속도 (m/s) */
export const WALK_SPEED = 1.2;
/** 원본 시간이 거리 ÷ 속도와 이만큼(초) 넘게 어긋나면 거리로 다시 계산 */
export const WALK_TOLERANCE_SEC = 20;
export const SEC_PER_MIN = 60;
