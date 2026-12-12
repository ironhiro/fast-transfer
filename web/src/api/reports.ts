import type { Report } from '@shared/report';
import { request } from './client';

export interface ReportResult {
  number?: number;
  url?: string;
  /** Worker 가 시험 모드(REPORT_DRY_RUN)라 이슈를 만들지 않았음 */
  dryRun?: boolean;
}

/** 제보 보내기. Worker 가 GitHub 이슈로 올린다 */
export const postReport = (report: Report, turnstileToken: string) =>
  request<ReportResult>('/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...report, turnstileToken }),
  });
