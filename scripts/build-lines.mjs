#!/usr/bin/env node
/**
 * 노선별 역 순서(국토교통부_도시철도 노선별 경유역 정보, 15142034)를 받아
 * 빠른 환승 데이터(15151816)의 노선 단위로 묶은 shared/data/lines.json 을 만든다.
 *
 *   node scripts/build-lines.mjs [--date 20261101]
 *   node scripts/build-lines.mjs --dump 신분당선   # 그 이름이 들어간 원본 구간을 순번대로 출력하고 끝냄 (config/line-overrides.mjs 작성용)
 *
 * - 인증키는 worker/.dev.vars 의 SERVICE_KEY (Encoding/Decoding 모두 가능)
 * - 원본은 노선이 여러 구간(rte_id)으로 쪼개져 있고, 같은 역이 반복되거나 지선이 뒤에 붙어 있음
 *   → 중복 제거, 순번이 겹치면 갈래를 나눔, 알려진 지선은 OVERRIDES 로 바로잡음
 * - 마지막에 "환승 후 다음 역"이 노선도에서 실제로 이웃인지 대조해 노선별 일치율을 출력
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DEFAULT_LINES_DATE } from './constants.mjs';
import { checkNeighbors } from './lib/lines/check.mjs';
import { addLeftovers, matchLines } from './lib/lines/match.mjs';
import { displayName, groupSegments, resolveSegments } from './lib/lines/segments.mjs';
import { fetchRoutes, fetchTransfers, serviceKey } from './lib/lines/sources.mjs';
import { LINES_JSON as OUT, rel } from './lib/paths.mjs';

const args = process.argv.slice(2);
/** '--이름 값' 의 값. 이름이 없으면 undefined */
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const date = option('--date') || DEFAULT_LINES_DATE;

const key = serviceKey();
const [routes, transfers] = await Promise.all([fetchRoutes(key, date), fetchTransfers(key)]);
console.log(`경유역 ${routes.length}행 (${date}), 빠른 환승 ${transfers.length}행`);

const segments = groupSegments(routes);
if (args.includes('--dump')) {
  const q = option('--dump') ?? '';
  for (const s of segments.values()) {
    if (!s.key.includes(q)) continue;
    const rows = [...s.rows].sort((a, b) => a.sttn_seq - b.sttn_seq || Number(a.sttn_id) - Number(b.sttn_id));
    console.log(`\n${s.key} (${Object.keys(s.regions).join(',')}) ${rows.length}행`);
    console.log(rows.map((r) => `${r.sttn_seq}:${displayName(r.sttn_nm, s.key)}#${r.sttn_id}`).join(' '));
  }
  process.exit(0);
}

resolveSegments(segments, routes);

const { lines, report } = matchLines(segments, transfers);
const leftovers = addLeftovers(lines, segments);
if (leftovers.length) console.log(`\n빠른 환승 데이터 밖의 구간\n- ${leftovers.join('\n- ')}`);

const check = checkNeighbors(lines, transfers);
console.log('\n노선 | 구간 | 노선도에 없는 역 | 다음 역 이웃 일치');
for (const r of report) {
  const c = check.get(r.k);
  const rate = c ? `${c.ok}/${c.n}` : '-';
  console.log(`${r.k.replace('\t', ' ')} | ${r.segs} | ${r.missing.length ? r.missing.join(',') : '-'} | ${rate}${c && c.bad.size ? '  ✗ ' + [...c.bad].slice(0, 6).join(' ') : ''}`);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ source: '국토교통부_도시철도 노선별 경유역 정보 (15142034)', date, lines }, null, 1) + '\n');
console.log(`\n→ ${rel(OUT)} (${Object.keys(lines).length}개 노선)`);
