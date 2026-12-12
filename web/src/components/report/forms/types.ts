import type { ReportDetails, ReportKind } from '@shared/report';
import type { ReactNode } from 'react';
import type { DraftOf } from '../../../lib/reportDraft';

/** 종류별 입력 값. 숫자 칸도 입력 중인 글자 그대로 */
interface FormValues {
  spot: { terminus: string; toNext: string; car: string; door: string };
  exit: { terminus: string; exit: string; car: string; door: string };
  walk: { minutes: string };
  /** opened: 이 역에 열차가 서는지, runs: 다음 역까지 다니는지 */
  status: { opened: boolean; runs: boolean };
  other: object;
}

/** 제보 종류 하나의 양식. 창(ReportDialog)은 종류를 구분하지 않고 이것만 부른다 */
export interface ReportForm<K extends ReportKind> {
  /** 덧붙일 말이 아니라 본문이라 꼭 적어야 하는지 */
  messageRequired?: boolean;
  initial(draft: DraftOf<K>): FormValues[K];
  isValid(values: FormValues[K]): boolean;
  /** 이 종류에만 있는 내용. 종류·노선·역·설명은 창이 붙인다 */
  details(draft: DraftOf<K>, values: FormValues[K]): ReportDetails[K];
  Fields(props: { draft: DraftOf<K>; values: FormValues[K]; onChange: (patch: Partial<FormValues[K]>) => void }): ReactNode;
}
