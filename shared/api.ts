/** Worker 응답의 모양. Worker 가 만들고 웹이 읽는 계약이라 한곳에 둔다 (제보는 report.ts) */

export interface Transfer {
  operator: string; // 철도운영기관명
  line: string; // 노선명 (현재 타고 있는 노선)
  station: string; // 역명 (환승역)
  terminus: string; // 종착역명 (현재 열차 진행 방면)
  toOperator: string; // 환승철도운영기관(명)
  toLine: string; // 환승선(명)
  toNextStation: string; // 환승이후역명
  transferBase: string; // 환승기점역명 (의미 확인 필요)
  car: number | null; // 차량순서
  door: number | null; // 차량출입문번호
}

/** GET /transfers */
export interface TransfersResponse {
  dataset: string;
  fetchedAt: string;
  count: number;
  items: Transfer[];
}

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

/** GET /schedule */
export interface ScheduleResponse {
  line: string;
  station: string;
  /** 평일 | 주말 */
  day: string;
  /** 만든 시각 (한국 시각) */
  at: string;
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

/** GET /fastexit */
export interface FastExitResponse {
  line: string;
  station: string;
  rows: FastExitRow[];
}
