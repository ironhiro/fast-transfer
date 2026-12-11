import { DIAGRAM_SOURCE } from '../lib/diagram';
import { WALK_SOURCE } from '../lib/walks';

/** "20261101" → "2026.11.01" */
const dotted = (yyyymmdd: string) => yyyymmdd.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3');

/** 데이터 출처 (노선 고르기 칸 맨 아래) */
export function Sources() {
  return (
    <p className="source">
      빠른 환승: 국토교통부_철도역 빠른 환승 정보
      <br />
      환승 시간: {WALK_SOURCE.source.replace(/ \(.*$/, '')}
      <br />
      열차 시간표·빠른하차: 서울교통공사 (공공데이터포털)
      <br />
      제공되는 노선도는 {dotted(DIAGRAM_SOURCE.date)} 기준입니다.
    </p>
  );
}
