/**
 * 국토교통부_철도역 빠른 환승 정보 (공공데이터포털 15151816) 프록시.
 *
 * - serviceKey 는 Worker secret(SERVICE_KEY)에만 존재 → 프런트 번들에 노출되지 않음
 *   (웹의 VITE_ 변수는 번들에 공개되므로 키를 두지 않는다. 오류 응답·로그에도 키를 싣지 않는다)
 * - 원본 API 는 page/perPage 만 지원하므로 전체를 받아 정규화한 뒤 캐시
 * - 스냅샷이 바뀌면 uddi 경로와 필드명이 달라질 수 있어 DATASET_UDDI(var)와 normalize()로 흡수
 */

import { json } from './http';
import { handleReport } from './report';

export interface Env {
  SERVICE_KEY: string;
  DATASET_UDDI: string;
  ALLOWED_ORIGINS: string; // 콤마 구분. 예: "https://user.github.io,http://localhost:5173"
  CACHE_TTL_SECONDS?: string;
  // 제보 (/reports)
  GITHUB_REPO?: string; // 예: "ironhiro/fast-transfer"
  GITHUB_TOKEN?: string; // secret. 이 저장소 Issues 쓰기 권한만
  TURNSTILE_SECRET?: string; // secret
  REPORT_DRY_RUN?: string; // "1" 이면 이슈를 만들지 않고 만들 내용을 돌려줌 (로컬 시험용)
  REPORT_LIMITER?: RateLimit;
}

export interface Transfer {
  operator: string; // 철도운영기관명
  line: string; // 노선명 (현재 타고 있는 노선)
  station: string; // 역명 (환승역)
  terminus: string; // 종착역명 (현재 열차 진행 방면)
  toOperator: string; // 환승철도운영기관(명)
  toLine: string; // 환승선(명)
  toNextStation: string; // 환승이후역명
  transferBase: string; // 환승기점역명 (의미 확인 필요)
  car: number | null; // 차량순서
  door: number | null; // 차량출입문번호
}

const API_BASE = 'https://api.odcloud.kr/api/15151816/v1/';
const PER_PAGE = 1000;
const MAX_PAGES = 50;

type Raw = Record<string, unknown>;

/** 스냅샷마다 다른 필드명을 첫 번째로 존재하는 키로 흡수 */
function pick(r: Raw, ...keys: string[]): string {
  for (const k of keys) {
    const v = r[k];
    if (v !== undefined && v !== null) return String(v).trim();
  }
  return '';
}

function pickInt(r: Raw, ...keys: string[]): number | null {
  const s = pick(r, ...keys);
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function normalize(r: Raw): Transfer {
  return {
    operator: pick(r, '철도운영기관명'),
    line: pick(r, '노선명'),
    station: pick(r, '역명'),
    terminus: pick(r, '종착역명'),
    toOperator: pick(r, '환승철도운영기관', '환승철도운영기관명'),
    toLine: pick(r, '환승선명', '환승선'),
    toNextStation: pick(r, '환승이후역명'),
    transferBase: pick(r, '환승기점역명'),
    car: pickInt(r, '차량순서'),
    door: pickInt(r, '차량출입문번호'),
  };
}

/** Decoding 키(base64)에는 % 가 없으므로, % 가 있으면 Encoding 키로 보고 한 번 디코딩 */
export function decodeServiceKey(key: string): string {
  const k = key.trim();
  if (!k.includes('%')) return k;
  try {
    return decodeURIComponent(k);
  } catch {
    return k;
  }
}

class UpstreamError extends Error {
  constructor(readonly status: number) {
    super(`upstream ${status}`);
  }
}

/** 로그·응답에 인증키(원문/디코딩/인코딩 형태)가 섞이지 않게 가림 */
export function redact(text: string, env: Pick<Env, 'SERVICE_KEY'>): string {
  const raw = env.SERVICE_KEY?.trim();
  if (!raw) return text;
  const decoded = decodeServiceKey(raw);
  let out = text;
  for (const k of new Set([raw, decoded, encodeURIComponent(decoded)])) out = out.split(k).join('***');
  return out;
}

async function fetchPage(env: Env, page: number) {
  const url = new URL(API_BASE + env.DATASET_UDDI);
  url.searchParams.set('page', String(page));
  url.searchParams.set('perPage', String(PER_PAGE));
  url.searchParams.set('returnType', 'JSON');
  // URLSearchParams 가 인코딩하므로 Decoding 키가 필요. Encoding 키(% 포함)가 들어와도 동작하도록 풀어서 넣음
  url.searchParams.set('serviceKey', decodeServiceKey(env.SERVICE_KEY));

  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    // 원본 응답 본문은 로그에만 남기고(키는 가림) 브라우저에는 상태 코드만 보낸다
    const body = (await res.text()).slice(0, 200);
    console.error(`upstream ${res.status}: ${redact(body, env)}`);
    throw new UpstreamError(res.status);
  }
  return (await res.json()) as { totalCount: number; currentCount: number; data: Raw[] };
}

async function fetchAll(env: Env): Promise<Transfer[]> {
  const out: Transfer[] = [];
  let received = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await fetchPage(env, page);
    received += body.data.length;
    out.push(...body.data.map(normalize));
    if (body.data.length === 0 || received >= body.totalCount) break;
  }
  return dedupe(out);
}

/** 원본에 모든 필드가 같은 행이 섞여 있어(20261113 스냅샷 기준 34건) 한 번만 남김 */
function dedupe(items: Transfer[]): Transfer[] {
  const seen = new Set<string>();
  return items.filter((t) => {
    const k = JSON.stringify(t);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  return allowed.includes(origin)
    ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
    : {};
}


export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);

    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          'Access-Control-Allow-Methods': 'GET, POST',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      });
    }
    if (req.method === 'POST' && url.pathname === '/reports') {
      return handleReport(req, env, cors);
    }
    if (req.method !== 'GET' || url.pathname !== '/transfers') {
      return json({ error: 'not found' }, 404, cors);
    }
    if (!env.SERVICE_KEY) {
      return json({ error: 'SERVICE_KEY secret is not configured' }, 500, cors);
    }

    const ttl = Number(env.CACHE_TTL_SECONDS ?? 86400);
    // 캐시 키는 데이터셋 버전 기준 (Origin 과 무관하게 공유)
    const cacheKey = new Request(`https://cache.internal/transfers/${env.DATASET_UDDI}`);
    const cache = caches.default;

    let cached = await cache.match(cacheKey);
    if (!cached) {
      try {
        const items = await fetchAll(env);
        const payload = { dataset: env.DATASET_UDDI, fetchedAt: new Date().toISOString(), count: items.length, items };
        cached = json(payload, 200, { 'Cache-Control': `public, max-age=${ttl}` });
        ctx.waitUntil(cache.put(cacheKey, cached.clone()));
      } catch (e) {
        // 예외 메시지에 요청 URL(?serviceKey=...)이 들어갈 수 있어 그대로 내보내지 않는다
        if (!(e instanceof UpstreamError)) console.error(redact(String(e), env));
        const error = e instanceof UpstreamError ? `upstream ${e.status}` : 'upstream fetch failed';
        return json({ error }, 502, cors);
      }
    }

    const res = new Response(cached.body, cached);
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    res.headers.set('Cache-Control', 'public, max-age=3600');
    return res;
  },
};
