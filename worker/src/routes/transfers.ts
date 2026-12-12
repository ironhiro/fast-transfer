/** GET /transfers — 빠른 환승 정보 전체. 데이터셋 버전마다 캐시한다 */
import type { TransfersResponse } from '@shared/api';
import { SERVER_CACHE_SECONDS } from '../constants';
import type { TransfersEnv } from '../env';
import { cached, toBrowser } from '../lib/http';
import type { RequestContext } from '../router';
import { fetchTransfers } from '../services/transfersApi';

export async function handleTransfers({ env, exec, cors }: RequestContext<TransfersEnv>): Promise<Response> {
  const ttl = Number(env.CACHE_TTL_SECONDS ?? SERVER_CACHE_SECONDS);
  const load = async (): Promise<TransfersResponse> => {
    const items = await fetchTransfers(env);
    return { dataset: env.DATASET_UDDI, fetchedAt: new Date().toISOString(), count: items.length, items };
  };
  // 캐시 키는 데이터셋 버전 기준 (Origin 과 무관하게 공유)
  return toBrowser(await cached(`transfers/${env.DATASET_UDDI}`, exec, load, ttl), cors);
}
