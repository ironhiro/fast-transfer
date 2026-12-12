/**
 * 제보 한 건의 모양. 웹 양식이 만들고 Worker 가 검사해 받는 계약이라 한곳에 둔다.
 * 종류를 더하면 종류별 등록표(웹 components/report/forms, Worker reports/kinds.ts)에서 빠진 곳을 타입 검사가 알려 준다.
 * 반영 스크립트(scripts/lib/report-kinds.mjs)는 타입 검사가 없으니 직접 더한다
 */

/** 어느 노선 어느 역인지. 기타 제보는 비어 있을 수 있다 */
export interface ReportPlace {
  region: string;
  line: string;
  station: string;
}

/** 칸-문 자리 */
export interface CarDoor {
  car: number;
  door: number;
}

/** 갈아탈 노선 */
export interface ToLine {
  toRegion: string;
  toLine: string;
}

/** 빠른 환승 자리 */
export interface SpotDetail extends ToLine, CarDoor {
  /** 타는 열차의 방면 */
  terminus: string;
  /** 갈아탄 뒤 다음 역 */
  toNextStation: string;
}

/** 빠른하차: 이 방면 열차에서 내려 그 출구로 나가기 가까운 자리 */
export interface ExitDetail extends CarDoor {
  terminus: string;
  /** 출구 번호: 3, 3-1 */
  exit: string;
}

/** 환승 시간: 승강장에서 갈아탈 승강장까지 걸어서 걸리는 분 */
export interface WalkDetail extends ToLine {
  minutes: number;
}

/** 개통 상태: closed(역 미개통), cut(다음 역까지 운행 안 함) */
export interface StatusDetail {
  closed?: boolean;
  cut?: boolean;
}

/** 종류 → 그 종류에만 있는 내용 */
export interface ReportDetails {
  spot: SpotDetail;
  exit: ExitDetail;
  walk: WalkDetail;
  status: StatusDetail;
  other: object;
}

export type ReportKind = keyof ReportDetails;
export type ReportOf<K extends ReportKind> = { kind: K } & ReportPlace & ReportDetails[K] & { message?: string };
export type Report = { [K in ReportKind]: ReportOf<K> }[ReportKind];
