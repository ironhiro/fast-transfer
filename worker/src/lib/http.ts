/** Worker 응답·캐시·CORS 공통 */
import { BROWSER_CACHE_SECONDS, SERVER_CACHE_SECONDS } from '../constants';
import type { CorsEnv } from '../env';

/** 응답에 붙이는 CORS 헤더. 허용하지 않은 사이트면 비어 있다 */
export type Cors = Record<string, string>;

/** JSON 응답 */
export function json(data: unknown, status: number, extra: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra },
  });
}

/** 허용한 사이트(ALLOWED_ORIGINS)에서 온 요청이면 그 Origin 을 돌려주는 CORS 헤더 */
export function corsHeaders(req: Request, env: CorsEnv): Cors {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  return allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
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
export function toBrowser(res: Response, cors: Cors): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
  out.headers.set('Cache-Control', `public, max-age=${BROWSER_CACHE_SECONDS}`);
  return out;
}
