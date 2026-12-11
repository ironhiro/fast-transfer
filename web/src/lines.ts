import linesData from './data/lines.json';
import fixesData from './data/fixes.json';
import walksData from './data/walks.json';
import type { Transfer } from './api';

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

/* ---------- 방향 ---------- */

const indexIn = (run: Run, name: string) => run.stations.findIndex((s) => stationKey(s) === stationKey(name));

/** from 역에서 to 역 쪽으로 가는 방향: 'f' 갈래 순서대로, 'b' 거꾸로. 순환선은 가까운 쪽 */
export function direction(run: Run, from: string, to: string): 'f' | 'b' | null {
  const i = indexIn(run, from);
  const j = indexIn(run, to);
  if (i < 0 || j < 0 || i === j) return null;
  if (!run.loop) return j > i ? 'f' : 'b';
  const n = run.stations.length;
  return (j - i + n) % n <= (i - j + n) % n ? 'f' : 'b';
}

/** 방향 이름: 순환선은 외선·내선순환, 아니면 그쪽 끝 역 방면 */
export function dirLabel(run: Run, d: 'f' | 'b'): string {
  if (run.dirs) return d === 'f' ? run.dirs[0] : run.dirs[1];
  return `${d === 'f' ? run.stations[run.stations.length - 1] : run.stations[0]} 방면`;
}

/**
 * 제보 양식의 방향 고르기: 이 역에서 갈 수 있는 방향들.
 * mode 'terminus' 는 타는 열차의 방면(순환선은 다음 역, 아니면 그쪽 끝 역), 'next' 는 갈아탄 뒤 다음 역
 */
export function dirChoices(lineKey: string, station: string, mode: 'terminus' | 'next'): { label: string; value: string }[] {
  const out = new Map<string, string>();
  for (const run of DIAGRAMS[lineKey]?.runs ?? []) {
    const i = indexIn(run, station);
    if (i < 0) continue;
    const n = run.stations.length;
    for (const d of ['f', 'b'] as const) {
      const j = run.loop ? (i + (d === 'f' ? 1 : -1) + n) % n : i + (d === 'f' ? 1 : -1);
      if (j < 0 || j >= n) continue;
      const nb = run.stations[j];
      const value = mode === 'next' || run.loop ? nb : d === 'f' ? run.stations[n - 1] : run.stations[0];
      if (!out.has(value)) out.set(value, mode === 'next' ? `${dirLabel(run, d)} (${nb} 방향)` : `${dirLabel(run, d)} 열차`);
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

export interface LineDiagram {
  region: string;
  runs: Run[];
  /** false: 빠른 환승 데이터에 아직 없는 노선 (GTX-A 등). 노선도와 환승역만 보여 줌 */
  spots?: boolean;
}

/* ---------- 제보로 검토를 마친 보정 (data/fixes.json) ---------- */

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

/** scripts/build-lines.mjs 가 만든 노선별 역 순서. 키는 lineKey() */
export const DIAGRAMS = applyStatusFixes((linesData as { lines: Record<string, LineDiagram> }).lines);

function applyStatusFixes(lines: Record<string, LineDiagram>): Record<string, LineDiagram> {
  const toggle = (list: string[] | undefined, name: string, on: boolean | undefined) => {
    if (on === undefined) return list;
    const rest = (list ?? []).filter((s) => s !== name);
    return on ? [...rest, name] : rest;
  };
  for (const f of FIXES) {
    if (f.kind !== 'status') continue;
    const d = lines[`${f.region}\t${f.line}`];
    for (const run of d?.runs ?? []) {
      if (!run.stations.includes(f.station)) continue;
      run.closed = toggle(run.closed, f.station, f.closed);
      run.cut = toggle(run.cut, f.station, f.cut);
      if (!run.closed?.length && !run.cut?.length) delete run.note; // 모두 열리면 미개통 안내도 지움
    }
  }
  return lines;
}
export const DIAGRAM_SOURCE = linesData as { source: string; date: string };

/**
 * 운영기관 → 권역. 수도권 1·3·4·7호선은 운영기관이 여럿(서울교통공사·한국철도공사·인천교통공사)이고
 * 원본도 역마다 운영기관 표기가 들쭉날쭉해서, 노선은 권역 + 노선명으로 구분한다.
 * scripts/build-lines.mjs 의 regionOf() 와 같은 규칙
 */
const OPERATOR_REGION: Record<string, string> = {
  부산교통공사: '부산·울산권',
  부산김해경전철주식회사: '부산·울산권',
  대구교통공사: '대구권',
};
/** 운영기관만으로는 권역을 알 수 없는 노선 (한국철도공사 동해선은 부산) */
const LINE_REGION: Record<string, string> = { 동해: '부산·울산권' };

export const regionOf = (operator: string, line: string) => LINE_REGION[line] ?? OPERATOR_REGION[operator] ?? '수도권';

/** 노선 식별자: 권역 + 노선명 (서울·부산·대구 1호선 구분) */
export const lineKey = (operator: string, line: string) => `${regionOf(operator, line)}\t${line}`;
export const fromKey = (r: Transfer) => lineKey(r.operator, r.line);
export const toKey = (r: Transfer) => lineKey(r.toOperator, r.toLine);

export function splitKey(key: string) {
  const [region, line] = key.split('\t');
  return { region, line };
}

/** 역명 대조용: 괄호, 끝의 '역', 공백·마침표 제거 (scripts/build-lines.mjs 와 같은 규칙) */
export function stationKey(name: string): string {
  let n = name.replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  if (n.length > 2 && n.endsWith('역')) n = n.slice(0, -1);
  return n;
}

function hasStation(key: string, station: string) {
  const k = stationKey(station);
  return (DIAGRAMS[key]?.runs ?? []).some((r) => r.stations.some((s) => stationKey(s) === k));
}

/**
 * 원본에서 환승역 대신 타는 역이 적힌 행 바로잡기.
 * 예: 경의중앙 서강대 → 1호선·4호선·공항철도 (서울역 방면). 서강대에는 그 노선들이 없고 실제 환승은 종착 서울역에서 한다.
 * 환승할 노선도에 역이 없고, 종착역이 양쪽 노선도에 모두 있을 때만 종착역을 환승역으로 쓴다
 */
export function fixTransferStations(items: Transfer[]): Transfer[] {
  return applySpotFixes(fixStationNames(items));
}

/** 권역을 regionOf() 가 되돌려 주는 운영기관 (보정 행을 만들 때) */
const REGION_OPERATOR: Record<string, string> = { '부산·울산권': '부산교통공사', 대구권: '대구교통공사' };

function applySpotFixes(items: Transfer[]): Transfer[] {
  let out = items;
  for (const f of FIXES) {
    if (f.kind !== 'spot') continue;
    const from = `${f.region}\t${f.line}`;
    const to = `${f.toRegion}\t${f.toLine}`;
    const same = (a: string, b: string) => stationKey(a) === stationKey(b);
    const hit = (r: Transfer) =>
      fromKey(r) === from && toKey(r) === to && same(r.station, f.station) && same(r.terminus, f.terminus) && same(r.toNextStation, f.toNextStation);
    const old = out.find(hit);
    out = out.filter((r) => !hit(r));
    out.push({
      operator: old?.operator ?? REGION_OPERATOR[f.region] ?? '',
      line: f.line,
      station: f.station,
      terminus: f.terminus,
      toOperator: old?.toOperator ?? REGION_OPERATOR[f.toRegion] ?? '',
      toLine: f.toLine,
      toNextStation: f.toNextStation,
      transferBase: old?.transferBase ?? '',
      car: f.car,
      door: f.door,
      issue: f.issue,
    });
  }
  return out;
}

function fixStationNames(items: Transfer[]): Transfer[] {
  return items.map((r) => {
    const to = toKey(r);
    if (!DIAGRAMS[to] || hasStation(to, r.station) || !r.terminus) return r;
    if (hasStation(to, r.terminus) && hasStation(fromKey(r), r.terminus)) return { ...r, station: r.terminus };
    return r;
  });
}

/* ---------- 빠른하차 ---------- */

/** 제보로 모은 이 역의 빠른하차 자리 (출구 번호 순) */
export function exitsAt(key: string, station: string): ExitFix[] {
  return FIXES.filter((f): f is ExitFix => f.kind === 'exit' && `${f.region}\t${f.line}` === key && stationKey(f.station) === stationKey(station)).sort(
    (a, b) => a.exit.localeCompare(b.exit, 'ko', { numeric: true }),
  );
}

/**
 * 이 역에 내릴 수 있는 열차의 방면들. dirChoices 와 달리 '타는' 쪽이 아니라 '오는' 쪽이라 종점도 들어가고 시발역은 빠진다.
 * 값은 순환선이면 그 방향의 다음 역, 아니면 그쪽 끝 역
 */
export function arrivalChoices(key: string, station: string): { label: string; value: string }[] {
  const out = new Map<string, string>();
  for (const run of DIAGRAMS[key]?.runs ?? []) {
    const i = indexIn(run, station);
    if (i < 0) continue;
    const n = run.stations.length;
    for (const d of ['f', 'b'] as const) {
      if (!run.loop && (d === 'f' ? i === 0 : i === n - 1)) continue;
      const value = run.loop ? run.stations[(i + (d === 'f' ? 1 : -1) + n) % n] : d === 'f' ? run.stations[n - 1] : run.stations[0];
      const ends = stationKey(value) === stationKey(station);
      if (!out.has(value)) out.set(value, ends ? `${run.label ? `${run.label} ` : ''}${station} 도착 열차` : `${dirLabel(run, d)} 열차`);
    }
  }
  return [...out].map(([value, label]) => ({ value, label }));
}

/* ---------- 환승 시간 ---------- */

interface Walk {
  region: string;
  line: string;
  station: string;
  toRegion: string;
  toLine: string;
  meters: number;
  seconds: number;
}
const walkKey = (from: string, to: string, station: string) => `${from}|${to}|${stationKey(station)}`;
const OFFICIAL_WALKS = new Map((walksData as { walks: Walk[] }).walks.map((w) => [walkKey(`${w.region}\t${w.line}`, `${w.toRegion}\t${w.toLine}`, w.station), w]));
export const WALK_SOURCE = walksData as { source: string; date: string };

export interface WalkTime {
  minutes: number;
  /** 공식 데이터의 최단 거리. 제보로 안 시간이면 없음 */
  meters?: number;
}

/** 걸어서 갈아타는 시간: 제보 → 공식 데이터 순. 그 방향이 없으면 반대 방향 값을 쓴다 */
export function walkTime(from: string, to: string, station: string): WalkTime | null {
  for (const [a, b] of [[from, to], [to, from]]) {
    const fix = FIXES.find((f): f is WalkFix => f.kind === 'walk' && walkKey(`${f.region}\t${f.line}`, `${f.toRegion}\t${f.toLine}`, f.station) === walkKey(a, b, station));
    if (fix) return { minutes: fix.minutes };
  }
  const w = OFFICIAL_WALKS.get(walkKey(from, to, station)) ?? OFFICIAL_WALKS.get(walkKey(to, from, station));
  return w ? { minutes: Math.max(1, Math.ceil(w.seconds / 60)), meters: w.meters } : null;
}

export interface LineInfo {
  key: string;
  name: string;
  /** 빠른 환승 정보가 아직 없는 노선 */
  pending?: boolean;
  /** 같은 노선명이 다른 권역에도 있으면 권역을 붙인 이름 (예: 1호선 (부산·울산권)) */
  label: string;
  region: string;
}

/** 화면에 보일 노선 이름. 빠른 환승 데이터는 '경의중앙'처럼 '선'을 뺀 이름을 씀 */
const FULL_NAMES: Record<string, string> = {
  경의중앙: '경의중앙선',
  경춘: '경춘선',
  수인분당: '수인분당선',
  경강: '경강선',
  동해: '동해선',
  우이신설: '우이신설선',
};

/** 빠른 환승 데이터에 나오는 노선 + 노선도만 있는 노선 */
export function collectLines(items: Transfer[]): Map<string, LineInfo> {
  const keys = new Set<string>();
  for (const r of items) {
    keys.add(fromKey(r));
    keys.add(toKey(r));
  }
  const withData = new Set(keys);
  for (const [k, d] of Object.entries(DIAGRAMS)) if (d.spots === false) keys.add(k);
  const regions = new Map<string, number>();
  for (const k of keys) {
    const { line } = splitKey(k);
    regions.set(line, (regions.get(line) ?? 0) + 1);
  }
  const out = new Map<string, LineInfo>();
  for (const k of keys) {
    const { region, line } = splitKey(k);
    const name = FULL_NAMES[line] ?? line;
    out.set(k, {
      key: k,
      name,
      label: (regions.get(line) ?? 0) > 1 ? `${name} (${region})` : name,
      region,
      ...(withData.has(k) ? {} : { pending: true }),
    });
  }
  return out;
}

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
      for (const [x, y] of [[a, b], [b, a]]) {
        if (!links.has(x)) links.set(x, new Map());
        links.get(x)!.set(y, shared);
      }
    }
  }
  return links;
})();

/* ---------- 노선 색 ---------- */

/** 수도권(운영기관 무관, 노선명 기준) */
const METRO_COLORS: Record<string, string> = {
  '1호선': '#0052A4',
  '2호선': '#00A84D',
  '3호선': '#EF7C1C',
  '4호선': '#00A5DE',
  '5호선': '#996CAC',
  '6호선': '#CD7C2F',
  '7호선': '#747F00',
  '8호선': '#E6186C',
  '9호선': '#BDB092',
  경의중앙: '#77C4A3',
  경춘: '#0C8E72',
  수인분당: '#F5A200',
  신분당선: '#D4003B',
  공항철도: '#0090D2',
  경강: '#003DA5',
  우이신설: '#B0CE18',
  의정부경전철: '#FDA600',
  용인에버라인: '#509F22',
  인천1호선: '#7CA8D5',
  인천2호선: '#ED8B00',
  자기부상: '#FFCD12',
  서해선: '#8FC31F',
  김포골드라인: '#A17800',
  신림선: '#6789CA',
  'GTX-A': '#9A6292',
  동해: '#0065B3',
};
/** 수도권 밖 권역 */
const REGION_COLORS: Record<string, Record<string, string>> = {
  '부산·울산권': { '1호선': '#F06A00', '2호선': '#81BF48', '3호선': '#BB8C00', '4호선': '#217DCB', 부산김해경전철: '#8652A1' },
  대구권: { '1호선': '#D93F5C', '2호선': '#00AA80', '3호선': '#FFB100', 대경선: '#1A3E8C' },
  광주권: { '1호선': '#009088' },
  대전권: { '1호선': '#007448' },
};

/** 색을 모르는 노선 */
const FALLBACK_COLOR = '#8A8A8A';
const DARK_TEXT = '#111111';
const LIGHT_TEXT = '#ffffff';
/** 이 상대 휘도보다 밝은 바탕이면 검은 글자가 흰 글자보다 대비가 크다 (두 대비가 같아지는 점 √(1.05×0.05)−0.05) */
const DARK_TEXT_ABOVE = 0.179;

export function lineColor(key: string): string {
  const { region, line } = splitKey(key);
  return REGION_COLORS[region]?.[line] ?? METRO_COLORS[line] ?? FALLBACK_COLOR;
}

/** 노선 색 위에 올릴 글자색: 흰색·검정 중 대비가 큰 쪽 (WCAG 상대 휘도 기준) */
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  // WCAG 2 상대 휘도 공식 (sRGB)
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > DARK_TEXT_ABOVE ? DARK_TEXT : LIGHT_TEXT;
}

const REGION_ORDER =['수도권', '부산·울산권', '대구권', '광주권', '대전권', '기타'];
export const regionRank = (r: string) => {
  const i = REGION_ORDER.indexOf(r);
  return i < 0 ? REGION_ORDER.length : i;
};

export const byLabel = (a: LineInfo, b: LineInfo) =>
  regionRank(a.region) - regionRank(b.region) || a.label.localeCompare(b.label, 'ko', { numeric: true });
