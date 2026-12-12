/** 서울교통공사 시간표·빠른하차: 지원 노선, 방향 이름 */
import type { ScheduleTrain } from '../api/seoul';
import { METRO_REGION } from '../constants/lines';
import { FASTEXIT_LINES, LOOP_DIRS, LOOP_SUFFIX, SCHEDULE_LINES, UP_DOWN } from '../constants/seoul';
import { BRANCH_MIN_SHARE } from '../constants/ui';
import { countBy } from './collections';
import { loopDirName, runsAt } from './diagram';
import { splitKey, stationKey } from './keys';
import { direction, dirLabel, indexIn, neighbor } from './run';

const supports = (set: Set<string>, key: string) => {
  const { region, line } = splitKey(key);
  return region === METRO_REGION && set.has(line);
};
export const hasSchedule = (key: string) => supports(SCHEDULE_LINES, key);
export const hasFastExit = (key: string) => supports(FASTEXIT_LINES, key);

/** 값마다 [값, 개수], 많은 순 */
const mostCommon = (xs: string[]) => [...countBy(xs)].sort((a, b) => b[1] - a[1]);

/**
 * 시간표의 상행/하행·내선/외선을 사람이 읽는 방향으로.
 * 순환선 역은 외선·내선순환, 나머지는 열차 행선지가 있는 갈래에서 다음 역을 세어 가장 많은 쪽들
 */
export function scheduleDirTitle(key: string, station: string, dir: string, trains: ScheduleTrain[]): string {
  const runs = runsAt(key, station);
  const loop = runs.find((r) => r.loop && r.dirs);
  if (loop && LOOP_DIRS.includes(dir)) {
    const d = loop.dirs!.indexOf(`${dir}${LOOP_SUFFIX}`) === 0 ? 'f' : 'b';
    const nb = neighbor(loop, station, d);
    return nb ? `${dirLabel(loop, d)} (${nb} 방향)` : dirLabel(loop, d);
  }
  const nextStations = trains.flatMap((tr) => {
    const run = runs.find((r) => !r.loop && indexIn(r, tr.to) >= 0);
    const d = run && direction(run, station, tr.to);
    return (d && neighbor(run, station, d)) || [];
  });
  const top = mostCommon(nextStations);
  if (!top.length) {
    // 행선지가 노선도 밖(예: 수인분당 왕십리 → 청량리)이면 가장 많은 행선지로
    const [best] = mostCommon(trains.map((tr) => stationKey(tr.to)));
    return best ? `${best[0]} 방면` : dir;
  }
  // 갈래가 나뉘는 역은 열차가 꽤 다니는 쪽만 함께 적는다
  const shown = top.filter(([, c]) => c >= top[0][1] * BRANCH_MIN_SHARE).map(([s]) => s);
  return `${shown.join('·')} 방향`;
}

/** 공식 빠른하차의 방향 묶음 이름. toward 가 없으면 상행/하행 */
export function fastExitDirTitle(lineKey: string, station: string, group: string): string {
  if (UP_DOWN.includes(group)) return `${group} 열차에서`;
  const loop = loopDirName(lineKey, station, group);
  return loop ? `${loop} (${group} 방향) 열차에서` : `${group} 방향 열차에서`;
}
