import { request } from './client';

/** Worker(worker/src/routes/transfers.ts)의 Transfer 와 같은 모양 */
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

/** 빠른 환승 정보 전체 */
export const fetchTransfers = (signal?: AbortSignal) => request<TransfersResponse>('/transfers', {}, signal);
