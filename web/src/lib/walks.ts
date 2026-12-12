/** 환승 시간 (shared/data/walks.json, scripts/build-walks.mjs 가 만든다) */
import walksData from '@shared/data/walks.json';
import type { ReportPlace, ToLine } from '@shared/report';
import { SEC_PER_MIN } from '../constants/time';
import { fixesOf } from './fixes';
import { keyOf, stationKey } from './keys';

type Walk = ReportPlace & ToLine & { meters: number; seconds: number };

export interface WalkTime {
  minutes: number;
  /** 공식 데이터의 최단 거리. 제보로 안 시간이면 없음 */
  meters?: number;
}

export const WALK_SOURCE = walksData as { source: string; date: string };

const walkKey = (from: string, to: string, station: string) => `${from}|${to}|${stationKey(station)}`;
const keyOfWalk = (w: ReportPlace & ToLine) => walkKey(keyOf(w.region, w.line), keyOf(w.toRegion, w.toLine), w.station);
const OFFICIAL_WALKS = new Map((walksData as { walks: Walk[] }).walks.map((w) => [keyOfWalk(w), w]));
const REPORTED_WALKS = new Map(fixesOf('walk').map((f) => [keyOfWalk(f), f]));

/** 걸어서 갈아타는 시간: 제보 → 공식 데이터 순. 그 방향이 없으면 반대 방향 값을 쓴다. 분은 올림, 최소 1분 */
export function walkTime(from: string, to: string, station: string): WalkTime | null {
  const [there, back] = [walkKey(from, to, station), walkKey(to, from, station)];
  const reported = REPORTED_WALKS.get(there) ?? REPORTED_WALKS.get(back);
  if (reported) return { minutes: reported.minutes };
  const w = OFFICIAL_WALKS.get(there) ?? OFFICIAL_WALKS.get(back);
  return w ? { minutes: Math.max(1, Math.ceil(w.seconds / SEC_PER_MIN)), meters: w.meters } : null;
}
