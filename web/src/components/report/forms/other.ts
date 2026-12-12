import type { ReportForm } from './types';

/** 기타: 글로만 받는다 */
export const otherForm: ReportForm<'other'> = {
  messageRequired: true,
  initial: () => ({}),
  isValid: () => true,
  details: () => ({}),
  Fields: () => null,
};
