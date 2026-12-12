/** 제보로 검토를 마친 보정 (shared/data/fixes.json, scripts/apply-report.mjs 가 고친다) */
import fixesData from '@shared/data/fixes.json';
import type { ReportKind, ReportOf } from '@shared/report';
import { koNumeric } from './collections';
import { keyOf, sameStation } from './keys';

/** 자동으로 반영할 수 있는 제보 종류 */
export type FixKind = Exclude<ReportKind, 'other'>;
/** 제보에서 설명을 빼고 이슈 번호를 붙인 것 */
export type FixOf<K extends FixKind> = Omit<ReportOf<K>, 'message'> & { issue?: number };

const FIXES = (fixesData as { fixes: { [K in FixKind]: FixOf<K> }[FixKind][] }).fixes;

export const fixesOf = <K extends FixKind>(kind: K) => FIXES.filter((f) => f.kind === kind) as FixOf<K>[];

/** 제보로 모은 이 역의 빠른하차 자리 (출구 번호 순) */
export function exitsAt(key: string, station: string): FixOf<'exit'>[] {
  return fixesOf('exit')
    .filter((f) => keyOf(f.region, f.line) === key && sameStation(f.station, station))
    .sort((a, b) => koNumeric(a.exit, b.exit));
}
