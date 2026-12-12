/** 만든 노선도를 빠른 환승 데이터와 대조 */
import { lineKey } from '../regions.mjs';
import { stationKey } from '../../../shared/station.ts';

/** 역 → 이웃 역들 */
function neighbors(line) {
  const m = new Map();
  const link = (a, b) => {
    if (!m.has(a)) m.set(a, new Set());
    m.get(a).add(b);
  };
  for (const run of line.runs) {
    const ks = run.stations.map(stationKey);
    ks.forEach((s, i) => {
      if (i > 0) link(s, ks[i - 1]);
      if (i < ks.length - 1) link(s, ks[i + 1]);
    });
    if (run.loop && ks.length > 2) {
      link(ks[0], ks.at(-1));
      link(ks.at(-1), ks[0]);
    }
  }
  return m;
}

/** "환승 후 다음 역"이 노선도에서 환승역의 이웃인지. 결과: 노선 → { ok, n, bad } */
export function checkNeighbors(lines, transfers) {
  const check = new Map();
  const near = new Map();
  for (const t of transfers) {
    if (!t.toNextStation) continue;
    const k = lineKey(t.toOperator, t.toLine);
    const line = lines[k];
    if (!line) continue;
    if (!near.has(k)) near.set(k, neighbors(line));
    const ok = near.get(k).get(stationKey(t.station))?.has(stationKey(t.toNextStation)) ?? false;
    const c = check.get(k) ?? { ok: 0, n: 0, bad: new Set() };
    c.n++;
    if (ok) c.ok++;
    else c.bad.add(`${t.station}→${t.toNextStation}`);
    check.set(k, c);
  }
  return check;
}
