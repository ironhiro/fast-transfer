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
}

export interface TransfersResponse {
  dataset: string;
  fetchedAt: string;
  count: number;
  items: Transfer[];
}

// 빈 문자열(저장소 변수 미설정)도 기본값으로
const API_BASE = (import.meta.env.VITE_API_BASE || 'http://localhost:8787').replace(/\/+$/, '');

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
