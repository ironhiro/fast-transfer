/**
 * 서울교통공사 주소가 받는 노선·역. 노선도(shared/data/lines.json)에 있는 것만 받는다.
 * 아무 이름으로나 원본을 불러 캐시를 비켜 가지 못하게
 */
import linesData from '@shared/data/lines.json';
import { stationKey } from '@shared/station';
import { API_TO_DIAGRAM, METRO_REGION } from '../constants';
import { BadRequest } from './errors';

/** 수도권 노선 → 역 이름(stationKey) */
const STATIONS = new Map<string, Set<string>>(
  Object.entries((linesData as { lines: Record<string, { region: string; runs: { stations: string[] }[] }> }).lines)
    .filter(([, d]) => d.region === METRO_REGION)
    .map(([k, d]) => [k.split('\t')[1], new Set(d.runs.flatMap((r) => r.stations.map(stationKey)))]),
);

/** 요청의 line·station 을 확인한다. 돌려주는 key 는 노선도 역명(stationKey) */
export function lineAndStation(url: URL, allowed: (line: string) => boolean) {
  const line = url.searchParams.get('line') ?? '';
  const station = url.searchParams.get('station') ?? '';
  if (!allowed(line)) throw new BadRequest('지원하지 않는 노선입니다');
  const key = stationKey(station);
  if (!key || !STATIONS.get(line)?.has(key)) throw new BadRequest('노선도에 없는 역입니다');
  return { line, key };
}

/** 원본 역명 → 노선도 역명(stationKey) */
export const diagramKey = (name: string | null | undefined) => {
  const k = stationKey(name ?? '');
  return API_TO_DIAGRAM[k] ?? k;
};
