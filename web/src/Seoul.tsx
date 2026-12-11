/**
 * 서울교통공사 공공데이터로 보여 주는 것: 갈아탈 노선의 시간표(다음 열차·막차), 역의 공식 빠른하차 자리
 */
import { useEffect, useState } from 'react';
import { FASTEXIT_LINES, SCHEDULE_LINES, SERVICE_DAY_START_HOUR, fetchFastExit, fetchSchedule, type FastExitResponse, type ScheduleResponse, type ScheduleTrain } from './api';
import { DIAGRAMS, direction, dirLabel, loopDirName, splitKey, stationKey, type Run } from './lines';

/** 시간표에서 보여 주는 다음 열차 수 */
const NEXT_TRAINS = 2;
/** 막차까지 이만큼(분) 안 남았으면 '곧 끊겨요' */
const LAST_TRAIN_WARN_MIN = 30;
/** 다음 열차·남은 시간을 다시 계산하는 주기 */
const REFRESH_MS = 30_000;
/** 갈래가 나뉘는 역에서 방향 이름에 함께 적는 갈래: 가장 많은 쪽 열차 수의 이 비율 이상 */
const BRANCH_MIN_SHARE = 0.2;

const MIN_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MIN_PER_DAY = HOURS_PER_DAY * MIN_PER_HOUR;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const SUNDAY = 0;
const SATURDAY = 6;

const supports = (set: Set<string>, key: string) => {
  const { region, line } = splitKey(key);
  return region === '수도권' && set.has(line);
};
export const hasSchedule = (key: string) => supports(SCHEDULE_LINES, key);
export const hasFastExit = (key: string) => supports(FASTEXIT_LINES, key);

/* ---------- 시각 ---------- */

/** 지금 한국 시각을 운행일 기준으로(자정부터 분): 운행일 시작(새벽 3시) 전은 전날 운행의 24시 이후 */
function serviceNow(): { min: number; day: '평일' | '주말' } {
  const k = new Date(Date.now() + KST_OFFSET_MS);
  let min = k.getUTCHours() * MIN_PER_HOUR + k.getUTCMinutes();
  let dow = k.getUTCDay();
  if (min < SERVICE_DAY_START_HOUR * MIN_PER_HOUR) {
    min += MIN_PER_DAY;
    dow = (dow + 6) % 7; // 전날
  }
  return { min, day: dow === SUNDAY || dow === SATURDAY ? '주말' : '평일' };
}

/** "HH:MM" → 자정부터 분 */
const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * MIN_PER_HOUR + m;
};
/** 24:46 → 00:46 */
const clock = (t: string) => {
  const [h, m] = t.split(':');
  return `${String(Number(h) % HOURS_PER_DAY).padStart(2, '0')}:${m}`;
};

/** REFRESH_MS 마다 다시 그린다 */
function useNow() {
  const [now, setNow] = useState(serviceNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serviceNow()), REFRESH_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** 공공데이터를 불러오는 동안·실패했을 때의 상태까지 */
function useData<T>(load: (() => Promise<T>) | null, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: boolean }>({});
  useEffect(() => {
    if (!load) return;
    let alive = true;
    setState({});
    load().then(
      (data) => alive && setState({ data }),
      () => alive && setState({ error: true }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/* ---------- 방향 이름 ---------- */

const indexIn = (run: Run, name: string) => run.stations.findIndex((s) => stationKey(s) === stationKey(name));

/** station 에서 d 방향 다음 역 */
function neighbor(run: Run, station: string, d: 'f' | 'b'): string | null {
  const i = indexIn(run, station);
  const n = run.stations.length;
  const j = run.loop ? (i + (d === 'f' ? 1 : -1) + n) % n : i + (d === 'f' ? 1 : -1);
  return i < 0 || j < 0 || j >= n ? null : run.stations[j];
}

/**
 * 시간표의 상행/하행·내선/외선을 사람이 읽는 방향으로.
 * 순환선 역은 외선·내선순환, 나머지는 열차 행선지가 있는 갈래에서 다음 역을 세어 가장 많은 쪽들
 */
function dirTitle(key: string, station: string, dir: string, trains: ScheduleTrain[]): string {
  const runs = DIAGRAMS[key]?.runs ?? [];
  const loop = runs.find((r) => r.loop && r.dirs && indexIn(r, station) >= 0);
  if (loop && (dir === '내선' || dir === '외선')) {
    const d = loop.dirs!.indexOf(`${dir}순환`) === 0 ? 'f' : 'b';
    const nb = neighbor(loop, station, d);
    return nb ? `${dirLabel(loop, d)} (${nb} 방향)` : dirLabel(loop, d);
  }
  const count = new Map<string, number>();
  for (const tr of trains) {
    const run = runs.find((r) => !r.loop && indexIn(r, station) >= 0 && indexIn(r, tr.to) >= 0);
    const d = run && direction(run, station, tr.to);
    const nb = run && d && neighbor(run, station, d);
    if (nb) count.set(nb, (count.get(nb) ?? 0) + 1);
  }
  const top = [...count].sort((a, b) => b[1] - a[1]);
  if (!top.length) {
    // 행선지가 노선도 밖(예: 수인분당 왕십리 → 청량리)이면 가장 많은 행선지로
    const dest = new Map<string, number>();
    for (const tr of trains) dest.set(stationKey(tr.to), (dest.get(stationKey(tr.to)) ?? 0) + 1);
    const best = [...dest].sort((a, b) => b[1] - a[1])[0];
    return best ? `${best[0]} 방면` : dir;
  }
  // 갈래가 나뉘는 역은 열차가 꽤 다니는 쪽만 함께 적는다
  const shown = top.filter(([, c]) => c >= top[0][1] * BRANCH_MIN_SHARE).map(([s]) => s);
  return `${shown.join('·')} 방향`;
}

/* ---------- 시간표 ---------- */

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

/**
 * 갈아탈 노선에서 탈 수 있는 열차: 지금 + 걷는 시간 뒤의 다음 NEXT_TRAINS 대와 막차.
 * 시간표 기준이라 지연은 반영되지 않는다
 */
export function TrainTimes({ lineKey, station, walk }: { lineKey: string; station: string; walk?: number }) {
  const now = useNow();
  const { line } = splitKey(lineKey);
  const ok = hasSchedule(lineKey);
  const { data, error } = useData<ScheduleResponse>(ok ? () => fetchSchedule(line, station, now.day) : null, [line, station, now.day, ok]);
  if (!ok) return null;
  if (error) return <p className="trains-note muted">시간표를 불러오지 못했어요.</p>;
  if (!data) return <p className="trains-note muted">시간표 불러오는 중…</p>;
  const from = now.min + (walk ?? 0);
  const dirs = data.dirs.filter((d) => d.trains.length);
  if (!dirs.length) return null;
  return (
    <div className="trains">
      <div className="trains-title">{line} 다음 열차</div>
      {dirs.map(({ dir, trains }) => {
        const next = trains.filter((tr) => toMin(tr.t) >= from).slice(0, NEXT_TRAINS);
        const last = trains[trains.length - 1];
        return (
          <div className="train-row" key={dir}>
            <span className="train-dir">{dirTitle(lineKey, station, dir, trains)}</span>
            <span className="train-list">
              {next.length ? (
                next.map((tr) => <TrainChip key={tr.t + tr.to} tr={tr} now={now.min} />)
              ) : (
                <span className="muted">
                  오늘 운행 끝 · 첫차 {clock(trains[0].t)}
                </span>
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

/* ---------- 공식 빠른하차 ---------- */

const FAC_ORDER = ['엘리베이터', '에스컬레이터', '계단'];

/** 역의 공식 빠른하차 자리: 열차 방향 × 시설(엘리베이터·에스컬레이터·계단) → 칸-문 */
export function OfficialExits({ lineKey, station, reported }: { lineKey: string; station: string; reported: boolean }) {
  const { line } = splitKey(lineKey);
  const ok = hasFastExit(lineKey);
  const { data, error } = useData<FastExitResponse>(ok ? () => fetchFastExit(line, station) : null, [line, station, ok]);
  if (!ok) return null;
  if (error) return <p className="muted">공식 빠른하차 정보를 불러오지 못했어요.</p>;
  if (!data) return <p className="muted">빠른하차 불러오는 중…</p>;
  // 1호선 코레일 구간 등은 공식 자리가 없다
  if (!data.rows.length) return reported ? null : <p className="muted">빠른하차 정보가 아직 없어요.</p>;
  const groups = new Map<string, Map<string, Set<string>>>();
  for (const r of data.rows) {
    const g = r.toward || r.ud;
    if (!groups.has(g)) groups.set(g, new Map());
    const facs = groups.get(g)!;
    if (!facs.has(r.fac)) facs.set(r.fac, new Set());
    facs.get(r.fac)!.add(r.cell);
  }
  const title = (g: string) => {
    if (g === '상행' || g === '하행') return `${g} 열차에서`;
    const loop = loopDirName(lineKey, station, g);
    return loop ? `${loop} (${g} 방향) 열차에서` : `${g} 방향 열차에서`;
  };
  const byCell = (a: string, b: string) => a.localeCompare(b, 'ko', { numeric: true });
  return (
    <>
      {[...groups].map(([g, facs]) => (
        <div className="dir" key={g}>
          <div className="dir-head">{title(g)}</div>
          {[...facs]
            .sort((a, b) => FAC_ORDER.indexOf(a[0]) - FAC_ORDER.indexOf(b[0]))
            .map(([fac, cells]) => (
              <div className="exit-row" key={fac}>
                <span>{fac}</span>
                <span className="cells">
                  {[...cells].sort(byCell).map((c) => (
                    <b className="cell" key={c} title={`${c.split('-')[0]}번째 칸 ${c.split('-')[1]}번 문`}>
                      {c}
                    </b>
                  ))}
                </span>
              </div>
            ))}
        </div>
      ))}
      <p className="trains-note muted">공식: 서울교통공사 빠른하차정보 (승강장에서 가까운 시설)</p>
    </>
  );
}
