/** 빠른 환승 원본 행 다듬기 */
import type { Transfer } from '../api/transfers';
import { REGION_OPERATOR } from '../constants/lines';
import { DIAGRAMS, hasStation } from './diagram';
import { FIXES } from './fixes';
import { fromKey, keyOf, sameStation, toKey } from './keys';

/** 원본 바로잡기 + 제보로 고친 자리 반영 */
export function fixTransferStations(items: Transfer[]): Transfer[] {
  return applySpotFixes(fixStationNames(items));
}

/**
 * 원본에서 환승역 대신 타는 역이 적힌 행 바로잡기.
 * 예: 경의중앙 서강대 → 1호선·4호선·공항철도 (서울역 방면). 서강대에는 그 노선들이 없고 실제 환승은 종착 서울역에서 한다.
 * 환승할 노선도에 역이 없고, 종착역이 양쪽 노선도에 모두 있을 때만 종착역을 환승역으로 쓴다
 */
function fixStationNames(items: Transfer[]): Transfer[] {
  return items.map((r) => {
    const to = toKey(r);
    if (!DIAGRAMS[to] || hasStation(to, r.station) || !r.terminus) return r;
    if (hasStation(to, r.terminus) && hasStation(fromKey(r), r.terminus)) return { ...r, station: r.terminus };
    return r;
  });
}

/** 같은 출발 노선·역·방면·갈아탈 노선·다음 역의 자리를 제보 값으로 바꾸거나 새로 넣는다 */
function applySpotFixes(items: Transfer[]): Transfer[] {
  let out = items;
  for (const f of FIXES) {
    if (f.kind !== 'spot') continue;
    const from = keyOf(f.region, f.line);
    const to = keyOf(f.toRegion, f.toLine);
    const hit = (r: Transfer) =>
      fromKey(r) === from &&
      toKey(r) === to &&
      sameStation(r.station, f.station) &&
      sameStation(r.terminus, f.terminus) &&
      sameStation(r.toNextStation, f.toNextStation);
    const old = out.find(hit);
    out = out.filter((r) => !hit(r));
    out.push({
      operator: old?.operator ?? REGION_OPERATOR[f.region] ?? '',
      line: f.line,
      station: f.station,
      terminus: f.terminus,
      toOperator: old?.toOperator ?? REGION_OPERATOR[f.toRegion] ?? '',
      toLine: f.toLine,
      toNextStation: f.toNextStation,
      transferBase: old?.transferBase ?? '',
      car: f.car,
      door: f.door,
      issue: f.issue,
    });
  }
  return out;
}

/** "칸-문" 문자열로 중복 없이, 칸·문 순서대로 */
export function uniqueSpots(rows: Transfer[]): string[] {
  const spots = rows
    .filter((r) => r.car != null && r.door != null)
    .map((r) => [r.car!, r.door!] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([c, d]) => `${c}-${d}`);
  return [...new Set(spots)];
}

/** "4-2" → "4번째 칸 2번 문" */
export function cellTitle(cell: string): string {
  const [car, door] = cell.split('-');
  return `${car}번째 칸 ${door}번 문`;
}
