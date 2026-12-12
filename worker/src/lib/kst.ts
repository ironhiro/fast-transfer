/** 한국 시각과 운행일 시각 */
import { HOURS_PER_DAY, KST_OFFSET_MS, SERVICE_DAY_START_HOUR } from '../constants';

/** "24:14:40" → "24:14". 운행일 시작 전(자정 넘은 열차)은 원본이 00:00 으로도 적어서 24시 이후로 맞춘다 */
export function hhmm(t: string | null | undefined): string {
  const m = /^(\d\d):(\d\d)/.exec(t ?? '');
  if (!m) return '';
  const h = Number(m[1]);
  return `${String(h < SERVICE_DAY_START_HOUR ? h + HOURS_PER_DAY : h).padStart(2, '0')}:${m[2]}`;
}

/** 한국 시각 "YYYY-MM-DD HH:MM:SS" */
export const kstNow = () => new Date(Date.now() + KST_OFFSET_MS).toISOString().replace('T', ' ').slice(0, 19);
/** 한국 날짜 "YYYY-MM-DD" */
export const kstDate = () => kstNow().slice(0, 10);
