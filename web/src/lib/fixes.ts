/** 제보로 검토를 마친 보정 (shared/data/fixes.json, scripts/apply-report.mjs 가 고친다) */
import fixesData from '@shared/data/fixes.json';
import { keyOf, sameStation } from './keys';

/** 칸·문 자리 보정: 같은 출발 노선·역·방면·갈아탈 노선·다음 역의 자리를 바꾸거나 새로 넣음 */
export interface SpotFix {
  kind: 'spot';
  region: string;
  line: string;
  station: string;
  terminus: string;
  toRegion: string;
  toLine: string;
  toNextStation: string;
  car: number;
  door: number;
  issue?: number;
}
/** 개통 상태 보정: closed(역 미개통), cut(다음 역까지 운행 안 함)을 켜고 끔 */
export interface StatusFix {
  kind: 'status';
  region: string;
  line: string;
  station: string;
  closed?: boolean;
  cut?: boolean;
  issue?: number;
}
/** 빠른하차: 이 방면 열차에서 내려 그 출구로 나가기 가장 가까운 자리 */
export interface ExitFix {
  kind: 'exit';
  region: string;
  line: string;
  station: string;
  terminus: string;
  exit: string;
  car: number;
  door: number;
  issue?: number;
}
/** 환승 시간: 승강장에서 갈아탈 승강장까지 걸어서 걸리는 분 */
export interface WalkFix {
  kind: 'walk';
  region: string;
  line: string;
  station: string;
  toRegion: string;
  toLine: string;
  minutes: number;
  issue?: number;
}
export type Fix = SpotFix | StatusFix | ExitFix | WalkFix;

export const FIXES = (fixesData as { fixes: Fix[] }).fixes;

/** 제보로 모은 이 역의 빠른하차 자리 (출구 번호 순) */
export function exitsAt(key: string, station: string): ExitFix[] {
  return FIXES.filter((f): f is ExitFix => f.kind === 'exit' && keyOf(f.region, f.line) === key && sameStation(f.station, station)).sort((a, b) =>
    a.exit.localeCompare(b.exit, 'ko', { numeric: true }),
  );
}
