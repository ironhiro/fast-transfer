/** 제보 칸 하나하나의 검사. 잘못되면 BadRequest 를 던진다 */
import { REPORT_RULES as RULES } from '../constants';
import { BadRequest } from '../lib/errors';

/** 글 칸: 길이 제한, forbidden 에 걸리는 글자 금지 */
function text(v: unknown, field: string, required: boolean, max: number, forbidden: RegExp): string {
  if (v === undefined || v === null || v === '') {
    if (required) throw new BadRequest(`${field} 이(가) 필요합니다`);
    return '';
  }
  if (typeof v !== 'string') throw new BadRequest(`${field} 형식이 잘못됐습니다`);
  const s = v.replace(/\r\n/g, '\n').trim();
  if (s.length > max || forbidden.test(s)) throw new BadRequest(`${field} 형식이 잘못됐습니다`);
  return s;
}

/** 짧은 이름 칸: 제어 문자·백틱 금지 (이슈 본문 표와 코드 블록을 깨지 않도록) */
export const name = (v: unknown, field: string, required: boolean, max = RULES.nameMax) => text(v, field, required, max, /[\u0000-\u001f`]/);

/** 설명 칸: 여러 줄을 쓸 수 있게 줄바꿈·탭은 받는다 */
export const message = (v: unknown, required: boolean) => text(v, '설명', required, RULES.messageMax, /[\u0000-\u0008\u000b-\u001f`]/);

export function int(v: unknown, field: string, { min, max }: { min: number; max: number }): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new BadRequest(`${field} 은(는) ${min}~${max} 사이 숫자여야 합니다`);
  return v;
}

export function optionalBool(v: unknown, field: string): boolean | undefined {
  if (v !== undefined && typeof v !== 'boolean') throw new BadRequest(`${field} 형식이 잘못됐습니다`);
  return v;
}
