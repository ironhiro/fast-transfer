/** 역의 공식 빠른하차 자리 (서울교통공사): 열차 방향 × 시설(엘리베이터·에스컬레이터·계단) → 칸-문 */
import { fetchFastExit } from '../api/seoul';
import { FACILITY_ORDER } from '../constants/seoul';
import { useData } from '../hooks/useData';
import { groupBy, koNumeric } from '../lib/collections';
import { splitKey } from '../lib/keys';
import { fastExitDirTitle, hasFastExit } from '../lib/seoul';
import { Cell } from './Cells';

/** reported: 제보로 받은 출구 자리가 있으면 '정보 없음' 안내를 하지 않는다 */
export function OfficialExits({ lineKey, station, reported }: { lineKey: string; station: string; reported: boolean }) {
  const { line } = splitKey(lineKey);
  const ok = hasFastExit(lineKey);
  const { data, error } = useData(ok ? () => fetchFastExit(line, station) : null, [line, station, ok]);
  if (!ok) return null;
  if (error) return <p className="muted">공식 빠른하차 정보를 불러오지 못했어요.</p>;
  if (!data) return <p className="muted">빠른하차 불러오는 중…</p>;
  // 1호선 코레일 구간 등은 공식 자리가 없다
  if (!data.rows.length) return reported ? null : <p className="muted">빠른하차 정보가 아직 없어요.</p>;

  // 방향 → 시설 → 칸-문
  return (
    <>
      {[...groupBy(data.rows, (r) => r.toward || r.ud)].map(([g, rows]) => (
        <div className="dir" key={g}>
          <div className="dir-head">{fastExitDirTitle(lineKey, station, g)}</div>
          {[...groupBy(rows, (r) => r.fac)]
            .sort((a, b) => FACILITY_ORDER.indexOf(a[0]) - FACILITY_ORDER.indexOf(b[0]))
            .map(([fac, same]) => (
              <div className="exit-row" key={fac}>
                <span>{fac}</span>
                <span className="cells">
                  {[...new Set(same.map((r) => r.cell))].sort(koNumeric).map((c) => (
                    <Cell key={c} cell={c} />
                  ))}
                </span>
              </div>
            ))}
        </div>
      ))}
    </>
  );
}
