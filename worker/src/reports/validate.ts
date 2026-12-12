/** 받은 JSON → 검사를 마친 제보 */
import type { Report } from '@shared/report';
import { REPORT_RULES as RULES } from '../constants';
import { BadRequest } from '../lib/errors';
import { name } from './fields';
import { isKind, specOf, type RawReport } from './kinds';

export function validateReport(raw: unknown): Report {
  if (!raw || typeof raw !== 'object') throw new BadRequest('형식이 잘못됐습니다');
  const r = raw as RawReport;
  const { kind } = r;
  if (!isKind(kind)) throw new BadRequest('제보 종류가 잘못됐습니다');
  const spec = specOf(kind);
  const message = name(r.message, '설명', !!spec.freeform, RULES.messageMax).replace(/\r\n/g, '\n');
  return {
    kind,
    region: name(r.region, '권역', !spec.freeform),
    line: name(r.line, '노선', !spec.freeform),
    station: name(r.station, '역', !spec.freeform),
    message: message || undefined,
    ...spec.parse(r),
  } as Report;
}
