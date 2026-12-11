import { request } from './client';

/** Worker 의 /reports 가 받는 내용 (worker/src/routes/reports.ts 의 Report 와 같은 모양) */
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

export interface ReportResult {
  number?: number;
  url?: string;
  /** Worker 가 시험 모드(REPORT_DRY_RUN)라 이슈를 만들지 않았음 */
  dryRun?: boolean;
}

/** 제보 보내기. Worker 가 GitHub 이슈로 올린다 */
export const postReport = (payload: ReportPayload & { turnstileToken: string }) =>
  request<ReportResult>('/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
