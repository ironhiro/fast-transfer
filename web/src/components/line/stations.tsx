/** 노선도의 역 한 줄. 줄의 종류(lib/lineColumn.ts 의 StationRow)마다 컴포넌트 하나 */
import type { ReactNode } from 'react';
import { STATION_STAGGER_MAX } from '../../constants/ui';
import { lineVars } from '../../lib/colors';
import type { ClosedRow, ColumnLink, JunctionRow, OpenRow } from '../../lib/lineColumn';
import { stagger } from '../../lib/motion';
import type { Run } from '../../lib/run';
import { ExitPanel } from '../ExitPanel';
import { ReportButton } from '../report/ReportProvider';
import { BranchTransfers } from './BranchTransfers';
import { NextLineSpots } from './NextLineSpots';
import { SelfSpots } from './SelfSpots';

/** 줄의 틀: 점과 나타나는 순서. state 에서 참인 것만 클래스가 된다 */
function StationItem({ order, state, children }: { order: number; state: (string | false)[]; children: ReactNode }) {
  return (
    <li className={['st', ...state].filter(Boolean).join(' ')} style={stagger(order, STATION_STAGGER_MAX)}>
      <span className="dot" aria-hidden />
      <div className="st-main">{children}</div>
    </li>
  );
}

const Note = ({ text }: { text?: string }) => (text ? <p className="unopened-note">{text}</p> : null);

/** 앞 갈래에서 이미 나온 분기역 */
export function JunctionStation({ row, onBack }: { row: JunctionRow; onBack: () => void }) {
  return (
    <StationItem order={row.order} state={['junction']}>
      <button type="button" className="fork-back" onClick={onBack}>
        {row.name}에서 갈라짐 ↑
      </button>
    </StationItem>
  );
}

/** 아직 열지 않은 역 */
export function ClosedStation({ row, lineKey }: { row: ClosedRow; lineKey: string }) {
  return (
    <StationItem order={row.order} state={['is-closed', row.cut && 'link-cut']}>
      <span className="st-name">
        {row.name}
        <em className="tag closed-tag">미개통</em>
      </span>
      <Note text={row.note} />
      <ReportButton draft={{ kind: 'status', lineKey, station: row.name, context: '개통 소식', closed: true, cut: row.cut || undefined }}>
        개통했나요? 제보
      </ReportButton>
    </StationItem>
  );
}

export function OpenStation({
  row,
  lineKey,
  runs,
  prev,
  next,
  exitOpen,
  onToggleExit,
  onGoRun,
}: {
  row: OpenRow;
  lineKey: string;
  runs: Run[];
  prev?: ColumnLink;
  next?: ColumnLink;
  /** 빠른하차를 펼쳤는지 */
  exitOpen: boolean;
  onToggleExit: () => void;
  /** 갈래로 이동 */
  onGoRun: (run: number) => void;
}) {
  const { name, branches } = row;
  const departs = !!row.spots || row.spotsPending;
  return (
    <StationItem
      order={row.order}
      state={[row.transferable && 'is-transfer', departs && 'is-out', row.arrival && 'is-in', branches.length > 0 && 'is-fork', row.cut && 'link-cut']}
    >
      <span className="st-name">
        {row.exitId ? (
          <button type="button" className="st-btn" aria-expanded={exitOpen} title="빠른하차 보기" onClick={onToggleExit}>
            {name}
          </button>
        ) : (
          name
        )}
        {row.arrival && prev && (
          <em className="tag" style={lineVars(prev.key)}>
            ← {prev.label}
          </em>
        )}
        {departs && next && (
          <em className="tag" style={lineVars(next.key)}>
            → {next.label}
          </em>
        )}
      </span>
      {exitOpen && <ExitPanel lineKey={lineKey} station={name} />}
      {departs && next && <NextLineSpots lineKey={lineKey} station={name} next={next} rows={row.spots} />}
      {row.selfSpots && <SelfSpots rows={row.selfSpots} runs={runs} />}
      {branches.map((b) => (
        <BranchTransfers key={b.run} branch={b} />
      ))}
      <Note text={row.note} />
      {branches.map((b) => (
        <button type="button" key={b.run} className="fork" data-fork-of={b.run} onClick={() => onGoRun(b.run)}>
          <span aria-hidden>↳</span> {b.branchTitle} 갈라짐
        </button>
      ))}
    </StationItem>
  );
}
