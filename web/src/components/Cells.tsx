import type { Transfer } from '../api/transfers';
import { cellTitle, uniqueSpots } from '../lib/transfers';

/** 칸-문 자리 하나 */
export function Cell({ cell }: { cell: string }) {
  return (
    <b className="cell" title={cellTitle(cell)}>
      {cell}
    </b>
  );
}

/** 빠른 환승 행들의 칸-문 자리 (중복 없이) */
export function Cells({ rows }: { rows: Transfer[] }) {
  const cells = uniqueSpots(rows);
  return (
    <span className="cells">
      {cells.length ? cells.map((c) => <Cell key={c} cell={c} />) : <span className="muted">위치 정보 없음</span>}
    </span>
  );
}
