import seoul from '@shared/seoul.json';

export const MIN_PER_HOUR = 60;
export const HOURS_PER_DAY = 24;
export const MIN_PER_DAY = HOURS_PER_DAY * MIN_PER_HOUR;
export const SEC_PER_MIN = 60;

/** 한국 표준시 = UTC + 9시간 */
export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** Date.getDay() 값 */
export const SUNDAY = 0;
export const SATURDAY = 6;

/** 이 시각(시) 전은 전날 운행. Worker 와 같은 shared/seoul.json */
export const SERVICE_DAY_START_HOUR = seoul.serviceDayStartHour;
