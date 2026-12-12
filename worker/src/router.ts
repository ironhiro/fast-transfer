/** 주소 → 처리기. 무엇을 등록할지는 index.ts 가 정하고, 여기는 CORS·사전 요청·오류 응답만 안다 */
import { ALLOWED_METHODS, PREFLIGHT_MAX_AGE_SECONDS } from './constants';
import type { CorsEnv, DataPortalEnv } from './env';
import { HttpError, UpstreamError } from './lib/errors';
import { corsHeaders, json, type Cors } from './lib/http';
import { redact } from './lib/serviceKey';

/** 요청 하나를 처리하는 데 필요한 것. E 는 그 처리기가 쓰는 환경값만 */
export interface RequestContext<E> {
  req: Request;
  url: URL;
  env: E;
  exec: ExecutionContext;
  cors: Cors;
}
/** 실패하면 HttpError 를 던진다 */
export type Handler<E> = (c: RequestContext<E>) => Promise<Response>;
/** 'GET /transfers' → 처리기 */
export type Routes<E> = ReadonlyMap<string, Handler<E>>;

/** 인증키가 설정돼 있을 때만 처리 */
export const withServiceKey =
  <E extends DataPortalEnv>(handle: Handler<E>): Handler<E> =>
  async (c) => {
    if (!c.env.SERVICE_KEY) throw new HttpError(500, 'SERVICE_KEY secret is not configured');
    return handle(c);
  };

export async function dispatch<E extends CorsEnv & DataPortalEnv>(routes: Routes<E>, req: Request, env: E, exec: ExecutionContext): Promise<Response> {
  const cors = corsHeaders(req, env);
  if (req.method === 'OPTIONS') return preflight(cors);
  const url = new URL(req.url);
  const handle = routes.get(`${req.method} ${url.pathname}`);
  try {
    if (!handle) throw new HttpError(404, 'not found');
    return await handle({ req, url, env, exec, cors });
  } catch (e) {
    const err = e instanceof HttpError ? e : new UpstreamError();
    // 예외 메시지에 요청 URL(?serviceKey=...)이 들어갈 수 있어 로그에만, 키를 가리고 남긴다
    if (err !== e) console.error(redact(String(e), env));
    return json({ error: err.message }, err.status, cors);
  }
}

const preflight = (cors: Cors) =>
  new Response(null, {
    status: 204,
    headers: {
      ...cors,
      'Access-Control-Allow-Methods': ALLOWED_METHODS,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': String(PREFLIGHT_MAX_AGE_SECONDS),
    },
  });
