/** 서울교통공사 시간표·빠른하차: 지원 노선, 방향 이름 */
import type { ScheduleTrain } from '../api/seoul';
import { METRO_REGION } from '../constants/lines';
import { FASTEXIT_LINES, LOOP_DIRS, LOOP_SUFFIX, SCHEDULE_LINES, UP_DOWN } from '../constants/seoul';
import { BRANCH_MIN_SHARE } from '../constants/ui';
import { DIAGRAMS, direction, dirLabel, indexIn, loopDirName, neighbor } from './diagram';
import { splitKey, stationKey } from './keys';

const supports = (set: Set<string>, key: string) => {
  const { region, line } = splitKey(key);
  return region === METRO_REGION && set.has(line);
};
export const hasSchedule = (key: string) => supports(SCHEDULE_LINES, key);
export const hasFastExit = (key: string) => supports(FASTEXIT_LINES, key);

/**
 * 시간표의 상행/하행·내선/외선을 사람이 읽는 방향으로.
 * 순환선 역은 외선·내선순환, 나머지는 열차 행선지가 있는 갈래에서 다음 역을 세어 가장 많은 쪽들
 */
export function scheduleDirTitle(key: string, station: string, dir: string, trains: ScheduleTrain[]): string {
  const runs = DIAGRAMS[key]?.runs ?? [];
  const loop = runs.find((r) => r.loop && r.dirs && indexIn(r, station) >= 0);
  if (loop && LOOP_DIRS.includes(dir)) {
    const d = loop.dirs!.indexOf(`${dir}${LOOP_SUFFIX}`) === 0 ? 'f' : 'b';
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

/** 공식 빠른하차의 방향 묶음 이름. toward 가 없으면 상행/하행 */
export function fastExitDirTitle(lineKey: string, station: string, group: string): string {
  if (UP_DOWN.includes(group)) return `${group} 열차에서`;
  const loop = loopDirName(lineKey, station, group);
  return loop ? `${loop} (${group} 방향) 열차에서` : `${group} 방향 열차에서`;
}
