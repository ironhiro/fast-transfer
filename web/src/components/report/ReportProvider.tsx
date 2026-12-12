/**
 * 제보하기: 노선도 곳곳의 '제보' 버튼이 그 자리의 노선·역·방향을 채운 양식을 연다.
 * 보내면 Worker(/reports)가 GitHub 이슈로 올리고, 검토 후 '승인' 라벨이 붙으면 반영 PR 이 만들어진다.
 */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { REPORTS_ENABLED } from '../../constants/report';
import { ReportDialog } from './ReportDialog';
import type { ReportDraft } from '../../lib/reportDraft';

const ReportContext = createContext<(d: ReportDraft) => void>(() => {});
const useReport = () => useContext(ReportContext);

/** 작은 '제보' 버튼. 제보를 받을 수 없으면(사이트 키 없음) 그리지 않는다 */
export function ReportButton({
  draft,
  children = '제보',
  className = 'report-btn',
}: {
  draft: ReportDraft;
  children?: ReactNode;
  className?: string;
}) {
  const open = useReport();
  if (!REPORTS_ENABLED) return null;
  return (
    <button type="button" className={className} onClick={() => open(draft)}>
      {children}
    </button>
  );
}

export function ReportProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<ReportDraft | null>(null);
  return (
    <ReportContext.Provider value={setDraft}>
      {children}
      {draft && <ReportDialog key={JSON.stringify(draft)} draft={draft} onClose={() => setDraft(null)} />}
    </ReportContext.Provider>
  );
}
