import type { Choice } from '../../lib/diagram';

/** 양식을 열 때 채워 둘 내용 */
export type ReportDraft =
  | {
      kind: 'spot';
      fromKey: string;
      toKey: string;
      station: string;
      /** 사람이 읽는 설명 (예: '외선순환 열차에서 → 성수지선') */
      context: string;
      terminus: Choice[];
      toNext: Choice[];
      car?: number;
      door?: number;
    }
  | { kind: 'exit'; lineKey: string; station: string; context: string; terminus: Choice[] }
  | { kind: 'walk'; fromKey: string; toKey: string; station: string; context: string; minutes?: number }
  | { kind: 'status'; lineKey: string; station: string; context: string; closed?: boolean; cut?: boolean }
  | { kind: 'other'; lineKey?: string; station?: string; context?: string };
