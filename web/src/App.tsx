/** 화면 뼈대: 머리말, 고른 노선들의 노선도 칸, 오른쪽 끝의 노선 고르기, 맨 아래 데이터 출처 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchTransfers, type TransfersResponse } from './api/transfers';
import { LineBadge } from './components/LineBadge';
import { LineColumn } from './components/LineColumn';
import { Picker } from './components/Picker';
import { ReportButton, ReportProvider } from './components/report/ReportProvider';
import { Sources } from './components/Sources';
import { DIAGRAM_LINKS, DIAGRAMS } from './lib/diagram';
import { fromKey, toKey } from './lib/keys';
import { collectLines } from './lib/lines';
import { reduceMotion } from './lib/motion';
import { fixTransferStations } from './lib/transfers';

export default function App() {
  const [data, setData] = useState<TransfersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 고른 노선들 (lineKey). 앞에서부터 순서대로 갈아탐 */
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
                      {i > 0 && (
                        <span className="arrow" aria-label="에서 갈아타고">
                          →
                        </span>
                      )}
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
              const next = chain[i + 1];
              const prev = chain[i - 1];
              return (
                <LineColumn
                  key={`${i}-${key}`}
                  info={lines.get(key)}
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
            <Picker key={chain.join('|') || 'start'} items={items} lines={lines} chain={chain} onPick={(k) => setChain([...chain, k])} />
          </div>
        )}

        <Sources />
      </div>
    </ReportProvider>
  );
}
