import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { fetchTransfers, type Transfer, type TransfersResponse } from './api';
import {
  DIAGRAM_LINKS,
  DIAGRAMS,
  DIAGRAM_SOURCE,
  byLabel,
  collectLines,
  fixTransferStations,
  fromKey,
  lineColor,
  stationKey,
  textOn,
  toKey,
  type LineDiagram,
  type Run,
  direction,
  dirLabel,
  loopDirName,
  dirChoices,
  arrivalChoices,
  exitsAt,
  walkTime,
  WALK_SOURCE,
  type LineInfo,
} from './lines';
import { LineBadge } from './LineBadge';
import { ReportButton, ReportProvider, type ReportDraft } from './Report';
import { OfficialExits, TrainTimes, hasFastExit } from './Seoul';

/**
 * 목록이 차례로 나타나는 애니메이션의 순번(--i) 상한. 순번 × 지연(App.css)이 길어지지 않도록
 * 노선 고르기는 30번째(약 0.5초), 역 목록은 40번째(약 0.7초)부터 같이 나온다
 */
const OPTION_STAGGER_MAX = 30;
const STATION_STAGGER_MAX = 40;
const stagger = (i: number, max: number) => ({ '--i': Math.min(i, max) }) as CSSProperties;
/** 역으로 스크롤할 때 칸 위쪽에 남기는 여백 */
const SCROLL_MARGIN_PX = 12;

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** 노선 색을 CSS 변수로: --c 노선 색, --on 그 위 글자색 */
const lineVars = (key: string, extra?: CSSProperties): CSSProperties => {
  const c = lineColor(key);
  return { '--c': c, '--on': textOn(c), ...extra } as CSSProperties;
};

export default function App() {
  const [data, setData] = useState<TransfersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 고른 노선들 (운영기관\t노선명). 앞에서부터 순서대로 갈아탐 */
  const [chain, setChain] = useState<string[]>([]);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetchTransfers(ac.signal)
      .then(setData)
      .catch((e) => {
        if (!ac.signal.aborted) setError(String(e.message ?? e));
      });
    return () => ac.abort();
  }, []);

  const items = useMemo(() => fixTransferStations(data?.items ?? []), [data]);
  const lines = useMemo(() => collectLines(items), [items]);

  // 노선이 추가되면 빠른 환승 자리가 표시된 열(갈아타기 전 노선)을 왼쪽 끝에 맞춤.
  // 화면이 넓으면 그 오른쪽으로 새 노선과 선택 목록까지 함께 보이고, 좁으면 밀어서 넘겨 봄
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const cols = track.querySelectorAll<HTMLElement>(':scope > .col');
    const target = cols[Math.max(0, chain.length - 2)];
    if (!target) return;
    track.scrollTo({ left: target.offsetLeft, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [chain.length]);

  const rowsBetween = (a: string, b: string) => items.filter((r) => fromKey(r) === a && toKey(r) === b);
  // 빠른 환승 정보가 없는 노선과 갈아탈 때: 노선도에서 함께 지나는 역만
  const pendingBetween = (a: string, b: string) => (rowsBetween(a, b).length ? [] : (DIAGRAM_LINKS.get(a)?.get(b) ?? []));

  return (
    <ReportProvider>
    <div className="app">
      <header className="top">
        <div>
          <h1>빠른 환승 안내</h1>
          <p className="route" aria-live="polite">
            {chain.length === 0
              ? '타고 있는 노선부터 고르세요.'
              : chain.map((k, i) => (
                  <span key={`${i}-${k}`} className="hop">
                    {i > 0 && <span className="arrow" aria-label="에서 갈아타고">→</span>}
                    <LineBadge lineKey={k} size="sm" label={lines.get(k)?.label ?? k} />
                  </span>
                ))}
          </p>
        </div>
        <div className="top-actions">
          <ReportButton draft={{ kind: 'other' }} className="ghost">
            제보하기
          </ReportButton>
          {chain.length > 0 && (
            <button type="button" className="ghost" onClick={() => setChain([])}>
              처음부터
            </button>
          )}
        </div>
      </header>

      {error && <p className="notice">데이터를 불러오지 못했습니다: {error}</p>}
      {!data && !error && <p className="notice muted">불러오는 중…</p>}

      {data && (
        <div className="track" ref={trackRef}>
          {chain.map((key, i) => {
            const info = lines.get(key);
            const next = chain[i + 1];
            const prev = chain[i - 1];
            return (
              <LineColumn
                key={`${i}-${key}`}
                info={info}
                lineKey={key}
                diagram={DIAGRAMS[key]}
                items={items}
                outgoing={next ? rowsBetween(key, next) : []}
                nextKey={next}
                nextLabel={next ? lines.get(next)?.name : undefined}
                incoming={prev ? rowsBetween(prev, key) : []}
                prevKey={prev}
                prevLabel={prev ? lines.get(prev)?.name : undefined}
                pendingOut={next ? pendingBetween(key, next) : []}
                pendingIn={prev ? pendingBetween(prev, key) : []}
                onRemove={() => setChain(chain.slice(0, i))}
              />
            );
          })}
          <Picker
            key={chain.join('|') || 'start'}
            items={items}
            lines={lines}
            chain={chain}
            onPick={(k) => setChain([...chain, k])}
            footer={
              <p className="source">
                빠른 환승: 국토교통부_철도역 빠른 환승 정보
                <br />
                환승 시간: {WALK_SOURCE.source.replace(/ \(.*$/, '')}
                <br />
                열차 시간표·빠른하차: 서울교통공사 (공공데이터포털)
                <br />
                제공되는 노선도는 {DIAGRAM_SOURCE.date.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3')} 기준입니다.
              </p>
            }
          />
        </div>
      )}
    </div>
    </ReportProvider>
  );
}

/* ---------- 오른쪽: 노선 고르기 ---------- */

function Picker({
  items,
  lines,
  chain,
  onPick,
  footer,
}: {
  items: Transfer[];
  lines: Map<string, LineInfo>;
  chain: string[];
  onPick: (key: string) => void;
  footer: React.ReactNode;
}) {
  const last = chain[chain.length - 1];

  // 첫 단계: 모든 노선을 권역별로. 이후: 마지막 노선에서 갈아탈 수 있는 노선과 환승역
  const options = useMemo(() => {
    if (!last) {
      const starts = new Set(items.map(fromKey));
      return [...lines.values()]
        .filter((l) => starts.has(l.key) || l.pending)
        .sort(byLabel)
        .map((l) => ({ info: l, via: [] as string[] }));
    }
    const via = new Map<string, Set<string>>();
    for (const r of items) {
      if (fromKey(r) !== last) continue;
      const k = toKey(r);
      if (chain.includes(k)) continue;
      if (!via.has(k)) via.set(k, new Set());
      via.get(k)!.add(r.station);
    }
    // 빠른 환승 정보가 없는 노선과는 노선도에서 함께 지나는 역으로
    for (const [k, names] of DIAGRAM_LINKS.get(last) ?? []) {
      if (chain.includes(k) || via.has(k)) continue;
      via.set(k, new Set(names));
    }
    return [...via]
      .map(([k, s]) => ({ info: lines.get(k)!, via: [...s].sort((a, b) => a.localeCompare(b, 'ko')) }))
      .filter((o) => o.info)
      .sort((a, b) => byLabel(a.info, b.info));
  }, [items, lines, chain, last]);

  // 첫 단계만 권역별로 나눔
  const isPending = (info: LineInfo) => !!(info.pending || (last && lines.get(last)?.pending));
  const anyPending = options.some((o) => isPending(o.info));
  const soonTag = (
    <span className="soon-tag" title="빠른 환승 정보 추후 제공 예정">
      준비 중<span className="sr-only"> (빠른 환승 정보 추후 제공 예정)</span>
    </span>
  );
  const groups = last ? [{ region: '', options }] : [...groupBy(options, (o) => o.info.region)].map(([region, options]) => ({ region, options }));
  let i = 0;
  return (
    <section className={last ? 'col picker' : 'col picker start'} aria-label="노선 선택">
      <h2 className="col-head">
        <span className="step-no">{chain.length + 1}</span>
        {last ? '갈아탈 노선' : '타고 있는 노선'}
      </h2>
      <div className="col-body">
        {anyPending && (
          <p className="soon-legend">
            <span className="soon-tag" aria-hidden="true">준비 중</span> 빠른 환승 정보 추후 제공 예정
          </p>
        )}
        {options.length === 0 && <p className="muted pad">이 노선에서 갈아탈 수 있는 노선 정보가 없어요.</p>}
        {groups.map((g) => (
          <div className="group" key={g.region || 'all'}>
            {g.region && <h3 className="region">{g.region}</h3>}
            <ul className="options">
              {g.options.map(({ info, via }) => (
                <li key={info.key} style={stagger(i++, OPTION_STAGGER_MAX)}>
                  <button type="button" className="option" style={lineVars(info.key)} onClick={() => onPick(info.key)}>
                    <strong>
                      <LineBadge lineKey={info.key} />
                      <span className="option-name">{info.name}</span>
                    </strong>
                    {!last && isPending(info) && soonTag}
                    {last && info.region !== lines.get(last)?.region && <span className="op">{info.region}</span>}
                    {last && (via.length > 0 || isPending(info)) && (
                      <span className="via">
                        {via.length > 0 && `${via.join(' · ')}에서 환승`}
                        {isPending(info) && soonTag}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {footer}
      </div>
    </section>
  );
}

/* ---------- 왼쪽: 수직 노선도 ---------- */

function LineColumn({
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
    if (!body || !(el instanceof HTMLElement)) return;
    body.scrollTo({ top: Math.max(0, el.offsetTop - SCROLL_MARGIN_PX), behavior: reduceMotion() ? 'auto' : 'smooth' });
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
    if (!el) return;
    const top = el.offsetTop - body.clientHeight / 3;
    body.scrollTo({ top: Math.max(0, top), behavior: reduceMotion() ? 'auto' : 'smooth' });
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
        <li key={`${n}-${name}`} className={['st is-closed', run.cut?.includes(name) && 'link-cut'].filter(Boolean).join(' ')} style={stagger(n++, STATION_STAGGER_MAX)}>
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
              foot={<TrainTimes lineKey={nextKey} station={name} walk={walkTime(lineKey, nextKey, name)?.minutes} />}
            />
          )}
          {pOut && (
            <div className="spots pending">
              {nextKey && <WalkLine from={lineKey} to={nextKey} station={name} toLabel={nextLabel ?? ''} />}
              <p>빠른 환승 정보는 추후 제공 예정이에요.</p>
              {nextKey && (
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
              )}
              {nextKey && <TrainTimes lineKey={nextKey} station={name} walk={walkTime(lineKey, nextKey, name)?.minutes} />}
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
          {info && info.label !== info.name && info.region !== '수도권' && <small>{info.region}</small>}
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

/* ---------- 미개통 ---------- */

/** 미개통 사유를 붙일 역: 갈래 순서상 처음 나오는 미개통 역, 없으면 처음 끊긴 역 */
function noteAt(run: Run): string | undefined {
  return run.stations.find((s) => run.closed?.includes(s)) ?? run.stations.find((s) => run.cut?.includes(s));
}

/* ---------- 갈라지는 노선 ---------- */

interface Fork {
  /** 분기역 (stationKey) */
  at: string;
  /** 분기역 반대쪽 끝 역 (표시용) */
  toward: string;
}

/** 갈래마다 분기 정보. 첫 갈래와, 앞 갈래와 이어지지 않는 갈래는 null */
function forkPoints(runs: { stations: string[] }[]): (Fork | null)[] {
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
function branchName(run: { label?: string; loop?: boolean }, f: Fork): string {
  if (!run.label) return `${f.toward} 방면`;
  if (run.loop) return run.label; // 순환 구간은 방면이 없음
  // '서동탄 지선'처럼 이름에 끝 역이 들어 있으면 방면을 덧붙이지 않음
  if (run.label.includes('방면') || stationKey(run.label).includes(stationKey(f.toward))) return run.label;
  return `${run.label} (${f.toward} 방면)`;
}

/* ---------- 같은 노선 안 갈아타기 (본선 ↔ 지선) ---------- */

/**
 * 분기역에서 본선 ↔ 지선 갈아타기. 본선은 양쪽 방향(순환선은 외선·내선순환)을 모두 보여 주고,
 * 빠른 환승 데이터에 없는 방향은 '추후 제공 예정'으로 둔다.
 */
function BranchTransfers({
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
  const inParent = (st: string) => !!st && stationKey(st) !== stationKey(at) && parent.stations.some((s) => stationKey(s) === stationKey(st));
  const i = parent.stations.findIndex((s) => stationKey(s) === stationKey(at));
  const n = parent.stations.length;
  // 분기역이 본선 끝이면 한 방향뿐
  const dirs = (['f', 'b'] as const).filter((d) => parent.loop || (d === 'f' ? i < n - 1 : i > 0));
  const neighbor = (d: 'f' | 'b') => parent.stations[(i + (d === 'f' ? 1 : -1) + n) % n];

  // 본선 열차 → 지선: 종착역이 본선 쪽, 갈아탄 뒤 다음 역이 없거나 지선 쪽
  const toBranch = (d: 'f' | 'b') =>
    rows.filter((r) => inParent(r.terminus) && !inParent(r.toNextStation) && direction(parent, at, r.terminus) === d);
  // 지선 열차 → 본선: 갈아탄 뒤 다음 역이 본선 쪽
  const toParent = (d: 'f' | 'b') =>
    rows.filter((r) => !inParent(r.terminus) && inParent(r.toNextStation) && direction(parent, at, r.toNextStation) === d);

  const parentName = parent.label ?? '본선';
  const pending = <span className="muted">추후 제공 예정</span>;
  // 제보 양식에 채울 값: 본선 쪽 방면(순환선은 다음 역, 아니면 끝 역)과 지선 쪽 다음 역
  const parentEnd = (d: 'f' | 'b') => (parent.loop ? neighbor(d) : d === 'f' ? parent.stations[n - 1] : parent.stations[0]);
  const bi = branch.stations.findIndex((s) => stationKey(s) === stationKey(at));
  const branchNext = branch.stations[bi === 0 ? 1 : branch.stations.length - 2] ?? '';
  const draft = (context: string, terminus: { label: string; value: string }, toNext: { label: string; value: string }, rs: Transfer[]): ReportDraft => ({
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
          ⇄ {parentName} ↔ {branch.label ?? branchTitle} 갈아타기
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
            {branch.label ?? branchTitle} → {parentName}
          </div>
          {dirs.map((d) => {
            const rs = toParent(d);
            return (
              <div className="dir-row" key={d}>
                <span className="toward">
                  <span>
                    → {dirLabel(parent, d)} ({neighbor(d)} 방향)
                  </span>
                </span>
                <span className="cells-line">
                  {rs.length ? <Cells rows={rs} /> : pending}
                  <ReportButton
                    draft={draft(
                      `${branch.label ?? branchTitle} 열차에서 → ${dirLabel(parent, d)}`,
                      { label: `${branch.label ?? branchTitle} 열차`, value: rs[0]?.terminus ?? at },
                      { label: `${dirLabel(parent, d)} (${neighbor(d)} 방향)`, value: rs[0]?.toNextStation ?? neighbor(d) },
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

function SelfSpots({ rows, runs }: { rows: Transfer[]; runs: { label?: string; stations: string[] }[] }) {
  const has = (run: { stations: string[] }, st: string) => run.stations.some((s) => stationKey(s) === stationKey(st));
  const here = runs.filter((run) => has(run, rows[0].station));
  const labels = here.map((run) => run.label).filter(Boolean) as string[];
  // 방향 정보가 없는 행은 타고 온 열차의 종착역이 없는 갈래로 갈아타는 것
  const fallback = (r: Transfer) => {
    const to = here.filter((run) => !has(run, r.terminus)).map((run) => run.label).filter(Boolean);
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

/** '지선' → '지선으로', '본선(순환)' → '본선(순환)으로'. 받침이 없거나 ㄹ이면 '로' */
/** 한글 음절 '가'(U+AC00)부터 11,172자, 음절마다 받침 28가지(0 은 받침 없음) */
const HANGUL_FIRST = 0xac00;
const HANGUL_COUNT = 11172;
const JONG_COUNT = 28;
const JONG_RIEUL = 8;

/** 조사 '(으)로': 받침이 없거나 ㄹ 받침이면 '로' */
function withRo(word: string): string {
  const last = word.replace(/[^가-힣]+$/, '').slice(-1);
  const code = last ? last.charCodeAt(0) - HANGUL_FIRST : -1;
  const jong = code >= 0 && code < HANGUL_COUNT ? code % JONG_COUNT : 0;
  return word + (jong === 0 || jong === JONG_RIEUL ? '로' : '으로');
}

/* ---------- 환승 시간 ---------- */

/** 걸어서 갈아타는 시간. 모르면 제보를 받는다 */
function WalkLine({ from, to, station, toLabel }: { from: string; to: string; station: string; toLabel: string }) {
  const w = walkTime(from, to, station);
  return (
    <div className="walk">
      {w ? (
        <span>
          걸어서 <b>약 {w.minutes}분</b>
          {w.meters !== undefined && <small> · 최단 {w.meters}m</small>}
        </span>
      ) : (
        <>
          <span className="muted">걷는 시간 정보 없음</span>
          <ReportButton draft={{ kind: 'walk', fromKey: from, toKey: to, station, context: `→ ${toLabel} 환승 시간` }}>시간 제보</ReportButton>
        </>
      )}
    </div>
  );
}

/* ---------- 빠른하차 ---------- */

/** 역 이름을 누르면 펼치는 빠른하차 자리: 공식(시설별) + 제보(방면별 출구) → 칸-문 */
function ExitPanel({ lineKey, station }: { lineKey: string; station: string }) {
  const exits = exitsAt(lineKey, station);
  const choices = arrivalChoices(lineKey, station);
  const labelOf = (t: string) => choices.find((c) => stationKey(c.value) === stationKey(t))?.label ?? `${t} 방면 열차`;
  return (
    <div className="spots exits">
      <OfficialExits lineKey={lineKey} station={station} reported={exits.length > 0} />
      {exits.length === 0 && !hasFastExit(lineKey) && <p className="muted">빠른하차 정보가 아직 없어요.</p>}
      {[...groupBy(exits, (e) => e.terminus)].map(([t, list]) => (
        <div className="dir" key={t}>
          <div className="dir-head">{labelOf(t)}에서 · 출구 (제보)</div>
          {list.map((e) => (
            <div className="exit-row" key={e.exit}>
              <span>{e.exit}번 출구</span>
              <b className="cell" title={`${e.car}번째 칸 ${e.door}번 문`}>
                {e.car}-{e.door}
              </b>
            </div>
          ))}
        </div>
      ))}
      <ReportButton draft={{ kind: 'exit', lineKey, station, context: '빠른하차', terminus: choices }}>빠른하차 제보</ReportButton>
    </div>
  );
}

/* ---------- 빠른 환승 자리: 이 노선의 방면 × 갈아탄 노선의 방향 ---------- */

/** 갈아탄 뒤 방향 문구: "종각 방향", 환승기점이 다르면 "(청량리 방면)" 덧붙임 */
function towardText(rs: Transfer[], fallback?: (r: Transfer) => string): string {
  const next = rs[0].toNextStation;
  const base = rs.find((r) => r.transferBase)?.transferBase ?? '';
  if (!next) return base ? `${base} 방면` : fallback?.(rs[0]) || '방향 정보 없음';
  // 갈아탈 노선이 순환선이면 외선·내선순환으로
  const loop = loopDirName(toKey(rs[0]), rs[0].station, next);
  if (loop) return `${loop} (${next} 방향)`;
  return base && stationKey(base) !== stationKey(next) ? `${next} 방향 (${base} 방면)` : `${next} 방향`;
}

function Spots({ rows, fallback, head, foot }: { rows: Transfer[]; fallback?: (r: Transfer) => string; head?: ReactNode; foot?: ReactNode }) {
  const byTerminus = groupBy(rows, (r) => r.terminus);
  const terms = [...byTerminus.keys()].sort(emptyLast);
  return (
    <div className="spots">
      {head}
      {terms.map((t) => {
        // 갈아탄 뒤 방향마다 자리를 구하고, 자리가 같은 방향끼리 한 줄로 합침
        const byNext = groupBy(byTerminus.get(t)!, (r) => `${r.toNextStation}|${r.transferBase}`);
        const byCells = new Map<string, { towards: string[]; rows: Transfer[] }>();
        for (const key of [...byNext.keys()].sort(emptyLast)) {
          const rs = byNext.get(key)!;
          const cells = uniqueSpots(rs).join(' ');
          if (!byCells.has(cells)) byCells.set(cells, { towards: [], rows: [] });
          byCells.get(cells)!.towards.push(towardText(rs, fallback));
          byCells.get(cells)!.rows.push(...rs);
        }
        return (
          <div className="dir" key={t}>
            <div className="dir-head">{headText(byTerminus.get(t)![0], t)}</div>
            {[...byCells].map(([cells, { towards, rows: rs }]) => (
              <div className="dir-row" key={cells}>
                <span className="toward">
                  {towards.map((tw) => (
                    <span key={tw}>→ {tw}</span>
                  ))}
                </span>
                <span className="cells-line">
                  <Cells rows={rs} />
                  <ReportButton draft={spotDraft(rs, headText(rs[0], t), fallback)} />
                </span>
              </div>
            ))}
          </div>
        );
      })}
      {foot}
    </div>
  );
}

/** 빠른 환승 자리 제보 양식: 이 줄의 방면과 갈아탄 뒤 방향들 */
function spotDraft(rs: Transfer[], head: string, fallback?: (r: Transfer) => string): ReportDraft {
  const r = rs[0];
  const toNext = new Map<string, string>();
  for (const x of rs) if (!toNext.has(x.toNextStation)) toNext.set(x.toNextStation, towardText([x], fallback));
  return {
    kind: 'spot',
    fromKey: fromKey(r),
    toKey: toKey(r),
    station: r.station,
    context: `${head} → ${r.toLine}`,
    terminus: [{ label: head.replace(/에서$/, ''), value: r.terminus }],
    toNext: [...toNext].map(([value, label]) => ({ value, label })),
    car: r.car ?? undefined,
    door: r.door ?? undefined,
  };
}

/** 타고 있는 열차 방면: 순환선이면 '외선순환 (영등포구청 방면) 열차에서' */
function headText(r: Transfer, t: string): string {
  if (!t) return '방면 정보 없음';
  const loop = loopDirName(fromKey(r), r.station, t);
  return loop ? `${loop} (${t} 방면) 열차에서` : `${t} 방면 열차에서`;
}

/** 칸-문 자리 */
function Cells({ rows }: { rows: Transfer[] }) {
  const cells = uniqueSpots(rows);
  return (
    <span className="cells">
      {cells.length ? (
        cells.map((c) => (
          <b className="cell" key={c} title={`${c.split('-')[0]}번째 칸 ${c.split('-')[1]}번 문`}>
            {c}
          </b>
        ))
      ) : (
        <span className="muted">위치 정보 없음</span>
      )}
    </span>
  );
}

/* ---------- 도움 함수 ---------- */

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return m;
}

const emptyLast = (a: string, b: string) => (!a ? 1 : !b ? -1 : a.localeCompare(b, 'ko'));

/** "칸-문" 문자열로 중복 없이, 칸·문 순서대로 */
function uniqueSpots(rows: Transfer[]): string[] {
  const spots = rows
    .filter((r) => r.car != null && r.door != null)
    .map((r) => [r.car!, r.door!] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([c, d]) => `${c}-${d}`);
  return [...new Set(spots)];
}
