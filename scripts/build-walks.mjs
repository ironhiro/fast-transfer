#!/usr/bin/env node
/**
 * 서울교통공사_환승역거리 소요시간 정보(공공데이터포털 15044419, CSV)를 shared/data/walks.json 으로 바꾼다.
 *
 *   node scripts/build-walks.mjs <내려받은 CSV> --date 20260831
 *
 * - CSV 는 로그인 없이 https://www.data.go.kr/data/15044419/fileData.do 에서 내려받는다 (CP949)
 * - 노선·역 이름을 노선도(lines.json)에 맞추고, 노선도에 없는 행은 건너뛰며 알려 준다
 * - 소요시간은 최단 거리를 초속 1.2m 로 나눈 값. 원본의 시간이 거리와 크게 어긋나면 거리로 다시 계산한다
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { LINE_ALIASES } from './config/walk-aliases.mjs';
import { SEC_PER_MIN, WALK_SPEED, WALK_TOLERANCE_SEC } from './constants.mjs';
import { LINES_JSON, SHARED, WALKS_JSON, readJson, rel } from './lib/paths.mjs';
import { stationKey } from '../shared/station.ts';

const OUT = WALKS_JSON;
/** 원본 노선이 모두 수도권 */
const REGION = '수도권';

const args = process.argv.slice(2);
const at = args.indexOf('--date');
const date = at >= 0 ? args[at + 1] : undefined;
const file = args.find((a, i) => !a.startsWith('--') && i !== at + 1);
if (!file || !/^\d{8}$/.test(date ?? '')) {
  console.error('사용법: node scripts/build-walks.mjs <CSV> --date YYYYMMDD');
  process.exit(1);
}

const { lines } = readJson(LINES_JSON);
/** 원본 역명 → 노선도 역명 (shared/seoul.json 의 역 이름 대응을 뒤집어서. 예: 이수 → 총신대입구) */
const STATION_ALIASES = Object.fromEntries(
  Object.values(readJson(`${SHARED}/seoul.json`).stationAliases).flatMap((m) => Object.entries(m).map(([ours, api]) => [api, ours])),
);

function lineName(raw) {
  const n = /^\d$/.test(raw) ? `${raw}호선` : raw;
  for (const c of [LINE_ALIASES[n], n, n.replace(/선$/, '')]) if (c && lines[`${REGION}\t${c}`]) return c;
  return null;
}
function stationOn(line, raw) {
  const all = lines[`${REGION}\t${line}`].runs.flatMap((r) => r.stations);
  for (const c of [raw, STATION_ALIASES[raw]]) {
    const hit = c && all.find((s) => stationKey(s) === stationKey(c));
    if (hit) return hit;
  }
  return null;
}

const text = new TextDecoder('euc-kr').decode(readFileSync(file));
const rows = text.split(/\r?\n/).slice(1).filter((l) => l.trim());
const walks = [];
const skipped = [];
const recalculated = [];
for (const row of rows) {
  const [, lineNo, station, toRaw, metersRaw, time] = row.split(',').map((s) => s.trim());
  const line = lineName(lineNo);
  const to = lineName(toRaw);
  const name = line && stationOn(line, station);
  const meters = Number(metersRaw);
  const [mm, ss] = (time ?? '').split(':').map(Number);
  if (!line || !to || !name || !Number.isFinite(meters) || !Number.isFinite(mm * SEC_PER_MIN + ss)) {
    skipped.push(row);
    continue;
  }
  // 갈아탈 노선에도 그 역이 있어야 쓸 수 있다
  if (!stationOn(to, station) && !stationOn(to, name)) {
    skipped.push(`${row}  (${to}에 역이 없음)`);
    continue;
  }
  let seconds = mm * SEC_PER_MIN + ss;
  const expected = Math.round(meters / WALK_SPEED);
  if (Math.abs(seconds - expected) > WALK_TOLERANCE_SEC) {
    recalculated.push(`${row}  → ${expected}초`);
    seconds = expected;
  }
  walks.push({ region: REGION, line, station: name, toRegion: REGION, toLine: to, meters, seconds });
}

const out = { source: '서울교통공사_환승역거리 소요시간 정보 (15044419)', date, walks };
writeFileSync(OUT, `{\n "source": ${JSON.stringify(out.source)},\n "date": ${JSON.stringify(date)},\n "walks": [\n${walks.map((w) => '  ' + JSON.stringify(w)).join(',\n')}\n ]\n}\n`);
console.log(`${walks.length}/${rows.length}건 저장 → ${rel(OUT)}`);
if (recalculated.length) console.log('시간을 거리로 다시 계산:\n  ' + recalculated.join('\n  '));
if (skipped.length) console.log('건너뜀:\n  ' + skipped.join('\n  '));
