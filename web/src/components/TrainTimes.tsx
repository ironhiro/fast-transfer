/**
 * 갈아탈 노선에서 탈 수 있는 열차: 지금 + 걷는 시간 뒤의 다음 NEXT_TRAINS 대와 막차.
 * 서울교통공사 시간표 기준이라 지연은 반영되지 않는다
 */
import { fetchSchedule, type ScheduleTrain } from '../api/seoul';
import { LAST_TRAIN_WARN_MIN, NEXT_TRAINS } from '../constants/ui';
import { useData } from '../hooks/useData';
import { useNow } from '../hooks/useNow';
import { splitKey, stationKey } from '../lib/keys';
import { hasSchedule, scheduleDirTitle } from '../lib/seoul';
import { clock, toMin } from '../lib/time';

export function TrainTimes({ lineKey, station, walk }: { lineKey: string; station: string; walk?: number }) {
  const now = useNow();
  const { line } = splitKey(lineKey);
  const ok = hasSchedule(lineKey);
  const { data, error } = useData(ok ? () => fetchSchedule(line, station, now.day) : null, [line, station, now.day, ok]);
  if (!ok) return null;
  if (error) return <p className="trains-note muted">시간표를 불러오지 못했어요.</p>;
  const title = <div className="trains-title">{line} 다음 열차</div>;
  if (!data)
    return (
      <div className="trains loading" aria-busy>
        {title}
        <p className="trains-note muted">시간표 불러오는 중…</p>
      </div>
    );
  const from = now.min + (walk ?? 0);
  const dirs = data.dirs.filter((d) => d.trains.length);
  if (!dirs.length) return null;
  return (
    <div className="trains">
      {title}
      {dirs.map(({ dir, trains }) => {
        const next = trains.filter((tr) => toMin(tr.t) >= from).slice(0, NEXT_TRAINS);
        const last = trains[trains.length - 1];
        return (
          <div className="train-row" key={dir}>
            <span className="train-dir">{scheduleDirTitle(lineKey, station, dir, trains)}</span>
            <span className="train-list">
              {next.length ? (
                next.map((tr) => <TrainChip key={tr.t + tr.to} tr={tr} now={now.min} />)
              ) : (
                <span className="muted">오늘 운행 끝 · 첫차 {clock(trains[0].t)}</span>
              )}
            </span>
            {next.length > 0 && (
              <span className="train-last">
                막차 {clock(last.t)} {stationKey(last.to)}행{toMin(last.t) - from < LAST_TRAIN_WARN_MIN && <em> 곧 끊겨요</em>}
              </span>
            )}
          </div>
        );
      })}
      <p className="trains-note muted">
        {data.day} 시간표{walk !== undefined ? ` · 걸어서 ${walk}분 뒤 기준` : ''} · 지연 미반영
      </p>
    </div>
  );
}

function TrainChip({ tr, now }: { tr: ScheduleTrain; now: number }) {
  const left = toMin(tr.t) - now;
  return (
    <span className="train">
      <b>{clock(tr.t)}</b>
      <small>
        {stationKey(tr.to)}행{tr.x ? ' 급행' : ''} · {left <= 0 ? '곧' : `${left}분 뒤`}
      </small>
    </span>
  );
}
