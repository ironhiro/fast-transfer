/**
 * 국토교통부_철도역 빠른 환승 정보 (공공데이터포털 15151816)
 *
 * - 원본 API 는 page/perPage 만 지원하므로 전체를 받아 정규화한다
 * - 스냅샷이 바뀌면 uddi 경로와 필드명이 달라질 수 있어 DATASET_UDDI(var)와 normalize()로 흡수
 */
import type { Transfer } from '@shared/api';
import { PER_PAGE, TRANSFERS_API, TRANSFERS_MAX_PAGES } from '../constants';
import type { TransfersEnv } from '../env';
import { UpstreamError } from '../lib/errors';
import { fetchPages, logFailure, portalFetch } from './dataPortal';

type Raw = Record<string, unknown>;

/** 스냅샷마다 다른 필드명을 첫 번째로 존재하는 키로 흡수 */
const pick = (r: Raw, ...keys: string[]) => String(keys.map((k) => r[k]).find((v) => v != null) ?? '').trim();

function pickInt(r: Raw, key: string): number | null {
  const n = Number(pick(r, key) || NaN);
  return Number.isFinite(n) ? n : null;
}

const normalize = (r: Raw): Transfer => ({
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
});

/** 빠른 환승 정보 전체를 받아 정리한다 */
export async function fetchTransfers(env: TransfersEnv): Promise<Transfer[]> {
  const items = await fetchPages(TRANSFERS_MAX_PAGES, async (page) => {
    const res = await portalFetch(env, TRANSFERS_API + env.DATASET_UDDI, { page, perPage: PER_PAGE, returnType: 'JSON' });
    if (!res.ok) {
      logFailure(env, 'upstream', res.status, await res.text());
      throw new UpstreamError(`upstream ${res.status}`);
    }
    const { data, totalCount } = (await res.json()) as { data: Raw[]; totalCount: number };
    return { rows: data.map(normalize), total: totalCount };
  });
  // 원본에 모든 필드가 같은 행이 섞여 있어(20261113 스냅샷 기준 34건) 한 번만 남김
  return [...new Map(items.map((t) => [JSON.stringify(t), t])).values()];
}
