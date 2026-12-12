/**
 * POST /reports — 사이트 제보를 받아 이슈로 접수한다.
 *
 * - 허용한 사이트(ALLOWED_ORIGINS)에서 온 요청만, IP당 분당 횟수 제한(REPORT_LIMITER), Turnstile 확인
 * - 이슈 본문 끝에 정해진 모양의 JSON 블록을 넣는다. 검토자가 고친 뒤 '승인' 라벨을 붙이면
 *   .github/workflows/apply-report.yml 이 그 블록으로 shared/data/fixes.json 을 고치는 PR 을 만든다
 * - 연락처 등 개인정보는 받지 않는다. 저장소가 공개라 제보 내용도 공개된다
 */
import type { Report } from '@shared/report';
import { MAX_BODY, MAX_TOKEN } from '../constants';
import { BadRequest, HttpError } from '../lib/errors';
import { json } from '../lib/http';
import { issueFor } from '../reports/issue';
import type { ReportServices } from '../reports/ports';
import { validateReport } from '../reports/validate';
import type { Handler } from '../router';

/** resolve: 환경값으로 사람 확인·접수 구현을 고른다 (services/reportServices.ts). 준비되지 않았으면 null */
export const createReportHandler =
  <E>(resolve: (env: E) => ReportServices | null): Handler<E> =>
  async ({ req, env, cors }) => {
    const services = resolve(env);
    if (!services) throw new HttpError(503, '제보 기능이 아직 준비되지 않았습니다');
    // CORS 는 응답만 막으므로, 허용하지 않은 사이트의 요청은 여기서 거절
    if (!cors['Access-Control-Allow-Origin']) throw new HttpError(403, 'forbidden');
    const ip = req.headers.get('CF-Connecting-IP') ?? '';
    if (!(await services.allow(ip))) throw new HttpError(429, '잠시 뒤 다시 보내 주세요');

    const text = await req.text();
    if (text.length > MAX_BODY) throw new HttpError(413, '내용이 너무 깁니다');
    const { report, token } = readBody(text);
    if (!(await services.isHuman(token, ip))) throw new BadRequest('사람 확인에 실패했습니다. 다시 시도해 주세요');

    const receipt = await services.submit(issueFor(report));
    return json({ ok: true, ...receipt }, 'dryRun' in receipt ? 200 : 201, cors);
  };

function readBody(text: string): { report: Report; token: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BadRequest('형식이 잘못됐습니다');
  }
  const report = validateReport(raw);
  const token = (raw as { turnstileToken?: unknown }).turnstileToken;
  if (typeof token !== 'string' || !token || token.length > MAX_TOKEN) throw new BadRequest('사람 확인이 필요합니다');
  return { report, token };
}
