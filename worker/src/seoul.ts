/**
 * 서울교통공사 공공데이터 프록시 (공공데이터포털, SERVICE_KEY 와 같은 키)
 *
 * - GET /schedule?line=2호선&station=강남&day=평일 : 열차시간표(15143847). 그 역의 양방향 열차를 하루 캐시
 * - GET /fastexit?line=2호선&station=강남          : 빠른하차정보(15143840). 계단·에스컬레이터·엘리베이터와 가까운 칸
 *
 * 노선·역은 노선도(web/src/data/lines.json)에 있는 것만 받는다. 아무 이름으로나 원본을 불러 캐시를 비켜 가지 못하게
 */
import linesData from '../../web/src/data/lines.json';
import seoulData from '../../web/src/data/seoul.json';
import { LOG_SNIPPET, PER_PAGE, cached, json, toBrowser } from './http';
import { decodeServiceKey, redact, type Env } from './index';

const BASE = 'https://apis.data.go.kr/B553766';
/** 정상 응답의 resultCode (resultMsg: NORMAL_CODE) */
const NORMAL_CODE = '00';

/**
 * 시간표·빠른하차가 있는 노선과 역 이름 대응 (웹 web/src/Seoul.tsx 와 같은 파일).
 * schedule: 노선도 노선명 → 시간표 노선명. 여기 없는 노선은 시간표가 없다 (경의중앙·우이신설·김포골드라인 등)
 * fastExit: 빠른하차정보가 있는 노선 (서울교통공사 1~8호선)
 * stationAliases: 노선 → { 노선도 역명(stationKey) → 원본 역명 }. 7호선은 원본이 '이수', 노선도는 '총신대입구(이수)'
 */
const SCHEDULE_LINES: Record<string, string> = seoulData.schedule;
const FASTEXIT_LINES = new Set(seoulData.fastExit);
const DIAGRAM_TO_API: Record<string, Record<string, string>> = seoulData.stationAliases;
const API_TO_DIAGRAM: Record<string, string> = Object.fromEntries(
  Object.values(DIAGRAM_TO_API).flatMap((m) => Object.entries(m).map(([ours, api]) => [api, ours])),
);
/** 이 시각(시) 전은 전날 운행. 원본은 자정 넘은 열차를 00:xx 로도 적는다 */
const SERVICE_DAY_START_HOUR = seoulData.serviceDayStartHour;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
/** 한 번에 받는 쪽 수 상한: 시간표는 역·방향마다 수백 건, 빠른하차는 전체 약 2,400건 */
const SCHEDULE_MAX_PAGES = 10;
const FASTEXIT_MAX_PAGES = 5;

export const stationKey = (name: string) => {
  let n = name.replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  if (n.length > 2 && n.endsWith('역')) n = n.slice(0, -1);
  return n;
};

/** 수도권 노선 → 역 이름(stationKey) */
const STATIONS = new Map<string, Set<string>>(
  Object.entries((linesData as { lines: Record<string, { region: string; runs: { stations: string[] }[] }> }).lines)
    .filter(([, d]) => d.region === '수도권')
    .map(([k, d]) => [k.split('\t')[1], new Set(d.runs.flatMap((r) => r.stations.map(stationKey)))]),
);

class Bad extends Error {}
class Upstream extends Error {}

type Item = Record<string, string | null | undefined>;

async function fetchItems(env: Env, path: string, params: Record<string, string>, maxPages: number): Promise<Item[]> {
  const out: Item[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = new URL(`${BASE}/${path}`);
    for (const [k, v] of Object.entries({ ...params, dataType: 'JSON', numOfRows: String(PER_PAGE), pageNo: String(page) })) url.searchParams.set(k, v);
    url.searchParams.set('serviceKey', decodeServiceKey(env.SERVICE_KEY));
    const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
    const text = await res.text();
    let body: { response?: { header?: { resultCode?: string }; body?: { totalCount?: number; items?: { item?: Item | Item[] } | '' } } };
    try {
      body = JSON.parse(text);
    } catch {
      console.error(`${path} ${res.status}: ${redact(text.slice(0, LOG_SNIPPET), env)}`);
      throw new Upstream();
    }
    const head = body.response?.header?.resultCode;
    if (!res.ok || (head && head !== NORMAL_CODE)) {
      console.error(`${path} ${res.status}: ${redact(text.slice(0, LOG_SNIPPET), env)}`);
      throw new Upstream();
    }
    const items = body.response?.body?.items;
    const list = items && typeof items === 'object' ? items.item : undefined;
    const got = list ? (Array.isArray(list) ? list : [list]) : [];
    out.push(...got);
    const total = body.response?.body?.totalCount ?? 0;
    if (!got.length || out.length >= total) break;
  }
  return out;
}

function lineAndStation(url: URL, allowed: (line: string) => boolean) {
  const line = url.searchParams.get('line') ?? '';
  const station = url.searchParams.get('station') ?? '';
  if (!allowed(line)) throw new Bad('지원하지 않는 노선입니다');
  const key = stationKey(station);
  if (!key || !STATIONS.get(line)?.has(key)) throw new Bad('노선도에 없는 역입니다');
  return { line, key };
}

const apiKey = (name: string | null | undefined) => {
  const k = stationKey(name ?? '');
  return API_TO_DIAGRAM[k] ?? k;
};

/** "24:14:40" → "24:14". 운행일 시작 전(자정 넘은 열차)은 원본이 00:00 으로도 적어서 24시 이후로 맞춘다 */
function hhmm(t: string | null | undefined): string {
  const m = /^(\d\d):(\d\d)/.exec(t ?? '');
  if (!m) return '';
  const h = Number(m[1]);
  return `${String(h < SERVICE_DAY_START_HOUR ? h + 24 : h).padStart(2, '0')}:${m[2]}`;
}

/** 한국 시각 "YYYY-MM-DD HH:MM:SS" */
const kstNow = () => new Date(Date.now() + KST_OFFSET_MS).toISOString().replace('T', ' ').slice(0, 19);
/** 한국 날짜 "YYYY-MM-DD" */
const kstDate = () => kstNow().slice(0, 10);

async function schedule(env: Env, line: string, key: string, day: string) {
  const lineNm = SCHEDULE_LINES[line];
  // 2호선은 본선·지선 모두 내선/외선으로 나뉜다
  const dirs = line === '2호선' ? ['내선', '외선'] : ['상행', '하행'];
  const out = [];
  const now = kstNow();
  for (const dir of dirs) {
    const items = await fetchItems(env, 'schedule/getTrainSch', {
      tmprTmtblYn: 'N',
      upbdnbSe: dir,
      wkndSe: day,
      lineNm,
      stnNm: DIAGRAM_TO_API[line]?.[key] ?? key,
    }, SCHEDULE_MAX_PAGES);
    // 원본은 지난 개정판까지 함께 돌려주므로 지금 유효한 판만, 열차번호마다 하나만
    const seen = new Set<string>();
    const trains = items
      .filter((x) => apiKey(x.stnNm) === key && (x.vldBgngDt ?? '') <= now && (!x.vldEndDt || now < x.vldEndDt))
      .filter((x) => !seen.has(x.trainno ?? '') && (seen.add(x.trainno ?? ''), true))
      .map((x) => ({
        t: hhmm(x.trainDptreTm || x.trainArvlTm),
        to: x.arvlStnNm ?? '',
        ...(x.etrnYn === 'Y' ? { x: 1 } : {}),
        ...(x.brlnNm ? { br: x.brlnNm } : {}),
      }))
      .filter((x) => /^\d\d:\d\d$/.test(x.t) && stationKey(x.to) !== key) // 이 역이 종착인 열차는 탈 수 없음
      .sort((a, b) => a.t.localeCompare(b.t));
    out.push({ dir, trains });
  }
  return { line, station: key, day, at: now, dirs: out };
}

async function fastExit(env: Env) {
  const items = await fetchItems(env, 'inout/getFstExit', {}, FASTEXIT_MAX_PAGES);
  return items.map((x) => ({
    line: x.lineNm ?? '',
    station: apiKey(x.stnNm),
    toward: x.drtnInfo ? (API_TO_DIAGRAM[stationKey(x.drtnInfo)] ?? x.drtnInfo) : '',
    ud: x.upbdnbSe ?? '',
    cell: x.qckgffVhclDoorNo ?? '',
    fac: x.plfmCmgFac ?? '',
  }));
}

export async function handleSeoul(req: Request, env: Env, ctx: ExecutionContext, cors: Record<string, string>): Promise<Response> {
  const url = new URL(req.url);
  try {
    let res: Response;
    if (url.pathname === '/schedule') {
      const { line, key } = lineAndStation(url, (l) => l in SCHEDULE_LINES);
      const day = url.searchParams.get('day') ?? '';
      if (day !== '평일' && day !== '주말') throw new Bad('day 는 평일 또는 주말');
      // 개정판이 바뀌는 날을 넘기지 않도록 날짜별로 캐시
      res = await cached(`schedule/v2/${line}/${key}/${day}/${kstDate()}`, ctx, () => schedule(env, line, key, day));
    } else {
      const { line, key } = lineAndStation(url, (l) => FASTEXIT_LINES.has(l));
      const all = await cached('fastexit/v3', ctx, () => fastExit(env));
      const rows = ((await all.json()) as { line: string; station: string; toward: string; ud: string; cell: string; fac: string }[]).filter(
        (r) => r.line === line && r.station === key,
      );
      res = json({ line, station: key, rows: rows.map(({ toward, ud, cell, fac }) => ({ toward, ud, cell, fac })) }, 200, {});
    }
    return toBrowser(res, cors);
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, 400, cors);
    if (!(e instanceof Upstream)) console.error(redact(String(e), env));
    return json({ error: 'upstream fetch failed' }, 502, cors);
  }
}
