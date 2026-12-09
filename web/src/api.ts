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

export async function fetchTransfers(signal?: AbortSignal): Promise<TransfersResponse> {
  const res = await fetch(`${API_BASE}/transfers`, { signal });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return res.json();
}
