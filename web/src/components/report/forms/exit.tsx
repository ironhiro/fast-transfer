import { EXIT_RE, REPORT_RULES } from '../../../constants/report';
import { CarDoorFields, carDoorValid, ChoiceField, Field, toCarDoor } from './fields';
import type { ReportForm } from './types';

/** 빠른하차 */
export const exitForm: ReportForm<'exit'> = {
  initial: (draft) => ({ terminus: draft.terminus[0]?.value ?? '', exit: '', car: '', door: '' }),
  isValid: (values) => carDoorValid(values) && EXIT_RE.test(values.exit.trim()),
  details: (_, values) => ({ terminus: values.terminus, exit: values.exit.trim(), ...toCarDoor(values) }),
  Fields: ({ draft, values, onChange }) => (
    <>
      <ChoiceField label="타는 열차" choices={draft.terminus} value={values.terminus} onChange={(terminus) => onChange({ terminus })} />
      <Field label="출구 번호">
        <input
          inputMode="text"
          maxLength={REPORT_RULES.exit.maxLength}
          placeholder="3 또는 3-1"
          pattern={REPORT_RULES.exit.pattern}
          value={values.exit}
          onChange={(e) => onChange({ exit: e.target.value })}
          required
        />
      </Field>
      <CarDoorFields values={values} onChange={onChange} />
    </>
  ),
};
