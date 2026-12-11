/**
 * 지하철 빠른 환승 안내 API (Cloudflare Worker). 공공데이터포털 인증키를 숨기고 원본을 정리·캐시한다.
 *
 * - GET  /transfers  빠른 환승 정보 전체               routes/transfers.ts
 * - GET  /schedule   서울교통공사 열차시간표 (한 역)    routes/seoul.ts
 * - GET  /fastexit   서울교통공사 빠른하차 (한 역)      routes/seoul.ts
 * - POST /reports    제보 → GitHub 이슈                routes/reports.ts
 *
 * serviceKey 는 Worker secret(SERVICE_KEY)에만 존재 → 프런트 번들에 노출되지 않음
 * (웹의 VITE_ 변수는 번들에 공개되므로 키를 두지 않는다. 오류 응답·로그에도 키를 싣지 않는다)
 */
import { ALLOWED_METHODS, PREFLIGHT_MAX_AGE_SECONDS } from './constants';
import type { Env } from './env';
import { corsHeaders, json } from './lib/http';
import { handleReport } from './routes/reports';
import { handleSeoul } from './routes/seoul';
import { handleTransfers } from './routes/transfers';

export type { Env } from './env';

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    const route = `${req.method} ${url.pathname}`;

    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          'Access-Control-Allow-Methods': ALLOWED_METHODS,
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': String(PREFLIGHT_MAX_AGE_SECONDS),
        },
      });
    }
    if (route === 'POST /reports') return handleReport(req, env, cors);

    const needsKey = route === 'GET /transfers' || route === 'GET /schedule' || route === 'GET /fastexit';
    if (!needsKey) return json({ error: 'not found' }, 404, cors);
    if (!env.SERVICE_KEY) return json({ error: 'SERVICE_KEY secret is not configured' }, 500, cors);
    return route === 'GET /transfers' ? handleTransfers(env, ctx, cors) : handleSeoul(req, env, ctx, cors);
  },
};
