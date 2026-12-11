/**
 * 운영기관·노선 → 권역 (shared/regions.json, 웹과 같은 규칙).
 * 수도권 1·3·4·7호선은 운영기관이 여럿이고 역마다 표기가 들쭉날쭉해 운영기관으로 나누지 않는다
 */
import { REGIONS_JSON, readJson } from './paths.mjs';

const { default: defaultId, regions } = readJson(REGIONS_JSON);
const entries = Object.values(regions);

/** 운영기관 이름 → 권역 이름, 노선 이름 → 권역 이름 */
const byOperator = Object.fromEntries(entries.flatMap((r) => (r.operators ?? []).map((op) => [op, r.name])));
const byLine = Object.fromEntries(entries.flatMap((r) => (r.lines ?? []).map((line) => [line, r.name])));
const DEFAULT_REGION = regions[defaultId].name;

export const regionOf = (operator, line) => byLine[line] ?? byOperator[operator] ?? DEFAULT_REGION;
/** 노선 식별자: 권역 + 노선명 */
export const lineKey = (operator, line) => `${regionOf(operator, line)}\t${line}`;
