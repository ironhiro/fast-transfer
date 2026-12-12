/** 원본의 구간(rte_id + 노선명)을 갈래(run)로 나누기. 알려진 지선은 config/line-overrides.mjs 로 바로잡는다 */
import { OVERRIDES, RENAMES, ROUTE_LINE_ALIASES } from '../../config/line-overrides.mjs';
import { END } from '../../constants.mjs';
import { stationKey } from '../../../shared/station.ts';

/* ---------- 이름 맞추기 ---------- */

/** 표시용 역명: "다대포해수욕장역 [부산지하철1호선]" → "다대포해수욕장" */
export function displayName(sttnNm, segKey) {
  let n = sttnNm.replace(/\s*\[.*\]\s*$/, '').trim();
  if (n.length > 2 && n.endsWith('역')) n = n.slice(0, -1);
  return RENAMES[segKey]?.[n] ?? n;
}

/** 경유역 데이터의 노선명 → 빠른 환승 데이터의 노선명 */
function routeLineName(rteNm) {
  if (ROUTE_LINE_ALIASES[rteNm]) return ROUTE_LINE_ALIASES[rteNm];
  const m = rteNm.match(/^(?:부산지하철|대전지하철|광주)(\d호선)$/);
  return m ? m[1] : rteNm;
}

/* ---------- 구간을 갈래로 ---------- */

/** 한 구간의 행 → 갈래들. override: 보정, segRuns: 다른 구간의 갈래, allNames: 원본에 있는 모든 역명 */
function buildRuns(rows, override, segKey, segRuns, allNames) {
  // 같은 역 반복 제거
  const seen = new Set();
  const uniq = rows.filter((r) => {
    const k = `${r.sttn_id}|${r.sttn_seq}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  uniq.sort((a, b) => a.sttn_seq - b.sttn_seq || Number(a.sttn_id) - Number(b.sttn_id));

  if (override) {
    const own = (from = 1, to = END) =>
      uniq.filter((r) => r.sttn_seq >= from && r.sttn_seq <= to).map((r) => displayName(r.sttn_nm, segKey));
    return override.map((o) => {
      let stations;
      if (o.parts) {
        // 여러 조각을 순서대로 이어 붙임. 조각: { self }, { seg, exclude }, { names } (+ reverse)
        stations = [];
        for (const p of o.parts) {
          let xs = p.names ?? (p.seg ? segRuns(p.seg)?.[0]?.stations : own(p.from, p.to));
          if (!xs) {
            console.warn(`! ${segKey}: 조각 ${p.seg} 이(가) 없음`);
            continue;
          }
          if (p.exclude) xs = xs.filter((s) => !p.exclude.includes(s));
          if (p.reverse) xs = [...xs].reverse();
          for (const s of xs) if (s !== stations.at(-1)) stations.push(s);
        }
      } else {
        stations = [...(o.names ?? own(o.from, o.to))];
      }
      if (o.insert) {
        const { after, from, names } = o.insert;
        const src = new Set(segRuns(from)?.flatMap((r) => r.stations) ?? []);
        for (const n of names) if (!src.has(n)) console.warn(`! ${segKey}: 끼워 넣을 '${n}' 이(가) ${from} 에 없음`);
        const at = stations.indexOf(after);
        if (at < 0) console.warn(`! ${segKey}: '${after}' 을(를) 찾지 못해 끼워 넣지 못함`);
        else stations.splice(at + 1, 0, ...names);
      }
      for (const k of o.append ?? []) {
        const tail = segRuns(k)?.[0]?.stations;
        if (!tail) console.warn(`! ${segKey}: 이어 붙일 구간 ${k} 이(가) 없음`);
        else stations.push(...tail.filter((s) => s !== stations.at(-1)));
      }
      // 직접 적은 이름이 원본에 있는지 확인 (오타 방지)
      // 지선은 다른 구간의 역명을 적기도 하므로 원본 전체와 대조
      if (o.names) for (const n of o.names) if (!allNames.has(n)) console.warn(`! ${segKey}: '${n}' 이(가) 원본에 없음`);
      for (const n of [...(o.closed ?? []), ...(o.cut ?? [])])
        if (!stations.includes(n)) console.warn(`! ${segKey}: 미개통 표시할 '${n}' 이(가) 갈래에 없음`);
      const { label, loop, dirs, closed, cut, note } = o;
      return { label, loop, dirs, stations, closed, cut, note };
    });
  }

  // 순번이 겹치면 갈래를 나눔. 겹치지 않는 역은 역 ID 가 가장 가까운 갈래에 이어 붙임
  const runs = [];
  const bySeq = new Map();
  for (const r of uniq) {
    if (!bySeq.has(r.sttn_seq)) bySeq.set(r.sttn_seq, []);
    bySeq.get(r.sttn_seq).push(r);
  }
  for (const group of bySeq.values()) {
    if (runs.length === 0 || group.length > 1) {
      group.forEach((r, i) => {
        if (!runs[i]) runs[i] = [];
        runs[i].push(r);
      });
      continue;
    }
    const r = group[0];
    const id = Number(r.sttn_id);
    let best = runs[0];
    for (const run of runs) {
      const d = Math.abs(Number(run.at(-1).sttn_id) - id);
      if (d < Math.abs(Number(best.at(-1).sttn_id) - id)) best = run;
    }
    best.push(r);
  }
  return runs.map((run) => ({ stations: run.map((r) => displayName(r.sttn_nm, segKey)) }));
}

/** 원본 행 → 구간들 (rte_id + 노선명). 같은 구간이면 권역이 달라도 합친다 */
export function groupSegments(routes) {
  const segments = new Map();
  for (const r of routes) {
    const k = `${r.rte_id}|${r.rte_nm}`;
    if (!segments.has(k)) segments.set(k, { key: k, name: routeLineName(r.rte_nm), regions: {}, rows: [] });
    const s = segments.get(k);
    s.rows.push(r);
    if (r.sarea_nm) s.regions[r.sarea_nm] = (s.regions[r.sarea_nm] ?? 0) + 1;
  }
  return segments;
}

/** 구간마다 갈래(runs)·역(keys)·권역(region)을 채운다 */
export function resolveSegments(segments, routes) {
  const allNames = new Set(routes.map((r) => displayName(r.sttn_nm, `${r.rte_id}|${r.rte_nm}`)));
  // 보정이 다른 구간을 이어 붙이거나 빌려 쓰므로, 필요한 구간을 그때그때 먼저 만든다
  const segRuns = (k) => {
    const s = segments.get(k);
    if (!s) return undefined;
    s.runs ??= buildRuns(s.rows, OVERRIDES[s.key], s.key, segRuns, allNames);
    return s.runs;
  };
  for (const k of segments.keys()) segRuns(k);
  for (const s of segments.values()) {
    s.keys = new Set(s.runs.flatMap((r) => r.stations.map(stationKey)));
    s.region = Object.entries(s.regions).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  }
}
