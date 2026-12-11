/** 같은 노선 안 갈아타기 (본선 ↔ 지선) */
import type { Transfer } from '../api/transfers';
import { DIRS, direction, dirLabel, indexIn, neighbor, type Choice, type Dir, type Run } from '../lib/diagram';
import { sameStation } from '../lib/keys';
import { withRo } from '../lib/korean';
import { Cells } from './Cells';
import { ReportButton } from './report/ReportProvider';
import type { ReportDraft } from './report/types';
import { Spots } from './Spots';

/**
 * 분기역에서 본선 ↔ 지선 갈아타기. 본선은 양쪽 방향(순환선은 외선·내선순환)을 모두 보여 주고,
 * 빠른 환승 데이터에 없는 방향은 '추후 제공 예정'으로 둔다.
 */
export function BranchTransfers({
  lineKey,
  at,
  parent,
  branch,
  branchTitle,
  rows,
}: {
  lineKey: string;
  at: string;
  parent: Run;
  branch: Run;
  branchTitle: string;
  rows: Transfer[];
}) {
  const inParent = (st: string) => !!st && !sameStation(st, at) && indexIn(parent, st) >= 0;
  const i = indexIn(parent, at);
  const n = parent.stations.length;
  // 분기역이 본선 끝이면 한 방향뿐
  const dirs = DIRS.filter((d) => parent.loop || (d === 'f' ? i < n - 1 : i > 0));
  const next = (d: Dir) => neighbor(parent, at, d) ?? '';

  // 본선 열차 → 지선: 종착역이 본선 쪽, 갈아탄 뒤 다음 역이 없거나 지선 쪽
  const toBranch = (d: Dir) => rows.filter((r) => inParent(r.terminus) && !inParent(r.toNextStation) && direction(parent, at, r.terminus) === d);
  // 지선 열차 → 본선: 갈아탄 뒤 다음 역이 본선 쪽
  const toParent = (d: Dir) => rows.filter((r) => !inParent(r.terminus) && inParent(r.toNextStation) && direction(parent, at, r.toNextStation) === d);

  const parentName = parent.label ?? '본선';
  const branchName = branch.label ?? branchTitle;
  const pending = <span className="muted">추후 제공 예정</span>;
  // 제보 양식에 채울 값: 본선 쪽 방면(순환선은 다음 역, 아니면 끝 역)과 지선 쪽 다음 역
  const parentEnd = (d: Dir) => (parent.loop ? next(d) : d === 'f' ? parent.stations[n - 1] : parent.stations[0]);
  const bi = indexIn(branch, at);
  const branchNext = branch.stations[bi === 0 ? 1 : branch.stations.length - 2] ?? '';
  const draft = (context: string, terminus: Choice, toNext: Choice, rs: Transfer[]): ReportDraft => ({
    kind: 'spot',
    fromKey: lineKey,
    toKey: lineKey,
    station: at,
    context,
    terminus: [terminus],
    toNext: [toNext],
    car: rs[0]?.car ?? undefined,
    door: rs[0]?.door ?? undefined,
  });
  return (
    <details className="self-spots">
      <summary>
        <span className="tag">
          ⇄ {parentName} ↔ {branchName} 갈아타기
        </span>
      </summary>
      <div className="spots">
        <div className="dir">
          <div className="dir-head">
            {parentName} → {branchTitle}
          </div>
          {dirs.map((d) => {
            const rs = toBranch(d);
            return (
              <div className="dir-row" key={d}>
                <span className="toward">
                  <span>{dirLabel(parent, d)} 열차에서</span>
                </span>
                <span className="cells-line">
                  {rs.length ? <Cells rows={rs} /> : pending}
                  <ReportButton
                    draft={draft(
                      `${dirLabel(parent, d)} 열차에서 → ${branchTitle}`,
                      { label: `${dirLabel(parent, d)} 열차`, value: rs[0]?.terminus ?? parentEnd(d) },
                      { label: branchTitle, value: rs[0]?.toNextStation ?? branchNext },
                      rs,
                    )}
                  />
                </span>
              </div>
            );
          })}
        </div>
        <div className="dir">
          <div className="dir-head">
            {branchName} → {parentName}
          </div>
          {dirs.map((d) => {
            const rs = toParent(d);
            return (
              <div className="dir-row" key={d}>
                <span className="toward">
                  <span>
                    → {dirLabel(parent, d)} ({next(d)} 방향)
                  </span>
                </span>
                <span className="cells-line">
                  {rs.length ? <Cells rows={rs} /> : pending}
                  <ReportButton
                    draft={draft(
                      `${branchName} 열차에서 → ${dirLabel(parent, d)}`,
                      { label: `${branchName} 열차`, value: rs[0]?.terminus ?? at },
                      { label: `${dirLabel(parent, d)} (${next(d)} 방향)`, value: rs[0]?.toNextStation ?? next(d) },
                      rs,
                    )}
                  />
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}

/** 지선 표시가 없는 같은 노선 갈아타기 (데이터에만 있는 경우) */
export function SelfSpots({ rows, runs }: { rows: Transfer[]; runs: { label?: string; stations: string[] }[] }) {
  const has = (run: { stations: string[] }, st: string) => run.stations.some((s) => sameStation(s, st));
  const here = runs.filter((run) => has(run, rows[0].station));
  const labels = here.map((run) => run.label).filter(Boolean) as string[];
  // 방향 정보가 없는 행은 타고 온 열차의 종착역이 없는 갈래로 갈아타는 것
  const fallback = (r: Transfer) => {
    const to = here
      .filter((run) => !has(run, r.terminus))
      .map((run) => run.label)
      .filter(Boolean);
    return to.length ? withRo(to.join(' · ')) : '';
  };
  return (
    <details className="self-spots">
      <summary>
        <span className="tag">⇄ {labels.length > 1 ? labels.join(' ↔ ') : '같은 노선'} 갈아타기</span>
      </summary>
      <Spots rows={rows} fallback={fallback} />
    </details>
  );
}
