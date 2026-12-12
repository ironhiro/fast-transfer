/** 노선도 칸에 그릴 내용: 갈래마다 역 줄들. 화면(components/line)은 이 결과를 그리기만 한다 */
import type { Transfer } from '../api/transfers';
import type { Branch } from './branchTransfers';
import { groupBy, ko } from './collections';
import { DIAGRAM_LINKS, type LineDiagram } from './diagram';
import { fromKey, stationKey, toKey } from './keys';
import type { LineInfo } from './lines';
import { branchName, forkPoints, noteAt, type Run } from './run';

/** 앞이나 뒤에 이어지는 노선 */
export interface ColumnLink {
  key: string;
  label: string;
  /** 두 노선 사이의 빠른 환승 행 */
  rows: Transfer[];
  /** 빠른 환승 정보 없이 노선도로만 아는 환승역 */
  pending: string[];
}

interface RowBase {
  /** 칸 전체에서 몇 번째로 나타나는지 (애니메이션 순서) */
  order: number;
  name: string;
}
/** 열차가 서는(설) 역 */
interface StopRow extends RowBase {
  /** 다음 역까지 열차가 다니지 않음 */
  cut: boolean;
  /** 미개통 사유 */
  note?: string;
}
/** 앞 갈래에서 이미 나온 분기역: 그 자리로 돌아가는 단추만 */
export interface JunctionRow extends RowBase {
  kind: 'junction';
  run: number;
}
/** 아직 열지 않은 역 */
export interface ClosedRow extends StopRow {
  kind: 'closed';
}
export interface OpenRow extends StopRow {
  kind: 'open';
  /** 빠른하차를 펼칠 때 쓰는 이름 ('갈래-역'). 노선도에 없는 역이면 없음 */
  exitId?: string;
  /** 다른 노선으로 갈아탈 수 있는 역 */
  transferable: boolean;
  /** 앞 노선에서 갈아타고 온 역 */
  arrival: boolean;
  /** 다음 노선으로 갈아타는 자리 */
  spots?: Transfer[];
  /** 다음 노선으로 갈아탈 수 있지만 자리는 아직 모름 */
  spotsPending: boolean;
  /** 지선 표시가 없는 같은 노선 갈아타기 */
  selfSpots?: Transfer[];
  /** 이 역에서 갈라지는 뒤쪽 갈래들 */
  branches: (Branch & { run: number })[];
}
export type StationRow = JunctionRow | ClosedRow | OpenRow;

interface RunSection {
  run: Run;
  title?: string;
  /** 앞 갈래에서 갈라져 나온 갈래 */
  isBranch: boolean;
  rows: StationRow[];
  /** 순환선이면 끝에 붙는 '이어짐' 줄의 순서 */
  loopOrder?: number;
}
interface LineColumnModel {
  runs: Run[];
  sections: RunSection[];
  /** 노선도에서 위치를 못 찾은 환승역 */
  offDiagram: StationRow[];
}

export interface LineColumnInput {
  lineKey: string;
  diagram?: LineDiagram;
  items: Transfer[];
  prev?: ColumnLink;
  next?: ColumnLink;
}

export function lineColumn({ lineKey, diagram, items, prev, next }: LineColumnInput): LineColumnModel {
  const runs = diagram?.runs ?? [transferStations(items, lineKey)];
  const forks = forkPoints(runs);
  const transferable = transferableStations(items, lineKey);
  const outgoing = groupBy(next?.rows ?? [], (r) => stationKey(r.station));
  const outgoingPending = new Set(next?.pending.map(stationKey));
  const incoming = new Set([...(prev?.rows.map((r) => r.station) ?? []), ...(prev?.pending ?? [])].map(stationKey));
  // 같은 노선 안에서 본선 ↔ 지선 갈아타기 (예: 2호선 신도림 본선 ↔ 신정지선). 다른 노선을 고르지 않아도 늘 보여 줌
  const self = groupBy(items.filter((r) => fromKey(r) === lineKey && toKey(r) === lineKey), (r) => stationKey(r.station));

  let order = 0;
  // 분기역은 여러 갈래에 나오므로 환승 표시·자리와 갈래 안내는 처음 나올 때만
  const shown = new Set<string>();
  const forkShown = new Set<number>();

  const branchesAt = (k: string, name: string, ri: number): OpenRow['branches'] =>
    forks.flatMap((f, bi) => {
      if (!f || bi <= ri || f.at !== k || forkShown.has(bi)) return [];
      forkShown.add(bi);
      return [{ run: bi, lineKey, at: name, parent: runs[ri], branch: runs[bi], branchTitle: branchName(runs[bi], f), rows: self.get(k) ?? [] }];
    });

  const stopRow = (name: string, run?: Run): StopRow => ({
    order: order++,
    name,
    cut: !!run?.cut?.includes(name),
    note: run && noteAt(run) === name ? run.note : undefined,
  });
  /** ri 가 없으면 노선도에 없는 역 */
  const openRow = (name: string, ri?: number): OpenRow => {
    const k = stationKey(name);
    const first = !shown.has(k);
    shown.add(k);
    const branches = ri === undefined ? [] : branchesAt(k, name, ri);
    return {
      kind: 'open',
      ...stopRow(name, ri === undefined ? undefined : runs[ri]),
      exitId: ri !== undefined && diagram ? `${ri}-${k}` : undefined,
      transferable: transferable.has(k),
      arrival: first && incoming.has(k),
      spots: first ? outgoing.get(k) : undefined,
      spotsPending: first && outgoingPending.has(k),
      selfSpots: first && !branches.length ? self.get(k) : undefined,
      branches,
    };
  };
  const stationRow = (name: string, ri: number): StationRow => {
    const run = runs[ri];
    if (forks[ri]?.at === stationKey(name)) return { kind: 'junction', order: order++, name, run: ri };
    if (run.closed?.includes(name)) return { kind: 'closed', ...stopRow(name, run) };
    return openRow(name, ri);
  };

  const sections = runs.map((run, ri): RunSection => {
    const fork = forks[ri];
    return {
      run,
      title: fork ? branchName(run, fork) : (run.label ?? (runs.length > 1 ? `${run.stations[0]} – ${run.stations[run.stations.length - 1]}` : undefined)),
      isBranch: !!fork,
      rows: run.stations.map((s) => stationRow(s, ri)),
      loopOrder: run.loop ? order++ : undefined,
    };
  });
  const onDiagram = new Set(runs.flatMap((r) => r.stations.map(stationKey)));
  const offDiagram = [...outgoing].filter(([k]) => !onDiagram.has(k)).map(([, rows]) => openRow(rows[0].station));
  return { runs, sections, offDiagram };
}

/**
 * 고른 노선들(chain)의 이웃한 두 노선마다: 앞 노선 칸에서 본 다음 노선(next)과, 뒤 노선 칸에서 본 앞 노선(prev).
 * 빠른 환승 정보가 없는 노선과 갈아탈 때는 노선도에서 함께 지나는 역만 담는다
 */
export function linksOf(items: Transfer[], lines: Map<string, LineInfo>, chain: string[]): { prev: ColumnLink; next: ColumnLink }[] {
  return chain.slice(1).map((to, i) => {
    const from = chain[i];
    const rows = items.filter((r) => fromKey(r) === from && toKey(r) === to);
    const pending = rows.length ? [] : (DIAGRAM_LINKS.get(from)?.get(to) ?? []);
    const link = (key: string): ColumnLink => ({ key, label: lines.get(key)?.name ?? '', rows, pending });
    return { prev: link(from), next: link(to) };
  });
}

/** 이 노선에서 다른 노선으로 갈아탈 수 있는 역 (노선도에서 표시만) */
function transferableStations(items: Transfer[], lineKey: string): Set<string> {
  const onDiagram = [...(DIAGRAM_LINKS.get(lineKey)?.values() ?? [])].flat();
  return new Set([...items.filter((r) => fromKey(r) === lineKey).map((r) => r.station), ...onDiagram].map(stationKey));
}

/** 노선도가 없을 때 대신 보여 줄 환승역 목록 */
function transferStations(items: Transfer[], lineKey: string): Run {
  const names = new Map<string, string>();
  for (const r of items) if (fromKey(r) === lineKey || toKey(r) === lineKey) names.set(stationKey(r.station), r.station);
  return { label: '환승역만 표시', stations: [...names.values()].sort(ko) };
}
