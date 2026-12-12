import type { ReportForm } from './types';

const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: string }) => (
  <label className="check">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {children}
  </label>
);

/** 개통 상태. draft 에 들어 있는 항목(closed, cut)만 묻는다 */
export const statusForm: ReportForm<'status'> = {
  initial: () => ({ opened: true, runs: true }),
  isValid: () => true,
  details: (draft, values) => ({
    closed: draft.closed === undefined ? undefined : !values.opened,
    cut: draft.cut === undefined ? undefined : !values.runs,
  }),
  Fields: ({ draft, values, onChange }) => (
    <fieldset className="field">
      <legend>지금 상태</legend>
      {draft.closed !== undefined && (
        <Check checked={values.opened} onChange={(opened) => onChange({ opened })}>
          이 역에 열차가 서요
        </Check>
      )}
      {draft.cut !== undefined && (
        <Check checked={values.runs} onChange={(runs) => onChange({ runs })}>
          다음 역까지 열차가 다녀요
        </Check>
      )}
    </fieldset>
  ),
};
