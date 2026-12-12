/** 오른쪽 끝 칸: 타고 있는 노선 / 갈아탈 노선 고르기 */
import { useMemo } from 'react';
import type { Transfer } from '../api/transfers';
import { OPTION_STAGGER_MAX } from '../constants/ui';
import { groupBy } from '../lib/collections';
import { lineVars } from '../lib/colors';
import { startOptions, transferOptions, type LineInfo, type LineOption } from '../lib/lines';
import { stagger } from '../lib/motion';
import { LineBadge } from './LineBadge';

export function Picker({
  items,
  lines,
  chain,
  onPick,
}: {
  items: Transfer[];
  lines: Map<string, LineInfo>;
  chain: string[];
  onPick: (key: string) => void;
}) {
  const last = chain[chain.length - 1];

  // 첫 단계: 모든 노선을 권역별로. 이후: 마지막 노선에서 갈아탈 수 있는 노선과 환승역
  const options = useMemo(
    () => (chain.length ? transferOptions(items, lines, chain) : startOptions(items, lines)),
    [items, lines, chain],
  );

  const isPending = (info: LineInfo) => info.pending || !!lines.get(last)?.pending;
  const anyPending = options.some((o) => isPending(o.info));
  const soonTag = (
    <span className="soon-tag" title="빠른 환승 정보 추후 제공 예정">
      준비 중<span className="sr-only"> (빠른 환승 정보 추후 제공 예정)</span>
    </span>
  );
  // 첫 단계만 권역별로 나눔
  const groups: [string, LineOption[]][] = last ? [['', options]] : [...groupBy(options, (o) => o.info.region)];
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
            <span className="soon-tag" aria-hidden="true">
              준비 중
            </span>{' '}
            빠른 환승 정보 추후 제공 예정
          </p>
        )}
        {options.length === 0 && <p className="muted pad">이 노선에서 갈아탈 수 있는 노선 정보가 없어요.</p>}
        {groups.map(([region, list]) => (
          <div className="group" key={region}>
            {region && <h3 className="region">{region}</h3>}
            <ul className="options">
              {list.map(({ info, via }) => (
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
      </div>
    </section>
  );
}
