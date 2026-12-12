/** 노선·역 식별자 */
import { stationKey } from '@shared/station';
import type { Transfer } from '../api/transfers';
import { LINE_REGION, METRO_REGION, OPERATOR_REGION } from '../constants/lines';

const regionOf = (operator: string, line: string) => LINE_REGION[line] ?? OPERATOR_REGION[operator] ?? METRO_REGION;

/** 노선 식별자: 권역 + 노선명 (서울·부산·대구 1호선 구분) */
export const lineKey = (operator: string, line: string) => `${regionOf(operator, line)}\t${line}`;
export const keyOf = (region: string, line: string) => `${region}\t${line}`;
export const fromKey = (r: Transfer) => lineKey(r.operator, r.line);
export const toKey = (r: Transfer) => lineKey(r.toOperator, r.toLine);

export function splitKey(key: string) {
  const [region, line] = key.split('\t');
  return { region, line };
}

export { stationKey };
export const sameStation = (a: string, b: string) => stationKey(a) === stationKey(b);
