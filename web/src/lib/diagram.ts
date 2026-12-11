/** 노선도: 갈래(run)별 역 순서와 방향 계산 (shared/data/lines.json, scripts/build-lines.mjs 가 만든다) */
import linesData from '@shared/data/lines.json';
import { FIXES } from './fixes';
import { keyOf, stationKey } from './keys';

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

export interface LineDiagram {
  region: string;
  runs: Run[];
  /** false: 빠른 환승 데이터에 아직 없는 노선 (GTX-A 등). 노선도와 환승역만 보여 줌 */
  spots?: boolean;
}

/** 'f' 갈래 순서대로, 'b' 거꾸로 */
export type Dir = 'f' | 'b';
export const DIRS: readonly Dir[] = ['f', 'b'];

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
  for (const f of FIXES) {
    if (f.kind !== 'status') continue;
    for (const run of lines[keyOf(f.region, f.line)]?.runs ?? []) {
      if (!run.stations.includes(f.station)) continue;
      run.closed = toggle(run.closed, f.station, f.closed);
      run.cut = toggle(run.cut, f.station, f.cut);
      if (!run.closed?.length && !run.cut?.length) delete run.note; // 모두 열리면 미개통 안내도 지움
    }
  }
  return lines;
}

/* ---------- 갈래 안에서 ---------- */

export const indexIn = (run: Run, name: string) => run.stations.findIndex((s) => stationKey(s) === stationKey(name));

export function hasStation(key: string, station: string) {
  return (DIAGRAMS[key]?.runs ?? []).some((r) => indexIn(r, station) >= 0);
}

/** station 에서 d 방향 다음 역. 순환선은 이어지고, 끝 역이면 null */
export function neighbor(run: Run, station: string, d: Dir): string | null {
  const i = indexIn(run, station);
  const n = run.stations.length;
  const j = run.loop ? (i + (d === 'f' ? 1 : -1) + n) % n : i + (d === 'f' ? 1 : -1);
  return i < 0 || j < 0 || j >= n ? null : run.stations[j];
}

/** d 방향 끝 역. 순환선은 끝이 없어 다음 역 */
const endOf = (run: Run, station: string, d: Dir) =>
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

/* ---------- 고를 수 있는 방향 ---------- */

/**
 * 제보 양식의 방향 고르기: 이 역에서 갈 수 있는 방향들.
 * mode 'terminus' 는 타는 열차의 방면(순환선은 다음 역, 아니면 그쪽 끝 역), 'next' 는 갈아탄 뒤 다음 역
 */
export function dirChoices(lineKey: string, station: string, mode: 'terminus' | 'next'): Choice[] {
  const out = new Map<string, string>();
  for (const run of DIAGRAMS[lineKey]?.runs ?? []) {
    if (indexIn(run, station) < 0) continue;
    for (const d of DIRS) {
      const nb = neighbor(run, station, d);
      if (!nb) continue;
      const value = mode === 'next' ? nb : endOf(run, station, d)!;
      if (!out.has(value)) out.set(value, mode === 'next' ? `${dirLabel(run, d)} (${nb} 방향)` : `${dirLabel(run, d)} 열차`);
    }
  }
  return [...out].map(([value, label]) => ({ value, label }));
}

/**
 * 이 역에 내릴 수 있는 열차의 방면들. dirChoices 와 달리 '타는' 쪽이 아니라 '오는' 쪽이라 종점도 들어가고 시발역은 빠진다.
 * 값은 순환선이면 그 방향의 다음 역, 아니면 그쪽 끝 역
 */
export function arrivalChoices(key: string, station: string): Choice[] {
  const out = new Map<string, string>();
  for (const run of DIAGRAMS[key]?.runs ?? []) {
    const i = indexIn(run, station);
    if (i < 0) continue;
    for (const d of DIRS) {
      if (!run.loop && (d === 'f' ? i === 0 : i === run.stations.length - 1)) continue;
      const value = endOf(run, station, d)!;
      const ends = stationKey(value) === stationKey(station);
      if (!out.has(value)) out.set(value, ends ? `${run.label ? `${run.label} ` : ''}${station} 도착 열차` : `${dirLabel(run, d)} 열차`);
    }
  }
  return [...out].map(([value, label]) => ({ value, label }));
}

/** 순환선에서 station → target 쪽으로 가는 열차의 방향 이름 (외선순환 등). 순환선이 아니면 null */
export function loopDirName(lineKey: string, station: string, target: string): string | null {
  const run = DIAGRAMS[lineKey]?.runs.find((r) => r.dirs && indexIn(r, station) >= 0 && indexIn(r, target) >= 0);
  if (!run) return null;
  const d = direction(run, station, target);
  return d ? dirLabel(run, d) : null;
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

/* ---------- 노선도끼리 만나는 역 ---------- */

/**
 * 빠른 환승 정보가 없는 노선과 다른 노선이 함께 지나는 역 (같은 권역, 역명 대조).
 * 빠른 환승 데이터에 없는 노선도 갈아탈 곳은 알려 주기 위해 노선도끼리 맞춰 본다.
 * 결과: 노선 → (다른 노선 → 환승역 이름들)
 */
export const DIAGRAM_LINKS: Map<string, Map<string, string[]>> = (() => {
  const links = new Map<string, Map<string, string[]>>();
  const stationsOf = (k: string) => {
    const m = new Map<string, string>();
    for (const run of DIAGRAMS[k].runs)
      for (const st of run.stations) {
        if (run.closed?.includes(st)) continue; // 미개통 역으로는 갈아탈 수 없음
        if (!m.has(stationKey(st))) m.set(stationKey(st), st);
      }
    return m;
  };
  const keys = Object.keys(DIAGRAMS);
  const cache = new Map(keys.map((k) => [k, stationsOf(k)]));
  for (const a of keys) {
    if (DIAGRAMS[a].spots !== false) continue;
    for (const b of keys) {
      if (a === b || DIAGRAMS[a].region !== DIAGRAMS[b].region) continue;
      const sb = cache.get(b)!;
      const shared = [...cache.get(a)!].filter(([k]) => sb.has(k)).map(([, name]) => name);
      if (!shared.length) continue;
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        if (!links.has(x)) links.set(x, new Map());
        links.get(x)!.set(y, shared);
      }
    }
  }
  return links;
})();
