import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { fetchTransfers, type Transfer, type TransfersResponse } from './api';
import {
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
  type LineInfo,
} from './lines';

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

  return (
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
                    <span className="chip" style={lineVars(k)}>
                      {lines.get(k)?.name ?? k}
                    </span>
                  </span>
                ))}
          </p>
        </div>
        {chain.length > 0 && (
          <button type="button" className="ghost" onClick={() => setChain([])}>
            처음부터
          </button>
        )}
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
                제공되는 노선도는 {DIAGRAM_SOURCE.date.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3')} 기준입니다.
              </p>
            }
          />
        </div>
      )}
    </div>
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
      return [...lines.values()].filter((l) => starts.has(l.key)).sort(byLabel).map((l) => ({ info: l, via: [] as string[] }));
    }
    const via = new Map<string, Set<string>>();
    for (const r of items) {
      if (fromKey(r) !== last) continue;
      const k = toKey(r);
      if (chain.includes(k)) continue;
      if (!via.has(k)) via.set(k, new Set());
      via.get(k)!.add(r.station);
    }
    return [...via]
      .map(([k, s]) => ({ info: lines.get(k)!, via: [...s].sort((a, b) => a.localeCompare(b, 'ko')) }))
      .filter((o) => o.info)
      .sort((a, b) => byLabel(a.info, b.info));
  }, [items, lines, chain, last]);

  // 첫 단계만 권역별로 나눔
  const groups = last ? [{ region: '', options }] : [...groupBy(options, (o) => o.info.region)].map(([region, options]) => ({ region, options }));
  let i = 0;
  return (
    <section className={last ? 'col picker' : 'col picker start'} aria-label="노선 선택">
      <h2 className="col-head">
        <span className="step-no">{chain.length + 1}</span>
        {last ? '갈아탈 노선' : '타고 있는 노선'}
      </h2>
      <div className="col-body">
        {options.length === 0 && <p className="muted pad">이 노선에서 갈아탈 수 있는 노선 정보가 없어요.</p>}
        {groups.map((g) => (
          <div className="group" key={g.region || 'all'}>
            {g.region && <h3 className="region">{g.region}</h3>}
            <ul className="options">
              {g.options.map(({ info, via }) => (
                <li key={info.key} style={{ '--i': Math.min(i++, 30) } as CSSProperties}>
                  <button type="button" className="option" style={lineVars(info.key)} onClick={() => onPick(info.key)}>
                    <strong>
                      <i className="swatch" aria-hidden />
                      {info.name}
                    </strong>
                    {last && info.region !== lines.get(last)?.region && <span className="op">{info.region}</span>}
                    {via.length > 0 && <span className="via">{via.join(' · ')}에서 환승</span>}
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
  onRemove: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);

  // 이 노선에서 다른 노선으로 갈아탈 수 있는 역 (노선도에서 표시만)
  const transferable = useMemo(() => {
    const s = new Set<string>();
    for (const r of items) if (fromKey(r) === lineKey) s.add(stationKey(r.station));
    return s;
  }, [items, lineKey]);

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
  const offDiagram = [...outByStation.keys()].filter((k) => !onDiagram.has(k));

  // 갈아탈 노선이 정해지면 그 환승역이 보이도록 세로 스크롤
  const target = outgoing.length ? 'out' : incoming.length ? 'in' : '';
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !target) return;
    const el = body.querySelector<HTMLElement>(`.st.is-${target}`);
    if (!el) return;
    const top = el.offsetTop - body.clientHeight / 3;
    body.scrollTo({ top: Math.max(0, top), behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [target, outgoing]);

  let n = 0;
  const selfShown = new Set<string>();
  const station = (name: string, extra?: React.ReactNode) => {
    const k = stationKey(name);
    const out = outByStation.get(k);
    const self = selfByStation.get(k);
    const showSelf = !!self && !selfShown.has(k);
    if (showSelf) selfShown.add(k);
    const cls = ['st', transferable.has(k) && 'is-transfer', out && 'is-out', inStations.has(k) && 'is-in']
      .filter(Boolean)
      .join(' ');
    return (
      <li key={`${n}-${name}`} className={cls} style={{ '--i': Math.min(n++, 40) } as CSSProperties}>
        <span className="dot" aria-hidden />
        <div className="st-main">
          <span className="st-name">
            {name}
            {inStations.has(k) && prevKey && (
              <em className="tag" style={lineVars(prevKey)}>
                ← {prevLabel}
              </em>
            )}
            {out && nextKey && (
              <em className="tag" style={lineVars(nextKey)}>
                → {nextLabel}
              </em>
            )}
          </span>
          {out && <Spots rows={out} />}
          {showSelf && <SelfSpots rows={self!} runs={runs} />}
          {extra}
        </div>
      </li>
    );
  };

  return (
    <section className="col line-col" style={lineVars(lineKey)} aria-label={`${info?.label ?? lineKey} 노선도`}>
      <h2 className="col-head">
        <span className="line-name">
          {info?.name ?? lineKey}
          {info && info.label !== info.name && info.region !== '수도권' && <small>{info.region}</small>}
        </span>
        <button type="button" className="x" onClick={onRemove} aria-label={`${info?.label ?? ''}부터 다시 고르기`}>
          ×
        </button>
      </h2>
      <div className="col-body" ref={bodyRef}>
        {!diagram && <p className="muted pad">노선도 정보가 없어 환승역만 보여드려요.</p>}
        {runs.map((run, ri) => (
          <div className="run" key={ri}>
            {(runs.length > 1 || run.label) && <h3 className="run-label">{run.label ?? `${run.stations[0]} – ${run.stations[run.stations.length - 1]}`}</h3>}
            <ol className={run.loop ? 'rail loop' : 'rail'}>
              {run.stations.map((s) => station(s))}
              {run.loop && (
                <li className="st loop-end" aria-hidden style={{ '--i': Math.min(n++, 40) } as CSSProperties}>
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

/* ---------- 같은 노선 안 갈아타기 (본선 ↔ 지선) ---------- */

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
function withRo(word: string): string {
  const last = word.replace(/[^가-힣]+$/, '').slice(-1);
  const code = last ? last.charCodeAt(0) - 0xac00 : -1;
  const jong = code >= 0 && code < 11172 ? code % 28 : 0;
  return word + (jong === 0 || jong === 8 ? '로' : '으로');
}

/* ---------- 빠른 환승 자리: 이 노선의 방면 × 갈아탄 노선의 방향 ---------- */

/** 갈아탄 뒤 방향 문구: "종각 방향", 환승기점이 다르면 "(청량리 방면)" 덧붙임 */
function towardText(rs: Transfer[], fallback?: (r: Transfer) => string): string {
  const next = rs[0].toNextStation;
  const base = rs.find((r) => r.transferBase)?.transferBase ?? '';
  if (!next) return base ? `${base} 방면` : fallback?.(rs[0]) || '방향 정보 없음';
  return base && stationKey(base) !== stationKey(next) ? `${next} 방향 (${base} 방면)` : `${next} 방향`;
}

function Spots({ rows, fallback }: { rows: Transfer[]; fallback?: (r: Transfer) => string }) {
  const byTerminus = groupBy(rows, (r) => r.terminus);
  const terms = [...byTerminus.keys()].sort(emptyLast);
  return (
    <div className="spots">
      {terms.map((t) => {
        // 갈아탄 뒤 방향마다 자리를 구하고, 자리가 같은 방향끼리 한 줄로 합침
        const byNext = groupBy(byTerminus.get(t)!, (r) => `${r.toNextStation}|${r.transferBase}`);
        const byCells = new Map<string, string[]>();
        for (const key of [...byNext.keys()].sort(emptyLast)) {
          const rs = byNext.get(key)!;
          const cells = uniqueSpots(rs).join(' ');
          if (!byCells.has(cells)) byCells.set(cells, []);
          byCells.get(cells)!.push(towardText(rs, fallback));
        }
        return (
          <div className="dir" key={t}>
            <div className="dir-head">{t ? `${t} 방면 열차에서` : '방면 정보 없음'}</div>
            {[...byCells].map(([cells, towards]) => (
              <div className="dir-row" key={cells}>
                <span className="toward">
                  {towards.map((tw) => (
                    <span key={tw}>→ {tw}</span>
                  ))}
                </span>
                <span className="cells">
                  {cells ? (
                    cells.split(' ').map((c) => (
                      <b className="cell" key={c} title={`${c.split('-')[0]}번째 칸 ${c.split('-')[1]}번 문`}>
                        {c}
                      </b>
                    ))
                  ) : (
                    <span className="muted">위치 정보 없음</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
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
