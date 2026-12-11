#!/usr/bin/env node
/**
 * 노선별 역 순서(국토교통부_도시철도 노선별 경유역 정보, 15142034)를 받아
 * 빠른 환승 데이터(15151816)의 노선 단위로 묶은 web/src/data/lines.json 을 만든다.
 *
 *   node scripts/build-lines.mjs [--date 20261101]
 *   node scripts/build-lines.mjs --dump 신분당선   # 그 이름이 들어간 원본 구간을 순번대로 출력하고 끝냄 (OVERRIDES 작성용)
 *
 * - 인증키는 worker/.dev.vars 의 SERVICE_KEY (Encoding/Decoding 모두 가능)
 * - 원본은 노선이 여러 구간(rte_id)으로 쪼개져 있고, 같은 역이 반복되거나 지선이 뒤에 붙어 있음
 *   → 중복 제거, 순번이 겹치면 갈래를 나눔, 알려진 지선은 OVERRIDES 로 바로잡음
 * - 마지막에 "환승 후 다음 역"이 노선도에서 실제로 이웃인지 대조해 노선별 일치율을 출력
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'web/src/data/lines.json');
const TRANSFER_UDDI = 'uddi:b8bda9da-3261-4363-a404-e12aa91a7b7f';
/** --date 를 안 주면 쓰는 운행 기준일 */
const DEFAULT_DATE = '20261101';
const FETCH_TIMEOUT_MS = 30_000;
/** 한 번에 받는 행 수 (두 API 모두 최대 1000) */
const PER_PAGE = 1000;
/** 원본이 totalCount 를 잘못 주어도 끝없이 돌지 않도록: 경유역 약 1만 행, 빠른 환승 약 1만 행 */
const ROUTES_MAX_PAGES = 20;
const TRANSFERS_MAX_PAGES = 50;
/** 오류 메시지에 싣는 응답 앞부분 길이 */
const LOG_SNIPPET = 200;
/** OVERRIDES 의 순번 범위에서 '구간 끝까지' */
const END = Infinity;

const args = process.argv.slice(2);
const date = args[args.indexOf('--date') + 1] && args.includes('--date') ? args[args.indexOf('--date') + 1] : DEFAULT_DATE;

function serviceKey() {
  const vars = readFileSync(resolve(ROOT, 'worker/.dev.vars'), 'utf8');
  const line = vars.split(/\r?\n/).find((l) => l.startsWith('SERVICE_KEY='));
  if (!line) throw new Error('worker/.dev.vars 에 SERVICE_KEY 가 없습니다');
  const k = line.slice('SERVICE_KEY='.length).trim();
  return k.includes('%') ? decodeURIComponent(k) : k;
}
const KEY = serviceKey();

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  const body = await res.json();
  if (!res.ok || body.Error) throw new Error(`${res.status} ${JSON.stringify(body).slice(0, LOG_SNIPPET)}`);
  return body;
}

async function fetchRoutes() {
  const out = [];
  for (let page = 1; page <= ROUTES_MAX_PAGES; page++) {
    const url = new URL('https://apis.data.go.kr/1613000/UrbanRailwayLinespecificStation/getUrbanRailwayLinespecificStation');
    url.searchParams.set('serviceKey', KEY);
    url.searchParams.set('pageNo', String(page));
    url.searchParams.set('numOfRows', String(PER_PAGE));
    url.searchParams.set('opr_ymd', date);
    url.searchParams.set('dataType', 'JSON');
    const body = (await getJson(url)).Response.body;
    const items = body.items?.item ?? [];
    out.push(...items);
    if (items.length === 0 || out.length >= body.totalCount) break;
  }
  return out;
}

async function fetchTransfers() {
  const out = [];
  for (let page = 1; page <= TRANSFERS_MAX_PAGES; page++) {
    const url = new URL(`https://api.odcloud.kr/api/15151816/v1/${TRANSFER_UDDI}`);
    url.searchParams.set('page', String(page));
    url.searchParams.set('perPage', String(PER_PAGE));
    url.searchParams.set('returnType', 'JSON');
    url.searchParams.set('serviceKey', KEY);
    const body = await getJson(url);
    out.push(...body.data);
    if (body.data.length === 0 || out.length >= body.totalCount) break;
  }
  const s = (v) => (v == null ? '' : String(v).trim());
  return out.map((r) => ({
    operator: s(r['철도운영기관명']),
    line: s(r['노선명']),
    station: s(r['역명']),
    terminus: s(r['종착역명']),
    toOperator: s(r['환승철도운영기관'] ?? r['환승철도운영기관명']),
    toLine: s(r['환승선명'] ?? r['환승선']),
    toNextStation: s(r['환승이후역명']),
  }));
}

/* ---------- 이름 맞추기 ---------- */

/** 경유역 데이터의 옛 이름·구분용 이름 → 빠른 환승 데이터에서 쓰는 이름 (구간별) */
const RENAMES = {
  '1|1호선': { 반월당1: '반월당' },
  // 2호선 #2290 은 반고개와 반월당 사이(청라언덕)인데 원본에는 서문시장으로 적혀 있음
  '2|2호선': { 반월당2: '반월당', 서문시장: '청라언덕' },
  '3|3호선': { 신남: '청라언덕' },
  '207|7호선': { 뚝섬유원지: '자양(뚝섬한강공원)' },
  '004|4호선': { 당고개: '불암산(당고개)' },
};

/** 표시용 역명: "다대포해수욕장역 [부산지하철1호선]" → "다대포해수욕장" */
function displayName(sttnNm, segKey) {
  let n = sttnNm.replace(/\s*\[.*\]\s*$/, '').trim();
  if (n.length > 2 && n.endsWith('역')) n = n.slice(0, -1);
  return RENAMES[segKey]?.[n] ?? n;
}

/** 대조용 역명: 괄호, 끝의 '역', 공백·마침표 제거 (web/src/lines.ts 와 같은 규칙) */
export function stationKey(name) {
  let n = name.replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  if (n.length > 2 && n.endsWith('역')) n = n.slice(0, -1);
  return n;
}

/** 경유역 데이터의 노선명 → 빠른 환승 데이터의 노선명 */
function routeLineName(rteNm) {
  const alias = {
    수인분당선: '수인분당',
    경의중앙선: '경의중앙',
    경춘선: '경춘',
    경강선: '경강',
    동해선: '동해',
    우이신설경전철: '우이신설',
    부산김해경전철1호선: '부산김해경전철',
  };
  if (alias[rteNm]) return alias[rteNm];
  const m = rteNm.match(/^(?:부산지하철|대전지하철|광주)(\d호선)$/);
  return m ? m[1] : rteNm;
}

/* ---------- 구간(rte_id)을 갈래(run)로 ---------- */

/**
 * 원본 순번만으로는 틀리는 구간. 갈래마다 역명(displayName) 순서를 직접 적는다.
 * 원본에서 순번이 같은 역이 두 갈래로 섞여 있거나 지선이 본선 끝에 붙어 있는 경우.
 *
 * 미개통 표시 (원본은 계획 노선 기준이라 아직 열지 않은 역·구간도 들어 있음):
 * - closed: 아직 열지 않은 역. 웹에서 흐리게 '미개통'으로 보이고 환승역으로 잇지 않음
 * - cut: 그 역에서 다음 역까지 열차가 다니지 않는 역 (그 사이 레일을 점선으로)
 * - note: 미개통 사유. 첫 미개통 역(또는 끊긴 곳) 아래에 보임
 * 순환선 방향 이름: dirs: [갈래 순서대로 가는 방향, 거꾸로 가는 방향] (예: 2호선 외선순환·내선순환)
 * 개통하면 해당 항목만 지우고 다시 실행하면 된다.
 */
const OVERRIDES = {
  // 2026-12 기준: 운정중앙~서울역, 수서~동탄만 운행. 삼성역은 철근 누락 보강 문제로 무정차 통과도 안 됨
  '325|GTX-A': [
    {
      from: 1,
      to: END,
      closed: ['삼성'],
      cut: ['서울', '삼성'],
      note: '서울역~수서 미개통 (삼성역 공사 중)',
    },
  ],
  // 1호선은 운영기관·선로별로 쪼개져 있음: 001 서울~청량리(서울교통공사), 103 회기~연천(경원선),
  // 101 서울~천안(경부선, 끝에 서동탄·광명), 102 구일~인천(경인선), 109 봉명~신창(장항선).
  // 북→남 한 줄(연천~신창)로 잇고, 갈라지는 곳은 분기역부터 시작하는 지선으로
  '001|1호선': [
    {
      label: '본선',
      parts: [
        { seg: '103|1호선', reverse: true }, // 연천 … 회기
        { from: 1, to: END, reverse: true }, // 청량리 … 서울
        { seg: '101|1호선', exclude: ['서동탄', '광명'] }, // 서울 … 천안
        { seg: '109|1호선' }, // 봉명 … 신창
      ],
    },
    { label: '경인선', parts: [{ names: ['구로'] }, { seg: '102|1호선' }] },
    { label: '서동탄 지선', names: ['병점', '서동탄'] },
    { label: '광명 지선', names: ['금천구청', '광명'] },
  ],
  // 대화~삼송(107, 일산선) + 지축~오금
  '003|3호선': [{ parts: [{ seg: '107|3호선', reverse: true }, { from: 1, to: END }] }],
  // 원본은 상일동 다음에 마천 지선(둔촌동~마천)이 오고 하남선(강일~하남검단산)이 그 뒤에 붙어 있음
  '205|5호선': [
    { label: '본선', parts: [{ from: 1, to: 44 }, { from: 52, to: 56 }] },
    { label: '마천 지선', parts: [{ names: ['강동'] }, { from: 45, to: 51 }] },
  ],
  // 응암~구산은 한 방향으로만 도는 순환 구간
  '206|6호선': [
    { label: '본선', parts: [{ names: ['응암'] }, { from: 7, to: 39 }] },
    { label: '응암순환', from: 1, to: 6, loop: true },
  ],
  // 개화~신논현 + 언주~중앙보훈병원
  '401|9호선': [{ from: 1, to: END, append: ['404|9호선'] }],
  // 신사~신논현(411, 역순) + 강남~정자 + 미금~광교(407, 원본은 미금이 맨 뒤)
  '403|신분당선': [
    {
      parts: [
        { seg: '411|신분당선', reverse: true },
        { from: 1, to: END },
        { names: ['미금'] },
        { seg: '407|신분당선', exclude: ['미금'] },
      ],
    },
  ],
  // 진접~별내별가람(410, 진접선) + 당고개~남태령 + 선바위~금정 + 산본~오이도
  '004|4호선': [{ parts: [{ seg: '410|4호선' }, { from: 1, to: END }, { seg: '105|4호선' }, { seg: '104|4호선' }] }],
  // 별내~다산(414) + 동구릉~장자호수공원(413) + 암사역사공원~모란 (별내선 연장)
  '208|8호선': [{ parts: [{ seg: '414|8호선' }, { seg: '413|8호선' }, { from: 1, to: END }] }],
  // 왕십리~수원 + 고색~인천
  '106|수인분당선': [{ from: 1, to: END, append: ['112|수인분당선'] }],
  // 원본은 사리 다음이 바로 달월. 4호선과 함께 쓰는 한대앞~오이도가 빠져 있어 4호선 구간의 역명으로 채움
  '112|수인분당선': [
    {
      from: 1,
      to: END,
      insert: { after: '사리', from: '104|4호선', names: ['한대앞', '중앙', '고잔', '초지', '안산', '신길온천', '정왕', '오이도'] },
    },
  ],
  '002|2호선': [
    // 원본 순서(시청→을지로입구→…)가 시계 방향 = 외선순환
    { label: '본선(순환)', from: 1, to: 43, loop: true, dirs: ['외선순환', '내선순환'] },
    { label: '성수지선', names: ['성수', '용답', '신답', '용두(동대문구청)', '신설동'] },
    { label: '신정지선', names: ['신도림', '도림천', '양천구청', '신정네거리', '까치산'] },
  ],
  '111|경춘선': [
    { from: 1, to: 24 },
    { label: '광운대 방면', names: ['광운대', '상봉(시외버스터미널)'] },
  ],
  // 원본은 용산~문산과 이촌~청량리가 같은 순번으로 섞여 있고, 서울·신촌·임진강·운천이 뒤에 붙어 있음
  '110|경의중앙선': [
    {
      names: [
        '임진강', '운천', '문산', '파주', '월롱', '금촌', '금릉', '운정', '야당', '탄현', '일산', '풍산', '백마', '곡산',
        '대곡', '능곡', '행신', '강매', '한국항공대', '수색', '디지털미디어시티', '가좌', '홍대입구', '서강대', '공덕',
        '효창공원앞', '용산', '이촌(국립중앙박물관)', '서빙고', '한남', '옥수', '응봉', '왕십리(성동구청)',
        '청량리(서울시립대입구)',
      ],
      append: ['108|경의중앙선'], // 회기~지평
    },
    { label: '서울역 방면', names: ['가좌', '신촌', '서울'] },
  ],
};

function buildRuns(rows, override, segKey, segRuns) {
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
      if (o.names) for (const n of o.names) if (!ALL_NAMES.has(n)) console.warn(`! ${segKey}: '${n}' 이(가) 원본에 없음`);
      for (const n of [...(o.closed ?? []), ...(o.cut ?? [])])
        if (!stations.includes(n)) console.warn(`! ${segKey}: 미개통 표시할 '${n}' 이(가) 갈래에 없음`);
      return {
        ...(o.label ? { label: o.label } : {}),
        ...(o.loop ? { loop: true } : {}),
        ...(o.dirs ? { dirs: o.dirs } : {}),
        stations,
        ...(o.closed ? { closed: o.closed } : {}),
        ...(o.cut ? { cut: o.cut } : {}),
        ...(o.note ? { note: o.note } : {}),
      };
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

/* ---------- main ---------- */

const [routes, transfers] = await Promise.all([fetchRoutes(), fetchTransfers()]);
console.log(`경유역 ${routes.length}행 (${date}), 빠른 환승 ${transfers.length}행`);

// 구간: rte_id + 노선명 (권역이 달라도 같은 구간이면 합침)
const ALL_NAMES = new Set(routes.map((r) => displayName(r.sttn_nm, `${r.rte_id}|${r.rte_nm}`)));
const segments = new Map();
for (const r of routes) {
  const k = `${r.rte_id}|${r.rte_nm}`;
  if (!segments.has(k)) segments.set(k, { key: k, name: routeLineName(r.rte_nm), regions: {}, rows: [] });
  const s = segments.get(k);
  s.rows.push(r);
  if (r.sarea_nm) s.regions[r.sarea_nm] = (s.regions[r.sarea_nm] ?? 0) + 1;
}
if (args.includes('--dump')) {
  const q = args[args.indexOf('--dump') + 1] ?? '';
  for (const s of segments.values()) {
    if (!s.key.includes(q)) continue;
    const rows = [...s.rows].sort((a, b) => a.sttn_seq - b.sttn_seq || Number(a.sttn_id) - Number(b.sttn_id));
    console.log(`\n${s.key} (${Object.keys(s.regions).join(',')}) ${rows.length}행`);
    console.log(rows.map((r) => `${r.sttn_seq}:${displayName(r.sttn_nm, s.key)}#${r.sttn_id}`).join(' '));
  }
  process.exit(0);
}

// 보정이 다른 구간을 이어 붙이거나 빌려 쓰므로, 필요한 구간을 그때그때 먼저 만든다
const segRuns = (k) => {
  const s = segments.get(k);
  if (!s) return undefined;
  s.runs ??= buildRuns(s.rows, OVERRIDES[s.key], s.key, segRuns);
  return s.runs;
};
for (const k of segments.keys()) segRuns(k);
for (const s of segments.values()) {
  s.keys = new Set(s.runs.flatMap((r) => r.stations.map(stationKey)));
  s.region = Object.entries(s.regions).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

// 빠른 환승 데이터의 노선(권역+노선명)마다 그 노선에서 등장하는 역.
// 수도권 1·3·4·7호선은 운영기관이 여럿이고 역마다 표기가 들쭉날쭉해 운영기관으로 나누지 않는다
// (web/src/lines.ts 의 regionOf() 와 같은 규칙)
const OPERATOR_REGION = { 부산교통공사: '부산·울산권', 부산김해경전철주식회사: '부산·울산권', 대구교통공사: '대구권' };
const LINE_REGION = { 동해: '부산·울산권' };
const regionOf = (op, ln) => LINE_REGION[ln] ?? OPERATOR_REGION[op] ?? '수도권';
const lineKey = (op, ln) => `${regionOf(op, ln)}\t${ln}`;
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

// 노선마다 이름이 같은 구간 중 역을 가장 많이 덮는 것부터 고름 (탐욕적 집합 덮개)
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

// 빠른 환승 데이터와 상관없이 원본의 모든 구간을 노선도에 싣는다.
// - OVERRIDES 가 이어 붙인 구간, 이미 고른 구간과 역이 모두 겹치는 구간(운영기관만 다른 중복)은 건너뜀
// - 빠른 환승 데이터에 없는 노선(GTX-A, 서해선 등)은 노선도만 있는 노선으로 추가 (spots: false)
const SEGMENT_REGION = { '1|대경선': '대구권' }; // 원본 권역 표기가 '부산·울산권,대구권' 으로 섞여 있음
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
if (leftovers.length) console.log(`\n빠른 환승 데이터 밖의 구간\n- ${leftovers.join('\n- ')}`);

// 검증: "환승 후 다음 역"이 노선도에서 환승역의 이웃인지
const neighbors = (line) => {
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
};
const check = new Map();
for (const t of transfers) {
  if (!t.toNextStation) continue;
  const k = lineKey(t.toOperator, t.toLine);
  const line = lines[k];
  if (!line) continue;
  line._nb ??= neighbors(line);
  const ok = line._nb.get(stationKey(t.station))?.has(stationKey(t.toNextStation)) ?? false;
  const c = check.get(k) ?? { ok: 0, n: 0, bad: new Set() };
  c.n++;
  if (ok) c.ok++;
  else c.bad.add(`${t.station}→${t.toNextStation}`);
  check.set(k, c);
}
for (const l of Object.values(lines)) delete l._nb;

console.log('\n노선 | 구간 | 노선도에 없는 역 | 다음 역 이웃 일치');
for (const r of report) {
  const c = check.get(r.k);
  const rate = c ? `${c.ok}/${c.n}` : '-';
  console.log(`${r.k.replace('\t', ' ')} | ${r.segs} | ${r.missing.length ? r.missing.join(',') : '-'} | ${rate}${c && c.bad.size ? '  ✗ ' + [...c.bad].slice(0, 6).join(' ') : ''}`);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ source: '국토교통부_도시철도 노선별 경유역 정보 (15142034)', date, lines }, null, 1) + '\n');
console.log(`\n→ ${OUT} (${Object.keys(lines).length}개 노선)`);
