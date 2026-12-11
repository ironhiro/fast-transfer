import { walkTime } from '../lib/walks';
import { ReportButton } from './report/ReportProvider';

/** 걸어서 갈아타는 시간. 모르면 제보를 받는다 */
export function WalkLine({ from, to, station, toLabel }: { from: string; to: string; station: string; toLabel: string }) {
  const w = walkTime(from, to, station);
  return (
    <div className="walk">
      {w ? (
        <span>
          걸어서 <b>약 {w.minutes}분</b>
          {w.meters !== undefined && <small> · 최단 {w.meters}m</small>}
        </span>
      ) : (
        <>
          <span className="muted">걷는 시간 정보 없음</span>
          <ReportButton draft={{ kind: 'walk', fromKey: from, toKey: to, station, context: `→ ${toLabel} 환승 시간` }}>시간 제보</ReportButton>
        </>
      )}
    </div>
  );
}
