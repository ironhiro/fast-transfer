/** 빠른 환승 자리: 이 노선의 방면 × 갈아탄 노선의 방향 → 칸-문 */
import type { ReactNode } from 'react';
import type { Transfer } from '../api/transfers';
import { emptyLast, groupBy } from '../lib/collections';
import { loopDirName } from '../lib/diagram';
import { fromKey, stationKey, toKey } from '../lib/keys';
import { uniqueSpots } from '../lib/transfers';
import { Cells } from './Cells';
import { ReportButton } from './report/ReportProvider';
import type { ReportDraft } from './report/types';

/** 방향을 알 수 없는 행에 붙일 문구 (같은 노선 안 갈아타기에서 씀) */
export type TowardFallback = (r: Transfer) => string;

/**
 * head: 맨 위(걷는 시간 등), foot: 맨 아래(다음 열차 등)
 */
export function Spots({ rows, fallback, head, foot }: { rows: Transfer[]; fallback?: TowardFallback; head?: ReactNode; foot?: ReactNode }) {
  const byTerminus = groupBy(rows, (r) => r.terminus);
  const terms = [...byTerminus.keys()].sort(emptyLast);
  return (
    <div className="spots">
      {head}
      {terms.map((t) => {
        // 갈아탄 뒤 방향마다 자리를 구하고, 자리가 같은 방향끼리 한 줄로 합침
        const byNext = groupBy(byTerminus.get(t)!, (r) => `${r.toNextStation}|${r.transferBase}`);
        const byCells = new Map<string, { towards: string[]; rows: Transfer[] }>();
        for (const key of [...byNext.keys()].sort(emptyLast)) {
          const rs = byNext.get(key)!;
          const cells = uniqueSpots(rs).join(' ');
          if (!byCells.has(cells)) byCells.set(cells, { towards: [], rows: [] });
          byCells.get(cells)!.towards.push(towardText(rs, fallback));
          byCells.get(cells)!.rows.push(...rs);
        }
        return (
          <div className="dir" key={t}>
            <div className="dir-head">{headText(byTerminus.get(t)![0], t)}</div>
            {[...byCells].map(([cells, { towards, rows: rs }]) => (
              <div className="dir-row" key={cells}>
                <span className="toward">
                  {towards.map((tw) => (
                    <span key={tw}>→ {tw}</span>
                  ))}
                </span>
                <span className="cells-line">
                  <Cells rows={rs} />
                  <ReportButton draft={spotDraft(rs, headText(rs[0], t), fallback)} />
                </span>
              </div>
            ))}
          </div>
        );
      })}
      {foot}
    </div>
  );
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
  const toNext = new Map<string, string>();
  for (const x of rs) if (!toNext.has(x.toNextStation)) toNext.set(x.toNextStation, towardText([x], fallback));
  return {
    kind: 'spot',
    fromKey: fromKey(r),
    toKey: toKey(r),
    station: r.station,
    context: `${head} → ${r.toLine}`,
    terminus: [{ label: head.replace(/에서$/, ''), value: r.terminus }],
    toNext: [...toNext].map(([value, label]) => ({ value, label })),
    car: r.car ?? undefined,
    door: r.door ?? undefined,
  };
}
