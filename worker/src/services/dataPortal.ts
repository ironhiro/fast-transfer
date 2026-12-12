/** 공공데이터포털 호출 공통: 주소·인증키, 오류 로그, 쪽 넘기기 */
import { LOG_SNIPPET } from '../constants';
import type { DataPortalEnv } from '../env';
import { decodeServiceKey, redact } from '../lib/serviceKey';

export function portalFetch(env: DataPortalEnv, address: string, params: Record<string, string | number>): Promise<Response> {
  const url = new URL(address);
  // URLSearchParams 가 인코딩하므로 Decoding 키가 필요. Encoding 키(% 포함)가 들어와도 동작하도록 풀어서 넣음
  for (const [k, v] of Object.entries({ ...params, serviceKey: decodeServiceKey(env.SERVICE_KEY) })) url.searchParams.set(k, String(v));
  return fetch(url.toString(), { headers: { Accept: 'application/json' } });
}

/** 원본 응답 본문은 로그에만, 키를 가리고 앞부분만 남긴다 */
export const logFailure = (env: DataPortalEnv, name: string, status: number, body: string) =>
  console.error(`${name} ${status}: ${redact(body.slice(0, LOG_SNIPPET), env)}`);

/** 전체 건수(total)를 채우거나 빈 쪽이 나올 때까지, 많아야 maxPages 쪽을 받아 모은다 */
export async function fetchPages<T>(maxPages: number, load: (page: number) => Promise<{ rows: T[]; total: number }>): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const { rows, total } = await load(page);
    out.push(...rows);
    if (!rows.length || out.length >= total) break;
  }
  return out;
}
