/** 노선·역 식별자 */
import type { Transfer } from '../api/transfers';
import { LINE_REGION, METRO_REGION, OPERATOR_REGION } from '../constants/lines';

export const regionOf = (operator: string, line: string) => LINE_REGION[line] ?? OPERATOR_REGION[operator] ?? METRO_REGION;

/** 노선 식별자: 권역 + 노선명 (서울·부산·대구 1호선 구분) */
export const lineKey = (operator: string, line: string) => `${regionOf(operator, line)}\t${line}`;
export const keyOf = (region: string, line: string) => `${region}\t${line}`;
export const fromKey = (r: Transfer) => lineKey(r.operator, r.line);
export const toKey = (r: Transfer) => lineKey(r.toOperator, r.toLine);

export function splitKey(key: string) {
  const [region, line] = key.split('\t');
  return { region, line };
}

/** 역명 대조용: 괄호, 끝의 '역', 공백·마침표 제거 (scripts/build-lines.mjs, worker 와 같은 규칙) */
export function stationKey(name: string): string {
  let n = name.replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  if (n.length > 2 && n.endsWith('역')) n = n.slice(0, -1);
  return n;
}

export const sameStation = (a: string, b: string) => stationKey(a) === stationKey(b);
