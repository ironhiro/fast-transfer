/** 빠른 환승 자리: 이 노선의 방면 × 갈아탄 노선의 방향 → 칸-문 */
import type { ReactNode } from 'react';
import type { Transfer } from '../api/transfers';
import { spotGroups, type TowardFallback } from '../lib/spotGroups';
import { Cells } from './Cells';
import { ReportButton } from './report/ReportProvider';

/** head: 맨 위(걷는 시간 등), foot: 맨 아래(다음 열차 등) */
export function Spots({ rows, fallback, head, foot }: { rows: Transfer[]; fallback?: TowardFallback; head?: ReactNode; foot?: ReactNode }) {
  return (
    <div className="spots">
      {head}
      {spotGroups(rows, fallback).map((g) => (
        <div className="dir" key={g.terminus}>
          <div className="dir-head">{g.head}</div>
          {g.lines.map((line) => (
            <div className="dir-row" key={line.id}>
              <span className="toward">
                {line.towards.map((tw) => (
                  <span key={tw}>→ {tw}</span>
                ))}
              </span>
              <span className="cells-line">
                <Cells rows={line.rows} />
                <ReportButton draft={line.draft} />
              </span>
            </div>
          ))}
        </div>
      ))}
      {foot}
    </div>
  );
}
