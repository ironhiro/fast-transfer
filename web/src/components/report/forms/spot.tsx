import { CarDoorFields, carDoorValid, ChoiceField, toCarDoor, toLineOf } from './fields';
import type { ReportForm } from './types';

/** 빠른 환승 자리 */
export const spotForm: ReportForm<'spot'> = {
  initial: (draft) => ({
    terminus: draft.terminus[0]?.value ?? '',
    toNext: draft.toNext[0]?.value ?? '',
    car: draft.car ? String(draft.car) : '',
    door: draft.door ? String(draft.door) : '',
  }),
  isValid: carDoorValid,
  details: (draft, values) => ({ terminus: values.terminus, ...toLineOf(draft), toNextStation: values.toNext, ...toCarDoor(values) }),
  Fields: ({ draft, values, onChange }) => (
    <>
      <ChoiceField label="타는 열차" choices={draft.terminus} value={values.terminus} onChange={(terminus) => onChange({ terminus })} />
      <ChoiceField label="갈아탄 뒤 방향" choices={draft.toNext} value={values.toNext} onChange={(toNext) => onChange({ toNext })} />
      <CarDoorFields values={values} onChange={onChange} />
    </>
  ),
};
