/** 노선도 데이터 (shared/data/lines.json, scripts/build-lines.mjs 가 만든다)와 그 안에서 찾기 */
import linesData from '@shared/data/lines.json';
import { getOrMake, groupBy } from './collections';
import { fixesOf } from './fixes';
import { keyOf, sameStation, stationKey } from './keys';
import { DIRS, direction, dirLabel, endOf, indexIn, neighbor, type Dir, type Run } from './run';

export interface LineDiagram {
  region: string;
  runs: Run[];
  /** false: 빠른 환승 데이터에 아직 없는 노선 (GTX-A 등). 노선도와 환승역만 보여 줌 */
  spots?: boolean;
}

export interface Choice {
  label: string;
  value: string;
}

/** 노선별 역 순서 (제보로 고친 개통 상태 반영). 키는 lineKey() */
export const DIAGRAMS = applyStatusFixes((linesData as { lines: Record<string, LineDiagram> }).lines);
export const DIAGRAM_SOURCE = linesData as { source: string; date: string };

function applyStatusFixes(lines: Record<string, LineDiagram>): Record<string, LineDiagram> {
  const toggle = (list: string[] | undefined, name: string, on: boolean | undefined) => {
    if (on === undefined) return list;
    const rest = (list ?? []).filter((s) => s !== name);
    return on ? [...rest, name] : rest;
  };
  for (const f of fixesOf('status')) {
    for (const run of lines[keyOf(f.region, f.line)]?.runs ?? []) {
      if (!run.stations.includes(f.station)) continue;
      run.closed = toggle(run.closed, f.station, f.closed);
      run.cut = toggle(run.cut, f.station, f.cut);
      if (!run.closed?.length && !run.cut?.length) delete run.note; // 모두 열리면 미개통 안내도 지움
    }
  }
  return lines;
}

/** 이 역이 있는 갈래들 */
export const runsAt = (key: string, station: string) => (DIAGRAMS[key]?.runs ?? []).filter((r) => indexIn(r, station) >= 0);
export const hasStation = (key: string, station: string) => runsAt(key, station).length > 0;

/* ---------- 고를 수 있는 방향 ---------- */

/** 이 역이 있는 갈래의 양쪽 방향마다 고를 것 하나씩. 값이 같으면 처음 것만 */
function choicesAt(key: string, station: string, choice: (run: Run, d: Dir) => Choice | null): Choice[] {
  const out = new Map<string, Choice>();
  for (const run of runsAt(key, station))
    for (const d of DIRS) {
      const c = choice(run, d);
      if (c) getOrMake(out, c.value, () => c);
    }
  return [...out.values()];
}

/**
 * 제보 양식의 방향 고르기: 이 역에서 갈 수 있는 방향들.
 * mode 'terminus' 는 타는 열차의 방면(순환선은 다음 역, 아니면 그쪽 끝 역), 'next' 는 갈아탄 뒤 다음 역
 */
export const dirChoices = (key: string, station: string, mode: 'terminus' | 'next') =>
  choicesAt(key, station, (run, d) => {
    const nb = neighbor(run, station, d);
    if (!nb) return null;
    return mode === 'next' ? { value: nb, label: `${dirLabel(run, d)} (${nb} 방향)` } : { value: endOf(run, station, d)!, label: `${dirLabel(run, d)} 열차` };
  });

/**
 * 이 역에 내릴 수 있는 열차의 방면들. dirChoices 와 달리 '타는' 쪽이 아니라 '오는' 쪽이라 종점도 들어가고 시발역은 빠진다.
 * 값은 순환선이면 그 방향의 다음 역, 아니면 그쪽 끝 역
 */
export const arrivalChoices = (key: string, station: string) =>
  choicesAt(key, station, (run, d) => {
    if (!neighbor(run, station, d === 'f' ? 'b' : 'f')) return null; // 앞 역이 없으면 시발역
    const value = endOf(run, station, d)!;
    return { value, label: sameStation(value, station) ? `${run.label ? `${run.label} ` : ''}${station} 도착 열차` : `${dirLabel(run, d)} 열차` };
  });

/** 순환선에서 station → target 쪽으로 가는 열차의 방향 이름 (외선순환 등). 순환선이 아니면 null */
export function loopDirName(lineKey: string, station: string, target: string): string | null {
  const run = runsAt(lineKey, station).find((r) => r.dirs && indexIn(r, target) >= 0);
  const d = run && direction(run, station, target);
  return d ? dirLabel(run, d) : null;
}

/* ---------- 노선도끼리 만나는 역 ---------- */

/**
 * 빠른 환승 정보가 없는 노선과 다른 노선이 함께 지나는 역 (같은 권역, 역명 대조).
 * 빠른 환승 데이터에 없는 노선도 갈아탈 곳은 알려 주기 위해 노선도끼리 맞춰 본다.
 * 결과: 노선 → (다른 노선 → 환승역 이름들)
 */
export const DIAGRAM_LINKS: Map<string, Map<string, string[]>> = (() => {
  const links = new Map<string, Map<string, string[]>>();
  const linksFrom = (k: string) => getOrMake(links, k, () => new Map<string, string[]>());
  // 노선마다 역명(stationKey) → 이름들. 미개통 역으로는 갈아탈 수 없음
  const lines = Object.entries(DIAGRAMS).map(([key, { region, spots, runs }]) => {
    const open = runs.flatMap((run) => run.stations.filter((st) => !run.closed?.includes(st)));
    return { key, region, spots, stations: groupBy(open, stationKey) };
  });
  for (const a of lines.filter((l) => l.spots === false))
    for (const b of lines) {
      if (a === b || a.region !== b.region) continue;
      const shared = [...a.stations].filter(([k]) => b.stations.has(k)).map(([, names]) => names[0]);
      if (!shared.length) continue;
      linksFrom(a.key).set(b.key, shared);
      linksFrom(b.key).set(a.key, shared);
    }
  return links;
})();
