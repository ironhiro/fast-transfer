/** 서울교통공사 열차시간표·빠른하차 (Worker 가 하루 캐시) */
import { requestOnce } from './client';

export type DayType = '평일' | '주말';

export interface ScheduleTrain {
  /** "HH:MM", 자정 넘은 열차는 24:xx */
  t: string;
  /** 행선지 */
  to: string;
  /** 급행 */
  x?: 1;
  /** 지선 이름 */
  br?: string;
}
export interface ScheduleResponse {
  line: string;
  station: string;
  day: DayType;
  /** 상행/하행 (2호선은 내선/외선) */
  dirs: { dir: string; trains: ScheduleTrain[] }[];
}

export interface FastExitRow {
  /** 열차가 향하는 다음 역 (없으면 빈 문자열) */
  toward: string;
  /** 상행/하행 */
  ud: string;
  /** "칸-문" */
  cell: string;
  /** 엘리베이터·에스컬레이터·계단 */
  fac: string;
}
export interface FastExitResponse {
  line: string;
  station: string;
  rows: FastExitRow[];
}

export const fetchSchedule = (line: string, station: string, day: DayType) =>
  requestOnce<ScheduleResponse>(`/schedule?${new URLSearchParams({ line, station, day })}`);

export const fetchFastExit = (line: string, station: string) =>
  requestOnce<FastExitResponse>(`/fastexit?${new URLSearchParams({ line, station })}`);
