/** 여러 양식이 함께 쓰는 입력 칸 */
import type { CarDoor, ToLine } from '@shared/report';
import type { ReactNode } from 'react';
import { REPORT_RULES } from '../../../constants/report';
import type { Choice } from '../../../lib/diagram';
import { splitKey } from '../../../lib/keys';

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field">
    <span>{label}</span>
    {children}
  </label>
);

interface Range {
  min: number;
  max: number;
}
export const inRange = (v: string, { min, max }: Range) => Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;

export function NumberField({ label, range, value, onChange }: { label: string; range: Range; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <input type="number" inputMode="numeric" min={range.min} max={range.max} value={value} onChange={(e) => onChange(e.target.value)} required />
    </Field>
  );
}

/** 고를 것이 하나뿐이면 그리지 않는다 */
export function ChoiceField({ label, choices, value, onChange }: { label: string; choices: Choice[]; value: string; onChange: (v: string) => void }) {
  if (choices.length < 2) return null;
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** 갈아탈 노선 */
export const toLineOf = ({ toKey }: { toKey: string }): ToLine => {
  const { region, line } = splitKey(toKey);
  return { toRegion: region, toLine: line };
};

/* ---------- 칸·문 ---------- */

interface CarDoorValues {
  car: string;
  door: string;
}
export const carDoorValid = (v: CarDoorValues) => inRange(v.car, REPORT_RULES.car) && inRange(v.door, REPORT_RULES.door);
export const toCarDoor = (v: CarDoorValues): CarDoor => ({ car: Number(v.car), door: Number(v.door) });

export function CarDoorFields({ values, onChange }: { values: CarDoorValues; onChange: (patch: Partial<CarDoorValues>) => void }) {
  return (
    <>
      <div className="field-row">
        <NumberField label="칸" range={REPORT_RULES.car} value={values.car} onChange={(car) => onChange({ car })} />
        <NumberField label="문" range={REPORT_RULES.door} value={values.door} onChange={(door) => onChange({ door })} />
      </div>
      <p className="hint">타는 방향 기준 맨 앞 칸이 1번째 칸, 각 칸의 문은 앞쪽부터 1번이에요.</p>
    </>
  );
}
