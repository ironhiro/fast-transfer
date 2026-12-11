import rules from '@shared/report-rules.json';

/** 칸·문·분 범위, 글자 수, 출구 형식. Worker·반영 스크립트와 같은 shared/report-rules.json */
export const REPORT_RULES = rules;
/** 출구 번호: 3, 3-1 */
export const EXIT_RE = new RegExp(rules.exit.pattern);

/** Cloudflare 가 공개한 '항상 통과' Turnstile 시험 사이트 키 (개발 서버에서만) */
const TURNSTILE_TEST_SITE_KEY = '1x00000000000000000000AA';
/** Turnstile 사이트 키 (공개 값). 비밀 키는 Worker secret 에만 */
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || (import.meta.env.DEV ? TURNSTILE_TEST_SITE_KEY : '');
export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** 사이트 키가 없으면 제보 버튼을 숨긴다 */
export const REPORTS_ENABLED = !!TURNSTILE_SITE_KEY;
