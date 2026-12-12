/**
 * 지하철 빠른 환승 안내 API (Cloudflare Worker). 공공데이터포털 인증키를 숨기고 원본을 정리·캐시한다.
 * 주소를 더하려면 routes/ 에 처리기를 만들고 아래 표에 한 줄 넣는다.
 *
 * serviceKey 는 Worker secret(SERVICE_KEY)에만 존재 → 프런트 번들에 노출되지 않음
 * (웹의 VITE_ 변수는 번들에 공개되므로 키를 두지 않는다. 오류 응답·로그에도 키를 싣지 않는다)
 */
import type { Env } from './env';
import { dispatch, withServiceKey, type Handler, type Routes } from './router';
import { handleFastExit } from './routes/fastexit';
import { createReportHandler } from './routes/reports';
import { handleSchedule } from './routes/schedule';
import { handleTransfers } from './routes/transfers';
import { reportServices } from './services/reportServices';

const ROUTES: Routes<Env> = new Map<string, Handler<Env>>([
  /** 빠른 환승 정보 전체 */
  ['GET /transfers', withServiceKey(handleTransfers)],
  /** 서울교통공사 열차시간표 (한 역) */
  ['GET /schedule', withServiceKey(handleSchedule)],
  /** 서울교통공사 빠른하차 (한 역) */
  ['GET /fastexit', withServiceKey(handleFastExit)],
  /** 제보 → GitHub 이슈 */
  ['POST /reports', createReportHandler(reportServices)],
]);

export default {
  fetch: (req: Request, env: Env, exec: ExecutionContext) => dispatch(ROUTES, req, env, exec),
};
