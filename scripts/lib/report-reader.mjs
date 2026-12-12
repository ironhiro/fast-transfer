/** 제보 JSON 에서 값을 검사하며 꺼내기. 노선·역은 노선도에 있는 것만 받는다 */
import { stationKey } from '../../shared/station.ts';

/** 제보를 반영할 수 없는 이유 (이슈 댓글로 나간다) */
export class ReportError extends Error {}

/** rep: 제보 JSON, lines: 노선도(lines.json 의 lines), rules: report-rules.json */
export function reportReader(rep, lines, rules) {
  const text = (key, field, required = true) => {
    const v = rep[key];
    if (v === undefined || v === null || v === '') {
      if (required) throw new ReportError(`${field} 이(가) 비어 있습니다`);
      return '';
    }
    if (typeof v !== 'string' || v.length > rules.nameMax || /[\u0000-\u001f`]/.test(v)) throw new ReportError(`${field} 형식이 잘못됐습니다`);
    return v.trim();
  };
  const int = (key, field, { min, max }) => {
    const v = rep[key];
    if (!Number.isInteger(v) || v < min || v > max) throw new ReportError(`${field} 은(는) ${min}~${max} 사이 정수여야 합니다`);
    return v;
  };
  /** subject: 조사까지 붙인 이름 ('closed 는') */
  const bool = (key, subject) => {
    const v = rep[key];
    if (v !== undefined && typeof v !== 'boolean') throw new ReportError(`${subject} true/false 여야 합니다`);
    return v;
  };
  const diagramOf = (region, name, field) => {
    const d = lines[`${region}\t${name}`];
    if (!d) throw new ReportError(`${field} '${name} (${region})' 이(가) 노선도에 없습니다`);
    return d;
  };
  /** 노선도에 있는 역 이름 그대로 (괄호 등 표기를 노선도에 맞춤) */
  const stationOn = (diagram, st, field) => {
    const found = diagram.runs.flatMap((r) => r.stations).find((s) => stationKey(s) === stationKey(st));
    if (!found) throw new ReportError(`${field} '${st}' 이(가) 노선도에 없습니다`);
    return found;
  };
  /** 노선과 역 */
  const place = () => {
    const region = text('region', '권역');
    const line = text('line', '노선');
    const diagram = diagramOf(region, line, '노선');
    return { region, line, diagram, station: stationOn(diagram, text('station', '역'), '역') };
  };
  /** 타는 노선·갈아탈 노선과, 양쪽에 모두 있는 환승역 */
  const transfer = () => {
    const region = text('region', '권역');
    const line = text('line', '노선');
    const toRegion = text('toRegion', '갈아탈 권역');
    const toLine = text('toLine', '갈아탈 노선');
    const from = diagramOf(region, line, '노선');
    const to = diagramOf(toRegion, toLine, '갈아탈 노선');
    const station = stationOn(from, text('station', '역'), '역');
    stationOn(to, station, '갈아탈 노선의 역');
    return { region, line, toRegion, toLine, from, to, station };
  };
  return { text, int, bool, stationOn, place, transfer };
}
