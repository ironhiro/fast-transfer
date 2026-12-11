/** 역 이름을 누르면 펼치는 빠른하차 자리: 공식(시설별) + 제보(방면별 출구) → 칸-문 */
import { groupBy } from '../lib/collections';
import { arrivalChoices } from '../lib/diagram';
import { exitsAt } from '../lib/fixes';
import { stationKey } from '../lib/keys';
import { hasFastExit } from '../lib/seoul';
import { Cell } from './Cells';
import { OfficialExits } from './OfficialExits';
import { ReportButton } from './report/ReportProvider';

export function ExitPanel({ lineKey, station }: { lineKey: string; station: string }) {
  const exits = exitsAt(lineKey, station);
  const choices = arrivalChoices(lineKey, station);
  const labelOf = (t: string) => choices.find((c) => stationKey(c.value) === stationKey(t))?.label ?? `${t} 방면 열차`;
  return (
    <div className="spots exits">
      <OfficialExits lineKey={lineKey} station={station} reported={exits.length > 0} />
      {exits.length === 0 && !hasFastExit(lineKey) && <p className="muted">빠른하차 정보가 아직 없어요.</p>}
      {[...groupBy(exits, (e) => e.terminus)].map(([t, list]) => (
        <div className="dir" key={t}>
          <div className="dir-head">{labelOf(t)}에서 · 출구 (제보)</div>
          {list.map((e) => (
            <div className="exit-row" key={e.exit}>
              <span>{e.exit}번 출구</span>
              <Cell cell={`${e.car}-${e.door}`} />
            </div>
          ))}
        </div>
      ))}
      <ReportButton draft={{ kind: 'exit', lineKey, station, context: '빠른하차', terminus: choices }}>빠른하차 제보</ReportButton>
    </div>
  );
}
