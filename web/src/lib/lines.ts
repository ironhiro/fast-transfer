/** 고를 수 있는 노선 목록 */
import type { Transfer } from '../api/transfers';
import { FULL_NAMES, REGION_ORDER } from '../constants/lines';
import { countBy, groupBy, ko, koNumeric } from './collections';
import { DIAGRAM_LINKS, DIAGRAMS } from './diagram';
import { fromKey, splitKey, toKey } from './keys';

export interface LineInfo {
  key: string;
  name: string;
  /** 빠른 환승 정보가 아직 없는 노선 */
  pending: boolean;
  /** 같은 노선명이 다른 권역에도 있으면 권역을 붙인 이름 (예: 1호선 (부산·울산권)) */
  label: string;
  region: string;
}

/** 빠른 환승 데이터에 나오는 노선 + 노선도만 있는 노선 */
export function collectLines(items: Transfer[]): Map<string, LineInfo> {
  const withData = new Set(items.flatMap((r) => [fromKey(r), toKey(r)]));
  const keys = [...new Set([...withData, ...Object.keys(DIAGRAMS).filter((k) => DIAGRAMS[k].spots === false)])];
  const regions = countBy(keys.map((k) => splitKey(k).line));
  return new Map(
    keys.map((key) => {
      const { region, line } = splitKey(key);
      const name = FULL_NAMES[line] ?? line;
      return [key, { key, name, label: regions.get(line)! > 1 ? `${name} (${region})` : name, region, pending: !withData.has(key) }];
    }),
  );
}

const regionRank = (r: string) => {
  const i = REGION_ORDER.indexOf(r);
  return i < 0 ? REGION_ORDER.length : i;
};

/** 권역 순서, 그다음 이름 (숫자는 크기 순) */
const byLabel = (a: LineInfo, b: LineInfo) => regionRank(a.region) - regionRank(b.region) || koNumeric(a.label, b.label);

/** 고를 수 있는 노선과, 갈아탈 때 쓰는 환승역 이름들 (첫 노선을 고를 때는 빈 배열) */
export interface LineOption {
  info: LineInfo;
  via: string[];
}

/** 타고 있는 노선으로 고를 수 있는 모든 노선 */
export function startOptions(items: Transfer[], lines: Map<string, LineInfo>): LineOption[] {
  const starts = new Set(items.map(fromKey));
  return [...lines.values()]
    .filter((l) => starts.has(l.key) || l.pending)
    .sort(byLabel)
    .map((info) => ({ info, via: [] }));
}

/** 고른 노선들(chain)의 마지막 노선에서 갈아탈 수 있는 노선. 이미 고른 노선은 뺀다 */
export function transferOptions(items: Transfer[], lines: Map<string, LineInfo>, chain: string[]): LineOption[] {
  const last = chain[chain.length - 1];
  const rows = groupBy(items.filter((r) => fromKey(r) === last), toKey);
  const via = new Map([...rows].map(([k, rs]) => [k, rs.map((r) => r.station)]));
  // 빠른 환승 정보가 없는 노선과는 노선도에서 함께 지나는 역으로
  for (const [k, names] of DIAGRAM_LINKS.get(last) ?? []) if (!via.has(k)) via.set(k, names);
  return [...via]
    .filter(([k]) => !chain.includes(k) && lines.has(k))
    .map(([k, names]) => ({ info: lines.get(k)!, via: [...new Set(names)].sort(ko) }))
    .sort((a, b) => byLabel(a.info, b.info));
}
