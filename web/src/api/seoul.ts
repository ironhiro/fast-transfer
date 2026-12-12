/** 서울교통공사 열차시간표·빠른하차 (Worker 가 하루 캐시) */
import type { FastExitResponse, ScheduleResponse } from '@shared/api';
import { requestOnce } from './client';

export type { FastExitResponse, ScheduleResponse, ScheduleTrain } from '@shared/api';

export type DayType = '평일' | '주말';

export const fetchSchedule = (line: string, station: string, day: DayType) =>
  requestOnce<ScheduleResponse>(`/schedule?${new URLSearchParams({ line, station, day })}`);

export const fetchFastExit = (line: string, station: string) =>
  requestOnce<FastExitResponse>(`/fastexit?${new URLSearchParams({ line, station })}`);
