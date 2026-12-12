/** wrangler.toml 의 vars·secrets 와 바인딩. 기능마다 필요한 것만 받도록 나눠 둔다 */

/** 공공데이터포털 호출 */
export interface DataPortalEnv {
  /** secret. 공공데이터포털 인증키 (Decoding 키, Encoding 키도 받음) */
  SERVICE_KEY: string;
}

/** 빠른 환승 정보 (/transfers) */
export interface TransfersEnv extends DataPortalEnv {
  /** 빠른 환승 데이터셋 스냅샷 경로 */
  DATASET_UDDI: string;
  CACHE_TTL_SECONDS?: string;
}

/** CORS */
export interface CorsEnv {
  /** 콤마 구분. 예: "https://user.github.io,http://localhost:5173" */
  ALLOWED_ORIGINS: string;
}

/** 제보 (/reports) */
export interface ReportEnv {
  /** 예: "ironhiro/fast-transfer" */
  GITHUB_REPO?: string;
  /** secret. 이 저장소 Issues 쓰기 권한만 */
  GITHUB_TOKEN?: string;
  /** secret */
  TURNSTILE_SECRET?: string;
  /** "1" 이면 이슈를 만들지 않고 만들 내용을 돌려줌 (로컬 시험용) */
  REPORT_DRY_RUN?: string;
  REPORT_LIMITER?: RateLimit;
}

export interface Env extends TransfersEnv, CorsEnv, ReportEnv {}
