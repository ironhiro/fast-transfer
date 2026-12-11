/** Worker 주소. 빈 문자열(저장소 변수 미설정)이면 로컬 Worker */
export const API_BASE = (import.meta.env.VITE_API_BASE || 'http://localhost:8787').replace(/\/+$/, '');

/** 서버가 이 시간 안에 답하지 않으면 '불러오는 중'에 멈춰 있지 않고 오류로 */
export const REQUEST_TIMEOUT_MS = 20_000;
