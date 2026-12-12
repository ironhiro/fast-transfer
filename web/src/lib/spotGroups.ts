/** 빠른 환승 행들을 화면에 보일 묶음으로: 이 노선의 방면 × 갈아탄 노선의 방향 → 칸-문 */
import type { Transfer } from '../api/transfers';
import { emptyLast, getOrMake, groupBy } from './collections';
import { loopDirName } from './diagram';
import { fromKey, stationKey, toKey } from './keys';
import type { ReportDraft } from './reportDraft';
import { uniqueSpots } from './transfers';

/** 방향을 알 수 없는 행에 붙일 문구 (같은 노선 안 갈아타기에서 씀) */
export type TowardFallback = (r: Transfer) => string;

/** 자리가 같은 방향끼리 합친 한 줄 */
export interface SpotLine {
  /** 칸-문들. 묶음 안에서 겹치지 않는다 */
  id: string;
  towards: string[];
  rows: Transfer[];
  draft: ReportDraft;
}
/** 타고 있는 열차의 방면 하나 */
export interface SpotGroup {
  terminus: string;
  head: string;
  lines: SpotLine[];
}

export function spotGroups(rows: Transfer[], fallback?: TowardFallback): SpotGroup[] {
  const byTerminus = groupBy(rows, (r) => r.terminus);
  return [...byTerminus.keys()].sort(emptyLast).map((terminus) => {
    const group = byTerminus.get(terminus)!;
    // 갈아탄 뒤 방향마다 자리를 구하고, 자리가 같은 방향끼리 한 줄로 합침
    const byNext = groupBy(group, (r) => `${r.toNextStation}|${r.transferBase}`);
    const byCells = new Map<string, { towards: string[]; rows: Transfer[] }>();
    for (const key of [...byNext.keys()].sort(emptyLast)) {
      const rs = byNext.get(key)!;
      const cells = uniqueSpots(rs).join(' ');
      const line = getOrMake(byCells, cells, () => ({ towards: [], rows: [] }));
      line.towards.push(towardText(rs, fallback));
      line.rows.push(...rs);
    }
    return {
      terminus,
      head: headText(group[0], terminus),
      lines: [...byCells].map(([id, line]) => ({ id, ...line, draft: spotDraft(line.rows, headText(line.rows[0], terminus), fallback) })),
    };
  });
}

/** 갈아탄 뒤 방향 문구: "종각 방향", 환승기점이 다르면 "(청량리 방면)" 덧붙임 */
function towardText(rs: Transfer[], fallback?: TowardFallback): string {
  const next = rs[0].toNextStation;
  const base = rs.find((r) => r.transferBase)?.transferBase ?? '';
  if (!next) return base ? `${base} 방면` : fallback?.(rs[0]) || '방향 정보 없음';
  // 갈아탈 노선이 순환선이면 외선·내선순환으로
  const loop = loopDirName(toKey(rs[0]), rs[0].station, next);
  if (loop) return `${loop} (${next} 방향)`;
  return base && stationKey(base) !== stationKey(next) ? `${next} 방향 (${base} 방면)` : `${next} 방향`;
}

/** 타고 있는 열차 방면: 순환선이면 '외선순환 (영등포구청 방면) 열차에서' */
function headText(r: Transfer, t: string): string {
  if (!t) return '방면 정보 없음';
  const loop = loopDirName(fromKey(r), r.station, t);
  return loop ? `${loop} (${t} 방면) 열차에서` : `${t} 방면 열차에서`;
}

/** 빠른 환승 자리 제보 양식: 이 줄의 방면과 갈아탄 뒤 방향들 */
function spotDraft(rs: Transfer[], head: string, fallback?: TowardFallback): ReportDraft {
  const r = rs[0];
  return {
    kind: 'spot',
    fromKey: fromKey(r),
    toKey: toKey(r),
    station: r.station,
    context: `${head} → ${r.toLine}`,
    terminus: [{ label: head.replace(/에서$/, ''), value: r.terminus }],
    toNext: [...groupBy(rs, (x) => x.toNextStation)].map(([value, [first]]) => ({ value, label: towardText([first], fallback) })),
    car: r.car ?? undefined,
    door: r.door ?? undefined,
  };
}
