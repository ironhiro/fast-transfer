import type { Transfer } from '../../api/transfers';
import { dirChoices } from '../../lib/diagram';
import type { ColumnLink } from '../../lib/lineColumn';
import { walkTime } from '../../lib/walks';
import { ReportButton } from '../report/ReportProvider';
import { Spots } from '../Spots';
import { TrainTimes } from '../TrainTimes';
import { WalkLine } from '../WalkLine';

/** 이 역에서 다음 노선(next)으로 갈아타기: 걷는 시간, 빠른 환승 자리, 다음 열차. rows 가 없으면 자리를 아직 모르는 역 */
export function NextLineSpots({ lineKey, station, next, rows }: { lineKey: string; station: string; next: ColumnLink; rows?: Transfer[] }) {
  const walk = <WalkLine from={lineKey} to={next.key} station={station} toLabel={next.label} />;
  const trains = <TrainTimes lineKey={next.key} station={station} walk={walkTime(lineKey, next.key, station)?.minutes} />;
  if (rows) return <Spots rows={rows} head={walk} foot={trains} />;
  return (
    <div className="spots pending">
      {walk}
      <p>빠른 환승 정보는 추후 제공 예정이에요.</p>
      <ReportButton
        draft={{
          kind: 'spot',
          fromKey: lineKey,
          toKey: next.key,
          station,
          context: `→ ${next.label} 갈아타기`,
          terminus: dirChoices(lineKey, station, 'terminus'),
          toNext: dirChoices(next.key, station, 'next'),
        }}
      >
        알고 계시면 자리 제보
      </ReportButton>
      {trains}
    </div>
  );
}
