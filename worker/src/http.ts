/** Worker 응답·캐시 공통 */

const HOUR = 60 * 60;
/** Worker 캐시(caches.default)에 원본 응답을 두는 시간 */
export const SERVER_CACHE_SECONDS = 24 * HOUR;
/** 브라우저가 Worker 응답을 다시 쓰는 시간 */
export const BROWSER_CACHE_SECONDS = HOUR;
/** CORS 사전 요청(OPTIONS) 결과를 브라우저가 기억하는 시간 */
export const PREFLIGHT_MAX_AGE_SECONDS = 24 * HOUR;
/** 원본 API 한 번에 받는 행 수 (공공데이터포털 최대) */
export const PER_PAGE = 1000;
/** 오류 로그에 남기는 원본 응답 앞부분 길이 */
export const LOG_SNIPPET = 200;

/** JSON 응답 */
export function json(data: unknown, status: number, extra: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra },
  });
}

/** 캐시에 있으면 그대로, 없으면 make() 로 만들어 ttl 초 동안 둔다. make() 가 던지면 캐시하지 않고 그대로 던진다 */
export async function cached(key: string, ctx: ExecutionContext, make: () => Promise<unknown>, ttl = SERVER_CACHE_SECONDS): Promise<Response> {
  const cacheKey = new Request(`https://cache.internal/${encodeURIComponent(key)}`);
  const hit = await caches.default.match(cacheKey);
  if (hit) return hit;
  const res = json(await make(), 200, { 'Cache-Control': `public, max-age=${ttl}` });
  ctx.waitUntil(caches.default.put(cacheKey, res.clone()));
  return res;
}

/** 캐시에서 꺼낸 응답에 이 요청의 CORS 헤더와 브라우저 캐시 시간을 붙인다 */
export function toBrowser(res: Response, cors: Record<string, string>): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
  out.headers.set('Cache-Control', `public, max-age=${BROWSER_CACHE_SECONDS}`);
  return out;
}
