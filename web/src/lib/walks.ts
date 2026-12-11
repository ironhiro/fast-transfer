/** 환승 시간 (shared/data/walks.json, scripts/build-walks.mjs 가 만든다) */
import walksData from '@shared/data/walks.json';
import { SEC_PER_MIN } from '../constants/time';
import { FIXES, type WalkFix } from './fixes';
import { keyOf, stationKey } from './keys';

interface Walk {
  region: string;
  line: string;
  station: string;
  toRegion: string;
  toLine: string;
  meters: number;
  seconds: number;
}

export interface WalkTime {
  minutes: number;
  /** 공식 데이터의 최단 거리. 제보로 안 시간이면 없음 */
  meters?: number;
}

export const WALK_SOURCE = walksData as { source: string; date: string };

const walkKey = (from: string, to: string, station: string) => `${from}|${to}|${stationKey(station)}`;
const OFFICIAL_WALKS = new Map(
  (walksData as { walks: Walk[] }).walks.map((w) => [walkKey(keyOf(w.region, w.line), keyOf(w.toRegion, w.toLine), w.station), w]),
);

/** 걸어서 갈아타는 시간: 제보 → 공식 데이터 순. 그 방향이 없으면 반대 방향 값을 쓴다. 분은 올림, 최소 1분 */
export function walkTime(from: string, to: string, station: string): WalkTime | null {
  for (const [a, b] of [
    [from, to],
    [to, from],
  ]) {
    const fix = FIXES.find(
      (f): f is WalkFix => f.kind === 'walk' && walkKey(keyOf(f.region, f.line), keyOf(f.toRegion, f.toLine), f.station) === walkKey(a, b, station),
    );
    if (fix) return { minutes: fix.minutes };
  }
  const w = OFFICIAL_WALKS.get(walkKey(from, to, station)) ?? OFFICIAL_WALKS.get(walkKey(to, from, station));
  return w ? { minutes: Math.max(1, Math.ceil(w.seconds / SEC_PER_MIN)), meters: w.meters } : null;
}
