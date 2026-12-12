import { REPORT_RULES } from '../../../constants/report';
import { inRange, NumberField, toLineOf } from './fields';
import type { ReportForm } from './types';

/** 환승 시간 */
export const walkForm: ReportForm<'walk'> = {
  initial: (draft) => ({ minutes: draft.minutes ? String(draft.minutes) : '' }),
  isValid: (values) => inRange(values.minutes, REPORT_RULES.minutes),
  details: (draft, values) => ({ ...toLineOf(draft), minutes: Number(values.minutes) }),
  Fields: ({ values, onChange }) => (
    <>
      <NumberField label="걸어서 걸린 시간 (분)" range={REPORT_RULES.minutes} value={values.minutes} onChange={(minutes) => onChange({ minutes })} />
      <p className="hint">내린 승강장에서 갈아탈 승강장까지, 보통 걸음으로 걸린 시간을 적어 주세요.</p>
    </>
  ),
};
