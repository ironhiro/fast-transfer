import type { Transfer } from '../../api/transfers';
import { withRo } from '../../lib/korean';
import { indexIn, type Run } from '../../lib/run';
import { Spots } from '../Spots';

/** 지선 표시가 없는 같은 노선 갈아타기 (데이터에만 있는 경우) */
export function SelfSpots({ rows, runs }: { rows: Transfer[]; runs: Run[] }) {
  const here = runs.filter((run) => indexIn(run, rows[0].station) >= 0);
  const labelsOf = (rs: Run[]) => rs.flatMap((run) => run.label || []);
  const labels = labelsOf(here);
  // 방향 정보가 없는 행은 타고 온 열차의 종착역이 없는 갈래로 갈아타는 것
  const fallback = (r: Transfer) => {
    const to = labelsOf(here.filter((run) => indexIn(run, r.terminus) < 0));
    return to.length ? withRo(to.join(' · ')) : '';
  };
  return (
    <details className="self-spots">
      <summary>
        <span className="tag">⇄ {labels.length > 1 ? labels.join(' ↔ ') : '같은 노선'} 갈아타기</span>
      </summary>
      <Spots rows={rows} fallback={fallback} />
    </details>
  );
}
