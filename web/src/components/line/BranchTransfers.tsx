import { branchTransfers, type Branch } from '../../lib/branchTransfers';
import { Cells } from '../Cells';
import { ReportButton } from '../report/ReportProvider';

/** 분기역에서 본선 ↔ 지선 갈아타기. 데이터에 없는 방향은 '추후 제공 예정'으로 둔다 */
export function BranchTransfers({ branch }: { branch: Branch }) {
  const { parentName, branchName, ways } = branchTransfers(branch);
  return (
    <details className="self-spots">
      <summary>
        <span className="tag">
          ⇄ {parentName} ↔ {branchName} 갈아타기
        </span>
      </summary>
      <div className="spots">
        {ways.map((way, i) => (
          <div className="dir" key={i}>
            <div className="dir-head">{way.title}</div>
            {way.lines.map((line) => (
              <div className="dir-row" key={line.text}>
                <span className="toward">
                  <span>{line.text}</span>
                </span>
                <span className="cells-line">
                  {line.rows.length ? <Cells rows={line.rows} /> : <span className="muted">추후 제공 예정</span>}
                  <ReportButton draft={line.draft} />
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </details>
  );
}
