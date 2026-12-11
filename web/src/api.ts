import seoulData from './data/seoul.json';

// Worker(worker/src/index.ts)의 Transfer 와 동일한 형태
export interface Transfer {
  operator: string;
  line: string;
  station: string;
  terminus: string;
  toOperator: string;
  toLine: string;
  toNextStation: string;
  transferBase: string;
  car: number | null;
  door: number | null;
  /** 제보로 보정한 행이면 그 이슈 번호 (웹에서만) */
  issue?: number;
}

export interface TransfersResponse {
  dataset: string;
  fetchedAt: string;
  count: number;
  items: Transfer[];
}

// 빈 문자열(저장소 변수 미설정)도 기본값으로
export const API_BASE = (import.meta.env.VITE_API_BASE || 'http://localhost:8787').replace(/\/+$/, '');

const TIMEOUT_MS = 20000;

export async function fetchTransfers(signal?: AbortSignal): Promise<TransfersResponse> {
  // 서버가 응답하지 않을 때 '불러오는 중'에 멈춰 있지 않도록 제한 시간을 둔다
  const ac = new AbortController();
  const onAbort = () => ac.abort();
  signal?.addEventListener('abort', onAbort);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ac.abort();
  }, TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/transfers`, { signal: ac.signal });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error ?? `HTTP ${res.status}`);
    }
    return await res.json();
  } catch (e) {
    if (timedOut) throw new Error('서버 응답이 없습니다. 잠시 뒤 다시 열어 주세요');
    if (e instanceof TypeError) throw new Error('서버에 연결하지 못했습니다');
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/* ---------- 제보 ---------- */

/** Worker 의 /reports 가 받는 내용 (worker/src/report.ts 의 Report 와 같은 모양) */
export interface ReportPayload {
  kind: 'spot' | 'exit' | 'walk' | 'status' | 'other';
  region: string;
  line: string;
  station: string;
  terminus?: string;
  toRegion?: string;
  toLine?: string;
  toNextStation?: string;
  car?: number;
  door?: number;
  exit?: string;
  minutes?: number;
  closed?: boolean;
  cut?: boolean;
  message?: string;
}

export async function postReport(
  payload: ReportPayload & { turnstileToken: string },
): Promise<{ number?: number; url?: string; dryRun?: boolean }> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error('서버에 연결하지 못했습니다');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

/* ---------- 서울교통공사 시간표·빠른하차 (Worker 가 하루 캐시) ---------- */

/** 열차시간표·빠른하차정보가 있는 수도권 노선 (Worker 와 같은 data/seoul.json) */
export const SCHEDULE_LINES = new Set(Object.keys(seoulData.schedule));
export const FASTEXIT_LINES = new Set(seoulData.fastExit);
/** 이 시각(시) 전은 전날 운행 */
export const SERVICE_DAY_START_HOUR = seoulData.serviceDayStartHour;

export interface ScheduleTrain {
  /** "HH:MM", 자정 넘은 열차는 24:xx */
  t: string;
  /** 행선지 */
  to: string;
  /** 급행 */
  x?: 1;
  br?: string;
}
export interface ScheduleResponse {
  line: string;
  station: string;
  day: '평일' | '주말';
  dirs: { dir: string; trains: ScheduleTrain[] }[];
}
export interface FastExitResponse {
  line: string;
  station: string;
  rows: { toward: string; ud: string; cell: string; fac: string }[];
}

// 같은 역을 여러 칸에서 열어도 한 번만 부른다. 실패하면 다음에 다시
const memo = new Map<string, Promise<unknown>>();
function getJson<T>(path: string): Promise<T> {
  const url = `${API_BASE}${path}`;
  let p = memo.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<T>;
    });
    p.catch(() => memo.delete(url));
    memo.set(url, p);
  }
  return p;
}

export const fetchSchedule = (line: string, station: string, day: '평일' | '주말') =>
  getJson<ScheduleResponse>(`/schedule?${new URLSearchParams({ line, station, day })}`);
export const fetchFastExit = (line: string, station: string) => getJson<FastExitResponse>(`/fastexit?${new URLSearchParams({ line, station })}`);
