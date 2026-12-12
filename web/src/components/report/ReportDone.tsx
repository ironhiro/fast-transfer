import type { ReportResult } from '../../api/reports';

/** 접수를 마친 뒤의 안내 */
export function ReportDone({ result, onClose }: { result: ReportResult; onClose: () => void }) {
  return (
    <div className="report-done">
      <p>{result.dryRun ? '시험 모드라 접수 내용만 확인했어요.' : '제보가 접수됐어요. 검토한 뒤 반영할게요.'}</p>
      {result.url && (
        <p>
          <a href={result.url} target="_blank" rel="noreferrer">
            접수 내용 보기 (#{result.number})
          </a>
        </p>
      )}
      <button type="button" className="primary" onClick={onClose}>
        닫기
      </button>
    </div>
  );
}
