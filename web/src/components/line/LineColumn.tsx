/** 고른 노선 하나의 수직 노선도. 환승역에 빠른 환승 자리·걷는 시간·다음 열차를 펼친다 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { METRO_REGION } from '../../constants/lines';
import { SCROLL_MARGIN_PX, SCROLL_TARGET_RATIO, STATION_STAGGER_MAX } from '../../constants/ui';
import { lineVars } from '../../lib/colors';
import { lineColumn, type ColumnLink, type LineColumnInput, type StationRow } from '../../lib/lineColumn';
import type { LineInfo } from '../../lib/lines';
import { scrollWithin, stagger } from '../../lib/motion';
import { LineBadge } from '../LineBadge';
import { ClosedStation, JunctionStation, OpenStation } from './stations';

const hasAny = (link?: ColumnLink) => !!link && (link.rows.length > 0 || link.pending.length > 0);

export function LineColumn({ info, onRemove, ...input }: LineColumnInput & { info?: LineInfo; onRemove: () => void }) {
  const { lineKey, diagram, items, prev, next } = input;
  const bodyRef = useRef<HTMLDivElement>(null);
  /** 빠른하차를 펼친 역 (OpenRow.exitId) */
  const [openExit, setOpenExit] = useState('');
  const { runs, sections, offDiagram } = useMemo(() => lineColumn({ lineKey, diagram, items, prev, next }), [lineKey, diagram, items, prev, next]);

  const scrollToEl = (el: Element | null | undefined) => {
    const body = bodyRef.current;
    if (body && el instanceof HTMLElement) scrollWithin(body, el, SCROLL_MARGIN_PX);
  };
  const goRun = (run: number) => scrollToEl(bodyRef.current?.querySelector(`[data-run="${run}"]`));
  const goFork = (run: number) => scrollToEl(bodyRef.current?.querySelector(`[data-fork-of="${run}"]`)?.closest('.st'));

  // 갈아탈 노선이 정해지면 그 환승역이 보이도록 세로 스크롤
  const target = hasAny(next) ? 'out' : hasAny(prev) ? 'in' : '';
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !target) return;
    const el = body.querySelector<HTMLElement>(`.st.is-${target}`);
    if (el) scrollWithin(body, el, body.clientHeight * SCROLL_TARGET_RATIO);
  }, [target, next]);

  const station = (row: StationRow) => {
    const key = `${row.order}-${row.name}`;
    switch (row.kind) {
      case 'junction':
        return <JunctionStation key={key} row={row} onBack={() => goFork(row.run)} />;
      case 'closed':
        return <ClosedStation key={key} row={row} lineKey={lineKey} />;
      case 'open': {
        const exitOpen = !!row.exitId && openExit === row.exitId;
        return (
          <OpenStation
            key={key}
            row={row}
            lineKey={lineKey}
            runs={runs}
            prev={prev}
            next={next}
            exitOpen={exitOpen}
            onToggleExit={() => setOpenExit(exitOpen ? '' : (row.exitId ?? ''))}
            onGoRun={goRun}
          />
        );
      }
    }
  };

  return (
    <section className="col line-col" style={lineVars(lineKey)} aria-label={`${info?.label ?? lineKey} 노선도`}>
      <h2 className="col-head">
        <span className="line-name">
          <LineBadge lineKey={lineKey} />
          {info?.name ?? lineKey}
          {info && info.label !== info.name && info.region !== METRO_REGION && <small>{info.region}</small>}
        </span>
        <button type="button" className="x" onClick={onRemove} aria-label={`${info?.label ?? ''}부터 다시 고르기`}>
          ×
        </button>
      </h2>
      {diagram && !next && <p className="exit-hint">내릴 역을 누르면 출구와 가까운 칸이 나와요.</p>}
      <div className="col-body" ref={bodyRef}>
        {!diagram && <p className="muted pad">노선도 정보가 없어 환승역만 보여드려요.</p>}
        {info?.pending && <p className="soon pad">이 노선의 빠른 환승 정보는 추후 제공 예정이에요. 지금은 노선도와 갈아탈 수 있는 역만 보여드려요.</p>}
        {sections.map(({ run, title, isBranch, rows, loopOrder }, i) => (
          <div className={isBranch ? 'run branch' : 'run'} key={i} data-run={i}>
            {title && <h3 className="run-label">{title}</h3>}
            <ol className={['rail', run.loop && 'loop', (run.closed?.length || run.cut?.length) && 'segmented'].filter(Boolean).join(' ')}>
              {rows.map(station)}
              {loopOrder !== undefined && (
                <li className="st loop-end" aria-hidden style={stagger(loopOrder, STATION_STAGGER_MAX)}>
                  <span className="dot" />
                  <div className="st-main muted">↺ {run.stations[0]}(으)로 이어짐</div>
                </li>
              )}
            </ol>
          </div>
        ))}
        {offDiagram.length > 0 && (
          <div className="run">
            <h3 className="run-label">노선도에서 위치를 못 찾은 환승역</h3>
            <ol className="rail">{offDiagram.map(station)}</ol>
          </div>
        )}
      </div>
    </section>
  );
}
