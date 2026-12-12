/**
 * 제보 종류별 규칙: 어떤 칸을 받고(parse) 이슈에 어떻게 적는지(rows).
 * 종류를 더하려면 shared/report.ts 에 모양을, 여기 KINDS 에 한 항목을 넣는다. 다른 파일은 종류를 구분하지 않는다
 */
import type { CarDoor, ReportDetails, ReportKind, ReportOf, ToLine } from '@shared/report';
import { EXIT_RE, REPORT_RULES as RULES } from '../constants';
import { BadRequest } from '../lib/errors';
import { int, name, optionalBool } from './fields';

export type RawReport = Record<string, unknown>;
/** 이슈 표의 한 줄: [항목, 내용] */
type Row = [label: string, value: string];

interface KindSpec<K extends ReportKind> {
  label: string;
  /** 정해진 칸 없이 글로만 받는 제보: 노선·역은 없어도 되고 설명이 꼭 있어야 하며, 자동으로 반영할 수 없다 */
  freeform?: boolean;
  /** 이 종류에만 있는 칸을 검사해 꺼낸다 */
  parse(raw: RawReport): ReportDetails[K];
  rows(rep: ReportOf<K>): Row[];
}

const parseToLine = (r: RawReport): ToLine => ({
  toRegion: name(r.toRegion, '갈아탈 권역', true),
  toLine: name(r.toLine, '갈아탈 노선', true),
});
const parseCarDoor = (r: RawReport): CarDoor => ({
  car: int(r.car, '칸', RULES.car),
  door: int(r.door, '문', RULES.door),
});
const toLineRow = (rep: ToLine): Row => ['갈아탈 노선', `${rep.toLine} (${rep.toRegion})`];
const carDoorRow = ({ car, door }: CarDoor): Row => ['제보한 자리', `${car}-${door} (${car}번째 칸 ${door}번 문)`];

const KINDS: { [K in ReportKind]: KindSpec<K> } = {
  spot: {
    label: '환승 자리',
    parse: (r) => ({
      terminus: name(r.terminus, '방면', false),
      ...parseToLine(r),
      toNextStation: name(r.toNextStation, '갈아탄 뒤 다음 역', false),
      ...parseCarDoor(r),
    }),
    rows: (rep) => [
      ['타는 열차', rep.terminus ? `${rep.terminus} 방면` : '방면 정보 없음'],
      toLineRow(rep),
      ['갈아탄 뒤 다음 역', rep.toNextStation || '없음'],
      carDoorRow(rep),
    ],
  },
  exit: {
    label: '빠른하차',
    parse: (r) => {
      const exit = name(r.exit, '출구', true, RULES.exit.maxLength);
      if (!EXIT_RE.test(exit)) throw new BadRequest('출구는 3 또는 3-1 처럼 적어 주세요');
      return { terminus: name(r.terminus, '방면', true), exit, ...parseCarDoor(r) };
    },
    rows: (rep) => [['타는 열차', `${rep.terminus} 방면`], ['출구', `${rep.exit}번`], carDoorRow(rep)],
  },
  walk: {
    label: '환승 시간',
    parse: (r) => ({ ...parseToLine(r), minutes: int(r.minutes, '걸린 시간(분)', RULES.minutes) }),
    rows: (rep) => [toLineRow(rep), ['걸어서', `${rep.minutes}분`]],
  },
  status: {
    label: '개통 상태',
    parse: (r) => {
      const closed = optionalBool(r.closed, '개통 상태');
      const cut = optionalBool(r.cut, '운행 상태');
      if (closed === undefined && cut === undefined) throw new BadRequest('바뀐 상태를 골라 주세요');
      return { closed, cut };
    },
    rows: ({ closed, cut }) => [
      ...(closed !== undefined ? [['역 상태', closed ? '미개통' : '개통 (열차가 섬)'] satisfies Row] : []),
      ...(cut !== undefined ? [['다음 역까지', cut ? '운행 안 함' : '운행함'] satisfies Row] : []),
    ],
  },
  other: { label: '기타', freeform: true, parse: () => ({}), rows: () => [] },
};

export const isKind = (v: unknown): v is ReportKind => typeof v === 'string' && Object.hasOwn(KINDS, v);
export const specOf = <K extends ReportKind>(kind: K): KindSpec<K> => KINDS[kind];
