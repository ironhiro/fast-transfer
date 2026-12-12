/** 공공데이터포털에서 원본 받기 */
import { readFileSync } from 'node:fs';
import { FETCH_TIMEOUT_MS, LOG_SNIPPET, PER_PAGE, ROUTES_MAX_PAGES, TRANSFER_UDDI, TRANSFERS_MAX_PAGES } from '../../constants.mjs';
import { DEV_VARS } from '../paths.mjs';

/** worker/.dev.vars 의 인증키 (Encoding/Decoding 모두 가능) */
export function serviceKey() {
  const vars = readFileSync(DEV_VARS, 'utf8');
  const line = vars.split(/\r?\n/).find((l) => l.startsWith('SERVICE_KEY='));
  if (!line) throw new Error('worker/.dev.vars 에 SERVICE_KEY 가 없습니다');
  const k = line.slice('SERVICE_KEY='.length).trim();
  return k.includes('%') ? decodeURIComponent(k) : k;
}

async function getJson(address, params) {
  const url = new URL(address);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  const body = await res.json();
  if (!res.ok || body.Error) throw new Error(`${res.status} ${JSON.stringify(body).slice(0, LOG_SNIPPET)}`);
  return body;
}

/** 전체 건수(total)를 채우거나 빈 쪽이 나올 때까지, 많아야 maxPages 쪽을 받아 모은다 */
async function fetchPages(maxPages, load) {
  const out = [];
  for (let page = 1; page <= maxPages; page++) {
    const { rows, total } = await load(page);
    out.push(...rows);
    if (!rows.length || out.length >= total) break;
  }
  return out;
}

const ROUTES_API = 'https://apis.data.go.kr/1613000/UrbanRailwayLinespecificStation/getUrbanRailwayLinespecificStation';
/** 노선별 경유역 (15142034). date: YYYYMMDD */
export const fetchRoutes = (key, date) =>
  fetchPages(ROUTES_MAX_PAGES, async (page) => {
    const { body } = (await getJson(ROUTES_API, { serviceKey: key, pageNo: page, numOfRows: PER_PAGE, opr_ymd: date, dataType: 'JSON' })).Response;
    return { rows: body.items?.item ?? [], total: body.totalCount };
  });

const TRANSFERS_API = `https://api.odcloud.kr/api/15151816/v1/${TRANSFER_UDDI}`;
/** 빠른 환승 정보 (15151816). 노선을 맞추는 데 쓰는 칸만 */
export async function fetchTransfers(key) {
  const raw = await fetchPages(TRANSFERS_MAX_PAGES, async (page) => {
    const { data, totalCount } = await getJson(TRANSFERS_API, { page, perPage: PER_PAGE, returnType: 'JSON', serviceKey: key });
    return { rows: data, total: totalCount };
  });
  const s = (v) => String(v ?? '').trim();
  return raw.map((r) => ({
    operator: s(r['철도운영기관명']),
    line: s(r['노선명']),
    station: s(r['역명']),
    terminus: s(r['종착역명']),
    toOperator: s(r['환승철도운영기관'] ?? r['환승철도운영기관명']),
    toLine: s(r['환승선명'] ?? r['환승선']),
    toNextStation: s(r['환승이후역명']),
  }));
}
