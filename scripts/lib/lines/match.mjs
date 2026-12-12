/** 구간을 빠른 환승 데이터의 노선(권역 + 노선명)에 맞추기 */
import { OVERRIDES, SEGMENT_REGION } from '../../config/line-overrides.mjs';
import { lineKey } from '../regions.mjs';
import { stationKey } from '../../../shared/station.ts';

/**
 * 빠른 환승 데이터의 노선마다 그 노선에서 등장하는 역.
 * 수도권 1·3·4·7호선은 운영기관이 여럿이고 역마다 표기가 들쭉날쭉해 운영기관으로 나누지 않는다
 * (권역 규칙은 shared/regions.json, 웹과 같다)
 */
function stationsByLine(transfers) {
  const lineStations = new Map();
  const add = (k, name) => {
    if (!name) return;
    if (!lineStations.has(k)) lineStations.set(k, new Set());
    lineStations.get(k).add(stationKey(name));
  };
  for (const t of transfers) {
    const from = lineKey(t.operator, t.line);
    add(from, t.station);
    add(from, t.terminus);
    const to = lineKey(t.toOperator, t.toLine);
    add(to, t.station);
    add(to, t.toNextStation);
  }
  return lineStations;
}

/**
 * 빠른 환승 데이터에 나오는 노선.
 * 노선마다 이름이 같은 구간 중 역을 가장 많이 덮는 것부터 고름 (탐욕적 집합 덮개)
 * report: 노선마다 고른 구간(segs)과 끝내 못 찾은 역(missing)
 */
export function matchLines(segments, transfers) {
  const lineStations = stationsByLine(transfers);
  const lines = {};
  const report = [];
  for (const [k, wanted] of [...lineStations].sort()) {
    const [region, name] = k.split('\t');
    const cands = [...segments.values()].filter((s) => s.name === name);
    const chosen = [];
    const covered = new Set();
    for (;;) {
      let best = null;
      let gain = 0;
      for (const s of cands) {
        if (chosen.includes(s)) continue;
        const g = [...wanted].filter((w) => s.keys.has(w) && !covered.has(w)).length;
        if (g > gain) [best, gain] = [s, g];
      }
      if (!best) break;
      chosen.push(best);
      for (const w of wanted) if (best.keys.has(w)) covered.add(w);
    }
    const missing = [...wanted].filter((w) => !covered.has(w));
    if (chosen.length) {
      const runs = chosen.flatMap((s) => s.runs);
      lines[k] = { region, segments: chosen.map((s) => s.key), runs };
    }
    report.push({ k, segs: chosen.map((s) => s.key).join(', ') || '(없음)', missing });
  }
  return { lines, report };
}

/**
 * 빠른 환승 데이터와 상관없이 원본의 모든 구간을 노선도에 싣는다.
 * - OVERRIDES 가 이어 붙인 구간, 이미 고른 구간과 역이 모두 겹치는 구간(운영기관만 다른 중복)은 건너뜀
 * - 빠른 환승 데이터에 없는 노선(GTX-A, 서해선 등)은 노선도만 있는 노선으로 추가 (spots: false)
 * lines 에 더하고, 더한 구간의 설명을 돌려준다
 */
export function addLeftovers(lines, segments) {
  const segRegion = (s) => SEGMENT_REGION[s.key] ?? s.region;
  const used = new Set(Object.values(lines).flatMap((l) => l.segments));
  for (const o of Object.values(OVERRIDES).flat()) {
    for (const p of o.parts ?? []) if (p.seg) used.add(p.seg);
    for (const k of o.append ?? []) used.add(k);
  }
  const leftovers = [];
  for (const s of segments.values()) {
    if (used.has(s.key)) continue;
    const k = `${segRegion(s)}\t${s.name}`;
    const line = lines[k];
    const have = new Set(line?.runs.flatMap((r) => r.stations.map(stationKey)) ?? []);
    if (line && [...s.keys].every((x) => have.has(x))) continue; // 중복 구간
    if (line) {
      // 같은 노선인데 이어 붙이는 법을 모르는 구간: 따로 갈래로 붙이고 알림 (OVERRIDES 로 이어 붙일 것)
      line.segments.push(s.key);
      line.runs.push(...s.runs);
      leftovers.push(`${k.replace('\t', ' ')} ← ${s.key} (따로 붙임, OVERRIDES 로 잇기 권장)`);
      continue;
    }
    lines[k] = { region: segRegion(s), segments: [s.key], runs: s.runs, spots: false };
    leftovers.push(`${k.replace('\t', ' ')} ← ${s.key} (빠른 환승 데이터 없음, 노선도만)`);
  }
  return leftovers;
}
