/** 고른 노선 하나의 수직 노선도. 환승역에 빠른 환승 자리·걷는 시간·다음 열차를 펼친다 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Transfer } from '../api/transfers';
import { METRO_REGION } from '../constants/lines';
import { SCROLL_MARGIN_PX, SCROLL_TARGET_RATIO, STATION_STAGGER_MAX } from '../constants/ui';
import { groupBy } from '../lib/collections';
import { lineVars } from '../lib/colors';
import { DIAGRAM_LINKS, branchName, dirChoices, forkPoints, noteAt, type LineDiagram } from '../lib/diagram';
import { fromKey, stationKey, toKey } from '../lib/keys';
import type { LineInfo } from '../lib/lines';
import { scrollWithin, stagger } from '../lib/motion';
import { walkTime } from '../lib/walks';
import { ExitPanel } from './ExitPanel';
import { LineBadge } from './LineBadge';
import { ReportButton } from './report/ReportProvider';
import { BranchTransfers, SelfSpots } from './SameLineTransfers';
import { Spots } from './Spots';
import { TrainTimes } from './TrainTimes';
import { WalkLine } from './WalkLine';

export function LineColumn({
  info,
  lineKey,
  diagram,
  items,
  outgoing,
  nextKey,
  nextLabel,
  incoming,
  prevKey,
  prevLabel,
  pendingOut = [],
  pendingIn = [],
  onRemove,
}: {
  info?: LineInfo;
  lineKey: string;
  diagram?: LineDiagram;
  items: Transfer[];
  outgoing: Transfer[];
  nextKey?: string;
  nextLabel?: string;
  incoming: Transfer[];
  prevKey?: string;
  prevLabel?: string;
  /** 빠른 환승 정보 없이 노선도로만 아는 환승역 (다음 노선 / 이전 노선) */
  pendingOut?: string[];
  pendingIn?: string[];
  onRemove: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  /** 빠른하차를 펼친 역 ('갈래-역') */
  const [openExit, setOpenExit] = useState('');

  // 이 노선에서 다른 노선으로 갈아탈 수 있는 역 (노선도에서 표시만)
  const transferable = useMemo(() => {
    const s = new Set<string>();
    for (const r of items) if (fromKey(r) === lineKey) s.add(stationKey(r.station));
    for (const names of DIAGRAM_LINKS.get(lineKey)?.values() ?? []) for (const n of names) s.add(stationKey(n));
    return s;
  }, [items, lineKey]);
  const pendingOutKeys = useMemo(() => new Set(pendingOut.map(stationKey)), [pendingOut]);
  const pendingInKeys = useMemo(() => new Set(pendingIn.map(stationKey)), [pendingIn]);

  const outByStation = useMemo(() => groupBy(outgoing, (r) => stationKey(r.station)), [outgoing]);
  // 같은 노선 안에서 본선 ↔ 지선 갈아타기 (예: 2호선 신도림 본선 ↔ 신정지선). 다른 노선을 고르지 않아도 늘 보여 줌
  const selfByStation = useMemo(
    () => groupBy(items.filter((r) => fromKey(r) === lineKey && toKey(r) === lineKey), (r) => stationKey(r.station)),
    [items, lineKey],
  );
  const inStations = useMemo(() => new Set(incoming.map((r) => stationKey(r.station))), [incoming]);

  // 노선도가 없거나, 환승역이 노선도에 없을 때 대비
  const runs = useMemo(() => {
    if (diagram) return diagram.runs;
    const names = new Map<string, string>();
    for (const r of items) {
      if (fromKey(r) === lineKey) names.set(stationKey(r.station), r.station);
      if (toKey(r) === lineKey) names.set(stationKey(r.station), r.station);
    }
    return [{ label: '환승역만 표시', stations: [...names.values()].sort((a, b) => a.localeCompare(b, 'ko')) }];
  }, [diagram, items, lineKey]);

  const onDiagram = useMemo(() => new Set(runs.flatMap((r) => r.stations.map(stationKey))), [runs]);

  // 갈라지는 곳: 두 번째 갈래부터, 앞 갈래에도 있는 끝 역이 분기역
  const forks = useMemo(() => forkPoints(runs), [runs]);
  const scrollToEl = (el: Element | null | undefined) => {
    const body = bodyRef.current;
    if (body && el instanceof HTMLElement) scrollWithin(body, el, SCROLL_MARGIN_PX);
  };
  const goRun = (ri: number) => scrollToEl(bodyRef.current?.querySelector(`[data-run="${ri}"]`));
  const goFork = (ri: number) => scrollToEl(bodyRef.current?.querySelector(`[data-fork-of="${ri}"]`)?.closest('.st'));
  const offDiagram = [...outByStation.keys()].filter((k) => !onDiagram.has(k));

  // 갈아탈 노선이 정해지면 그 환승역이 보이도록 세로 스크롤
  const target = outgoing.length || pendingOut.length ? 'out' : incoming.length || pendingIn.length ? 'in' : '';
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !target) return;
    const el = body.querySelector<HTMLElement>(`.st.is-${target}`);
    if (el) scrollWithin(body, el, body.clientHeight * SCROLL_TARGET_RATIO);
  }, [target, outgoing, pendingOut]);

  let n = 0;
  // 분기역은 여러 갈래에 나오므로 환승 표시·자리는 처음 나올 때만
  const shown = new Set<string>();
  const forkShown = new Set<number>();
  const station = (name: string, ri = -1) => {
    const k = stationKey(name);
    const junction = ri > 0 && forks[ri]?.at === k;
    if (junction) {
      return (
        <li key={`${n}-${name}`} className="st junction" style={stagger(n++, STATION_STAGGER_MAX)}>
          <span className="dot" aria-hidden />
          <div className="st-main">
            <button type="button" className="fork-back" onClick={() => goFork(ri)}>
              {name}에서 갈라짐 ↑
            </button>
          </div>
        </li>
      );
    }
    const run = ri >= 0 ? runs[ri] : undefined;
    if (run?.closed?.includes(name)) {
      return (
        <li
          key={`${n}-${name}`}
          className={['st is-closed', run.cut?.includes(name) && 'link-cut'].filter(Boolean).join(' ')}
          style={stagger(n++, STATION_STAGGER_MAX)}
        >
          <span className="dot" aria-hidden />
          <div className="st-main">
            <span className="st-name">
              {name}
              <em className="tag closed-tag">미개통</em>
            </span>
            {run.note && noteAt(run) === name && <p className="unopened-note">{run.note}</p>}
            <ReportButton
              draft={{
                kind: 'status',
                lineKey,
                station: name,
                context: '개통 소식',
                closed: true,
                ...(run.cut?.includes(name) ? { cut: true } : {}),
              }}
            >
              개통했나요? 제보
            </ReportButton>
          </div>
        </li>
      );
    }
    const first = !shown.has(k);
    shown.add(k);
    const out = first ? outByStation.get(k) : undefined;
    const pOut = first && pendingOutKeys.has(k);
    const self = first ? selfByStation.get(k) : undefined;
    const isIn = first && (inStations.has(k) || pendingInKeys.has(k));
    // 이 역에서 갈라지는 뒤쪽 갈래
    const branchesHere = ri >= 0 ? forks.flatMap((f, bi) => (f && bi > ri && f.at === k && !forkShown.has(bi) ? [bi] : [])) : [];
    for (const bi of branchesHere) forkShown.add(bi);
    const exitId = ri >= 0 && diagram ? `${ri}-${k}` : '';
    const exitOpen = !!exitId && openExit === exitId;
    const walk = nextKey ? walkTime(lineKey, nextKey, name)?.minutes : undefined;
    const cls = ['st', transferable.has(k) && 'is-transfer', (out || pOut) && 'is-out', isIn && 'is-in', branchesHere.length && 'is-fork', run?.cut?.includes(name) && 'link-cut']
      .filter(Boolean)
      .join(' ');
    return (
      <li key={`${n}-${name}`} className={cls} style={stagger(n++, STATION_STAGGER_MAX)}>
        <span className="dot" aria-hidden />
        <div className="st-main">
          <span className="st-name">
            {exitId ? (
              <button type="button" className="st-btn" aria-expanded={exitOpen} title="빠른하차 보기" onClick={() => setOpenExit(exitOpen ? '' : exitId)}>
                {name}
              </button>
            ) : (
              name
            )}
            {isIn && prevKey && (
              <em className="tag" style={lineVars(prevKey)}>
                ← {prevLabel}
              </em>
            )}
            {(out || pOut) && nextKey && (
              <em className="tag" style={lineVars(nextKey)}>
                → {nextLabel}
              </em>
            )}
          </span>
          {exitOpen && <ExitPanel lineKey={lineKey} station={name} />}
          {out && nextKey && (
            <Spots
              rows={out}
              head={<WalkLine from={lineKey} to={nextKey} station={name} toLabel={nextLabel ?? ''} />}
              foot={<TrainTimes lineKey={nextKey} station={name} walk={walk} />}
            />
          )}
          {pOut && nextKey && (
            <div className="spots pending">
              <WalkLine from={lineKey} to={nextKey} station={name} toLabel={nextLabel ?? ''} />
              <p>빠른 환승 정보는 추후 제공 예정이에요.</p>
              <ReportButton
                draft={{
                  kind: 'spot',
                  fromKey: lineKey,
                  toKey: nextKey,
                  station: name,
                  context: `→ ${nextLabel ?? ''} 갈아타기`,
                  terminus: dirChoices(lineKey, name, 'terminus'),
                  toNext: dirChoices(nextKey, name, 'next'),
                }}
              >
                알고 계시면 자리 제보
              </ReportButton>
              <TrainTimes lineKey={nextKey} station={name} walk={walk} />
            </div>
          )}
          {self && !branchesHere.length && <SelfSpots rows={self} runs={runs} />}
          {branchesHere.map((bi) => (
            <BranchTransfers
              key={bi}
              lineKey={lineKey}
              at={name}
              parent={runs[ri]}
              branch={runs[bi]}
              branchTitle={branchName(runs[bi], forks[bi]!)}
              rows={selfByStation.get(k) ?? []}
            />
          ))}
          {run?.note && noteAt(run) === name && <p className="unopened-note">{run.note}</p>}
          {branchesHere.map((bi) => (
            <button type="button" key={bi} className="fork" data-fork-of={bi} onClick={() => goRun(bi)}>
              <span aria-hidden>↳</span> {branchName(runs[bi], forks[bi]!)} 갈라짐
            </button>
          ))}
        </div>
      </li>
    );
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
      {diagram && !nextKey && <p className="exit-hint">내릴 역을 누르면 출구와 가까운 칸이 나와요.</p>}
      <div className="col-body" ref={bodyRef}>
        {!diagram && <p className="muted pad">노선도 정보가 없어 환승역만 보여드려요.</p>}
        {info?.pending && <p className="soon pad">이 노선의 빠른 환승 정보는 추후 제공 예정이에요. 지금은 노선도와 갈아탈 수 있는 역만 보여드려요.</p>}
        {runs.map((run, ri) => (
          <div className={forks[ri] ? 'run branch' : 'run'} key={ri} data-run={ri}>
            {(runs.length > 1 || run.label) && (
              <h3 className="run-label">{forks[ri] ? branchName(run, forks[ri]!) : (run.label ?? `${run.stations[0]} – ${run.stations[run.stations.length - 1]}`)}</h3>
            )}
            <ol className={['rail', run.loop && 'loop', (run.closed?.length || run.cut?.length) && 'segmented'].filter(Boolean).join(' ')}>
              {run.stations.map((s) => station(s, ri))}
              {run.loop && (
                <li className="st loop-end" aria-hidden style={stagger(n++, STATION_STAGGER_MAX)}>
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
            <ol className="rail">{offDiagram.map((k) => station(outByStation.get(k)![0].station))}</ol>
          </div>
        )}
      </div>
    </section>
  );
}
