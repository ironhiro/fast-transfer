/** 고를 수 있는 노선 목록 */
import type { Transfer } from '../api/transfers';
import { FULL_NAMES, REGION_ORDER } from '../constants/lines';
import { DIAGRAMS } from './diagram';
import { fromKey, splitKey, toKey } from './keys';

export interface LineInfo {
  key: string;
  name: string;
  /** 빠른 환승 정보가 아직 없는 노선 */
  pending?: boolean;
  /** 같은 노선명이 다른 권역에도 있으면 권역을 붙인 이름 (예: 1호선 (부산·울산권)) */
  label: string;
  region: string;
}

/** 빠른 환승 데이터에 나오는 노선 + 노선도만 있는 노선 */
export function collectLines(items: Transfer[]): Map<string, LineInfo> {
  const keys = new Set<string>();
  for (const r of items) {
    keys.add(fromKey(r));
    keys.add(toKey(r));
  }
  const withData = new Set(keys);
  for (const [k, d] of Object.entries(DIAGRAMS)) if (d.spots === false) keys.add(k);
  const regions = new Map<string, number>();
  for (const k of keys) {
    const { line } = splitKey(k);
    regions.set(line, (regions.get(line) ?? 0) + 1);
  }
  const out = new Map<string, LineInfo>();
  for (const k of keys) {
    const { region, line } = splitKey(k);
    const name = FULL_NAMES[line] ?? line;
    out.set(k, {
      key: k,
      name,
      label: (regions.get(line) ?? 0) > 1 ? `${name} (${region})` : name,
      region,
      ...(withData.has(k) ? {} : { pending: true }),
    });
  }
  return out;
}

export const regionRank = (r: string) => {
  const i = REGION_ORDER.indexOf(r);
  return i < 0 ? REGION_ORDER.length : i;
};

/** 권역 순서, 그다음 이름 (숫자는 크기 순) */
export const byLabel = (a: LineInfo, b: LineInfo) =>
  regionRank(a.region) - regionRank(b.region) || a.label.localeCompare(b.label, 'ko', { numeric: true });
