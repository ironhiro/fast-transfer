/** 노선도의 한 갈래 안에서 순서·방향을 계산한다. 데이터를 읽지 않아 어떤 갈래에도 쓸 수 있다 */
import { stationKey } from './keys';

/** 노선도의 한 갈래 (본선, 지선 등). stations 는 순서대로 */
export interface Run {
  label?: string;
  loop?: boolean;
  stations: string[];
  /** 아직 열지 않은 역 */
  closed?: string[];
  /** 이 역에서 다음 역까지 열차가 다니지 않음 */
  cut?: string[];
  /** 미개통 사유 */
  note?: string;
  /** 순환선 방향 이름: [갈래 순서대로, 거꾸로] (예: 외선순환, 내선순환) */
  dirs?: [string, string];
}

/** 'f' 갈래 순서대로, 'b' 거꾸로 */
export type Dir = 'f' | 'b';
export const DIRS: readonly Dir[] = ['f', 'b'];

export const indexIn = (run: Run, name: string) => run.stations.findIndex((s) => stationKey(s) === stationKey(name));

/** station 에서 d 방향 다음 역. 순환선은 이어지고, 끝 역이면 null */
export function neighbor(run: Run, station: string, d: Dir): string | null {
  const i = indexIn(run, station);
  const n = run.stations.length;
  const j = run.loop ? (i + (d === 'f' ? 1 : -1) + n) % n : i + (d === 'f' ? 1 : -1);
  return i < 0 || j < 0 || j >= n ? null : run.stations[j];
}

/** d 방향 끝 역. 순환선은 끝이 없어 다음 역 */
export const endOf = (run: Run, station: string, d: Dir) =>
  run.loop ? neighbor(run, station, d) : d === 'f' ? run.stations[run.stations.length - 1] : run.stations[0];

/** from 역에서 to 역 쪽으로 가는 방향. 순환선은 가까운 쪽 */
export function direction(run: Run, from: string, to: string): Dir | null {
  const i = indexIn(run, from);
  const j = indexIn(run, to);
  if (i < 0 || j < 0 || i === j) return null;
  if (!run.loop) return j > i ? 'f' : 'b';
  const n = run.stations.length;
  return (j - i + n) % n <= (i - j + n) % n ? 'f' : 'b';
}

/** 방향 이름: 순환선은 외선·내선순환, 아니면 그쪽 끝 역 방면 */
export function dirLabel(run: Run, d: Dir): string {
  if (run.dirs) return d === 'f' ? run.dirs[0] : run.dirs[1];
  return `${d === 'f' ? run.stations[run.stations.length - 1] : run.stations[0]} 방면`;
}

/* ---------- 미개통 ---------- */

/** 미개통 사유를 붙일 역: 갈래 순서상 처음 나오는 미개통 역, 없으면 처음 끊긴 역 */
export function noteAt(run: Run): string | undefined {
  return run.stations.find((s) => run.closed?.includes(s)) ?? run.stations.find((s) => run.cut?.includes(s));
}

/* ---------- 갈라지는 노선 ---------- */

export interface Fork {
  /** 분기역 (stationKey) */
  at: string;
  /** 분기역 반대쪽 끝 역 (표시용) */
  toward: string;
}

/** 갈래마다 분기 정보. 첫 갈래와, 앞 갈래와 이어지지 않는 갈래는 null */
export function forkPoints(runs: { stations: string[] }[]): (Fork | null)[] {
  return runs.map((run, i) => {
    if (i === 0 || run.stations.length < 2) return null;
    const earlier = new Set(runs.slice(0, i).flatMap((r) => r.stations.map(stationKey)));
    const head = run.stations[0];
    const tail = run.stations[run.stations.length - 1];
    if (earlier.has(stationKey(head))) return { at: stationKey(head), toward: tail };
    if (earlier.has(stationKey(tail))) return { at: stationKey(tail), toward: head };
    return null;
  });
}

/** '경인선 (인천 방면)'. 이름에 이미 방면이 있으면 그대로 */
export function branchName(run: { label?: string; loop?: boolean }, f: Fork): string {
  if (!run.label) return `${f.toward} 방면`;
  if (run.loop) return run.label; // 순환 구간은 방면이 없음
  // '서동탄 지선'처럼 이름에 끝 역이 들어 있으면 방면을 덧붙이지 않음
  if (run.label.includes('방면') || stationKey(run.label).includes(stationKey(f.toward))) return run.label;
  return `${run.label} (${f.toward} 방면)`;
}
