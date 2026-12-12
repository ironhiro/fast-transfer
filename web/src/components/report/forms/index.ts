/** 제보 종류 → 양식. 종류를 더하려면 forms/ 에 파일을 만들고 여기에 한 줄 넣는다 */
import type { ReportKind } from '@shared/report';
import { exitForm } from './exit';
import { otherForm } from './other';
import { spotForm } from './spot';
import { statusForm } from './status';
import type { ReportForm } from './types';
import { walkForm } from './walk';

const FORMS: { [K in ReportKind]: ReportForm<K> } = {
  spot: spotForm,
  exit: exitForm,
  walk: walkForm,
  status: statusForm,
  other: otherForm,
};

export const formOf = <K extends ReportKind>(kind: K): ReportForm<K> => FORMS[kind];
