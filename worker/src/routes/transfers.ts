/**
 * GET /transfers — 국토교통부_철도역 빠른 환승 정보 (공공데이터포털 15151816) 전체.
 *
 * - 원본 API 는 page/perPage 만 지원하므로 전체를 받아 정규화한 뒤 캐시
 * - 스냅샷이 바뀌면 uddi 경로와 필드명이 달라질 수 있어 DATASET_UDDI(var)와 normalize()로 흡수
 */
import { LOG_SNIPPET, PER_PAGE, SERVER_CACHE_SECONDS, TRANSFERS_API, TRANSFERS_MAX_PAGES } from '../constants';
import type { Cors, Env } from '../env';
import { cached, json, toBrowser } from '../lib/http';
import { decodeServiceKey, redact, UpstreamError } from '../lib/serviceKey';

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

async function fetchPage(env: Env, page: number) {
  const url = new URL(TRANSFERS_API + env.DATASET_UDDI);
  url.searchParams.set('page', String(page));
  url.searchParams.set('perPage', String(PER_PAGE));
  url.searchParams.set('returnType', 'JSON');
  // URLSearchParams 가 인코딩하므로 Decoding 키가 필요. Encoding 키(% 포함)가 들어와도 동작하도록 풀어서 넣음
  url.searchParams.set('serviceKey', decodeServiceKey(env.SERVICE_KEY));

  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    // 원본 응답 본문은 로그에만 남기고(키는 가림) 브라우저에는 상태 코드만 보낸다
    const body = (await res.text()).slice(0, LOG_SNIPPET);
    console.error(`upstream ${res.status}: ${redact(body, env)}`);
    throw new UpstreamError(res.status);
  }
  return (await res.json()) as { totalCount: number; currentCount: number; data: Raw[] };
}

async function fetchAll(env: Env): Promise<Transfer[]> {
  const out: Transfer[] = [];
  let received = 0;
  for (let page = 1; page <= TRANSFERS_MAX_PAGES; page++) {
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

export async function handleTransfers(env: Env, ctx: ExecutionContext, cors: Cors): Promise<Response> {
  const ttl = Number(env.CACHE_TTL_SECONDS ?? SERVER_CACHE_SECONDS);
  try {
    // 캐시 키는 데이터셋 버전 기준 (Origin 과 무관하게 공유)
    const res = await cached(
      `transfers/${env.DATASET_UDDI}`,
      ctx,
      async () => {
        const items = await fetchAll(env);
        return { dataset: env.DATASET_UDDI, fetchedAt: new Date().toISOString(), count: items.length, items };
      },
      ttl,
    );
    return toBrowser(res, cors);
  } catch (e) {
    // 예외 메시지에 요청 URL(?serviceKey=...)이 들어갈 수 있어 그대로 내보내지 않는다
    if (!(e instanceof UpstreamError)) console.error(redact(String(e), env));
    const error = e instanceof UpstreamError ? `upstream ${e.status}` : 'upstream fetch failed';
    return json({ error }, 502, cors);
  }
}
