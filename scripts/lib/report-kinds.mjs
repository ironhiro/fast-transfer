/**
 * 제보 종류별 규칙: 이슈의 JSON 에서 보정으로 쓸 값을 꺼내고(read), 같은 대상인지 가리고(target), 사람이 읽을 말로 적는다(describe).
 * 종류를 더하려면 shared/report.ts 에 모양을, 여기 KINDS 에 한 항목을 넣는다
 */
import { ReportError } from './report-reader.mjs';
import { stationKey } from '../../shared/station.ts';

/** 칸-문 자리 */
const readCarDoor = (r, rules) => ({ car: r.int('car', '칸', rules.car), door: r.int('door', '문', rules.door) });

const KINDS = {
  spot: {
    read(r, rules) {
      const { region, line, toRegion, toLine, from, to, station } = r.transfer();
      const terminus = r.text('terminus', '방면', false);
      const toNextStation = r.text('toNextStation', '갈아탄 뒤 다음 역', false);
      if (terminus) r.stationOn(from, terminus, '방면');
      if (toNextStation) r.stationOn(to, toNextStation, '갈아탄 뒤 다음 역');
      return { region, line, station, terminus, toRegion, toLine, toNextStation, ...readCarDoor(r, rules) };
    },
    target: (f) => [stationKey(f.terminus), f.toRegion, f.toLine, stationKey(f.toNextStation)],
    describe: (f) => `${f.line} ${f.station} (${f.terminus || '방면 없음'}) → ${f.toLine} ${f.toNextStation || ''}: ${f.car}-${f.door}`,
  },
  exit: {
    read(r, rules) {
      const { region, line, diagram, station } = r.place();
      const terminus = r.stationOn(diagram, r.text('terminus', '방면'), '방면');
      const exit = r.text('exit', '출구');
      if (!new RegExp(rules.exit.pattern).test(exit)) throw new ReportError('출구는 "3" 또는 "3-1" 모양이어야 합니다');
      return { region, line, station, terminus, exit, ...readCarDoor(r, rules) };
    },
    target: (f) => [stationKey(f.terminus), f.exit],
    describe: (f) => `${f.line} ${f.station} (${f.terminus} 방면) ${f.exit}번 출구: ${f.car}-${f.door}`,
  },
  walk: {
    read(r, rules) {
      const { region, line, toRegion, toLine, station } = r.transfer();
      return { region, line, station, toRegion, toLine, minutes: r.int('minutes', '걸린 시간(분)', rules.minutes) };
    },
    target: (f) => [f.toRegion, f.toLine],
    describe: (f) => `${f.line} ${f.station} → ${f.toLine} 환승: 걸어서 ${f.minutes}분`,
  },
  status: {
    read(r) {
      const { region, line, station } = r.place();
      const closed = r.bool('closed', 'closed 는');
      const cut = r.bool('cut', 'cut 은');
      if (closed === undefined && cut === undefined) throw new ReportError('closed 나 cut 중 하나는 있어야 합니다');
      return { region, line, station, closed, cut };
    },
    target: () => [],
    describe: (f) =>
      `${f.line} ${f.station}: ${[f.closed !== undefined && (f.closed ? '미개통' : '개통'), f.cut !== undefined && (f.cut ? '다음 역 운행 안 함' : '다음 역 운행')].filter(Boolean).join(', ')}`,
  },
  other: {
    read() {
      throw new ReportError("'기타' 제보는 자동으로 반영할 수 없습니다. 직접 고쳐 주세요");
    },
  },
};

const specOf = (kind) => {
  if (typeof kind !== 'string' || !Object.hasOwn(KINDS, kind)) throw new ReportError('kind 는 spot, exit, walk, status 중 하나여야 합니다');
  return KINDS[kind];
};

/** 제보 → 보정 한 건. 반영할 수 없으면 ReportError */
export const readFix = (kind, reader, rules) => ({ kind, ...specOf(kind).read(reader, rules) });
/** 같은 대상을 고치는 보정끼리 같은 값 */
export const fixTarget = (f) => [f.kind, f.region, f.line, stationKey(f.station), ...specOf(f.kind).target(f)].join('|');
export const describeFix = (f) => specOf(f.kind).describe(f);
