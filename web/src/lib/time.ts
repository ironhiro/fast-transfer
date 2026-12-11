/** 운행일 기준 시각 */
import type { DayType } from '../api/seoul';
import { HOURS_PER_DAY, KST_OFFSET_MS, MIN_PER_DAY, MIN_PER_HOUR, SATURDAY, SERVICE_DAY_START_HOUR, SUNDAY } from '../constants/time';

export interface ServiceTime {
  /** 운행일 자정부터 분. 운행일 시작 전(새벽)은 24시 이후로 센다 */
  min: number;
  day: DayType;
}

/** 지금 한국 시각을 운행일 기준으로: 운행일 시작(새벽 3시) 전은 전날 운행의 24시 이후 */
export function serviceNow(): ServiceTime {
  const k = new Date(Date.now() + KST_OFFSET_MS);
  let min = k.getUTCHours() * MIN_PER_HOUR + k.getUTCMinutes();
  let dow = k.getUTCDay();
  if (min < SERVICE_DAY_START_HOUR * MIN_PER_HOUR) {
    min += MIN_PER_DAY;
    dow = (dow + 6) % 7; // 전날
  }
  return { min, day: dow === SUNDAY || dow === SATURDAY ? '주말' : '평일' };
}

/** "HH:MM" → 자정부터 분 */
export function toMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * MIN_PER_HOUR + m;
}

/** 24:46 → 00:46 */
export function clock(t: string): string {
  const [h, m] = t.split(':');
  return `${String(Number(h) % HOURS_PER_DAY).padStart(2, '0')}:${m}`;
}
