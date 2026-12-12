/**
 * 분기역에서 본선 ↔ 지선 갈아타기. 본선은 양쪽 방향(순환선은 외선·내선순환)을 모두 담고,
 * 빠른 환승 데이터에 없는 방향은 rows 가 비어 있다
 */
import type { Transfer } from '../api/transfers';
import type { Choice } from './diagram';
import { sameStation } from './keys';
import type { ReportDraft } from './reportDraft';
import { DIRS, direction, dirLabel, endOf, indexIn, neighbor, type Dir, type Run } from './run';

/** 한 분기역의 본선과 지선 */
export interface Branch {
  lineKey: string;
  /** 분기역 */
  at: string;
  parent: Run;
  branch: Run;
  branchTitle: string;
  /** 이 역의 같은 노선 안 갈아타기 행들 */
  rows: Transfer[];
}

interface BranchLine {
  text: string;
  rows: Transfer[];
  draft: ReportDraft;
}
export interface BranchTransfers {
  parentName: string;
  branchName: string;
  /** 본선 → 지선, 지선 → 본선 */
  ways: { title: string; lines: BranchLine[] }[];
}

export function branchTransfers({ lineKey, at, parent, branch, branchTitle, rows }: Branch): BranchTransfers {
  const parentName = parent.label ?? '본선';
  const branchName = branch.label ?? branchTitle;
  const branchNext = neighbor(branch, at, indexIn(branch, at) === 0 ? 'f' : 'b') ?? '';
  // 분기역이 본선 끝이면 한 방향뿐
  const dirs = DIRS.filter((d) => neighbor(parent, at, d));

  /** 본선에서 d 방향에 있는 역인지 */
  const ahead = (st: string, d: Dir) => !!st && !sameStation(st, at) && direction(parent, at, st) === d;
  const inParent = (st: string) => DIRS.some((d) => ahead(st, d));

  /** 한 줄. 제보 양식에는 행이 있으면 그 행의 값, 없으면 노선도에서 짐작한 값(terminus·toNext)을 채운다 */
  const line = (text: string, context: string, rs: Transfer[], terminus: Choice, toNext: Choice): BranchLine => ({
    text,
    rows: rs,
    draft: {
      kind: 'spot',
      fromKey: lineKey,
      toKey: lineKey,
      station: at,
      context,
      terminus: [{ label: terminus.label, value: rs[0]?.terminus ?? terminus.value }],
      toNext: [{ label: toNext.label, value: rs[0]?.toNextStation ?? toNext.value }],
      car: rs[0]?.car ?? undefined,
      door: rs[0]?.door ?? undefined,
    },
  });

  return {
    parentName,
    branchName,
    ways: [
      {
        title: `${parentName} → ${branchTitle}`,
        lines: dirs.map((d) => {
          // 종착역이 본선 쪽, 갈아탄 뒤 다음 역이 없거나 지선 쪽
          const rs = rows.filter((r) => ahead(r.terminus, d) && !inParent(r.toNextStation));
          const train = `${dirLabel(parent, d)} 열차`;
          return line(`${train}에서`, `${train}에서 → ${branchTitle}`, rs, { label: train, value: endOf(parent, at, d)! }, { label: branchTitle, value: branchNext });
        }),
      },
      {
        title: `${branchName} → ${parentName}`,
        lines: dirs.map((d) => {
          // 갈아탄 뒤 다음 역이 본선 쪽
          const rs = rows.filter((r) => !inParent(r.terminus) && ahead(r.toNextStation, d));
          const next = neighbor(parent, at, d)!;
          const toward = `${dirLabel(parent, d)} (${next} 방향)`;
          return line(`→ ${toward}`, `${branchName} 열차에서 → ${dirLabel(parent, d)}`, rs, { label: `${branchName} 열차`, value: at }, { label: toward, value: next });
        }),
      },
    ],
  };
}
