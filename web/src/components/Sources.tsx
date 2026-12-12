import { DIAGRAM_SOURCE } from '../lib/diagram';
import { WALK_SOURCE } from '../lib/walks';

/** "20261101" → "2026.11.01" */
const dotted = (yyyymmdd: string) => yyyymmdd.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3');

/** 데이터 출처. 화면 맨 아래에 늘 보인다 */
export function Sources() {
  return (
    <footer className="sources" aria-label="데이터 출처">
      <span>빠른 환승: 국토교통부_철도역 빠른 환승 정보</span>
      <span>환승 시간: {WALK_SOURCE.source.replace(/ \(.*$/, '')}</span>
      <span>열차 시간표·빠른하차: 서울교통공사 (공공데이터포털)</span>
      <span>노선도: {dotted(DIAGRAM_SOURCE.date)} 기준</span>
    </footer>
  );
}
