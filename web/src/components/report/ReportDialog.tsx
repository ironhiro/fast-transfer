/** 제보 창 (모달): 종류별 양식(forms/)에 설명·사람 확인을 붙여 Worker 의 /reports 로 보낸다 */
import type { Report } from '@shared/report';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { postReport, type ReportResult } from '../../api/reports';
import { REPORT_RULES } from '../../constants/report';
import { useTurnstile } from '../../hooks/useTurnstile';
import { splitKey } from '../../lib/keys';
import { draftLine, type ReportDraft } from '../../lib/reportDraft';
import { LineBadge } from '../LineBadge';
import { formOf } from './forms';
import { Field } from './forms/fields';
import { ReportDone } from './ReportDone';

export function ReportDialog({ draft, onClose }: { draft: ReportDraft; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const form = formOf(draft.kind);
  const [values, setValues] = useState(() => form.initial(draft));
  const [message, setMessage] = useState('');
  const [state, setState] = useState<{ sending?: boolean; error?: string; done?: ReportResult }>({});
  const human = useTurnstile();
  const text = message.trim();
  const ready = form.isValid(values) && (!form.messageRequired || !!text) && !!human.token && !state.sending;
  const lineKey = draftLine(draft);
  const close = () => ref.current?.close();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setState({ sending: true });
    try {
      const { region = '', line = '' } = lineKey ? splitKey(lineKey) : {};
      const report = { kind: draft.kind, region, line, station: draft.station ?? '', ...form.details(draft, values), message: text || undefined } as Report;
      setState({ done: await postReport(report, human.token) });
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : String(err) });
      human.clear();
    }
  };

  return (
    <dialog ref={ref} className="report" onClose={onClose} aria-labelledby="report-title">
      <form method="dialog" className="report-form" onSubmit={submit}>
        <header className="report-head">
          <h2 id="report-title">제보하기</h2>
          <button type="button" className="x plain" onClick={close} aria-label="닫기">
            ×
          </button>
        </header>

        {state.done ? (
          <ReportDone result={state.done} onClose={close} />
        ) : (
          <>
            {(lineKey || draft.context) && (
              <p className="report-where">
                {lineKey && <LineBadge lineKey={lineKey} size="sm" />}
                <span>
                  {draft.station && <b>{draft.station}</b>} {draft.context}
                </span>
              </p>
            )}

            <form.Fields draft={draft} values={values} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />

            <Field label={form.messageRequired ? '내용' : '덧붙일 말 (선택)'}>
              <textarea rows={3} maxLength={REPORT_RULES.messageMax} value={message} onChange={(e) => setMessage(e.target.value)} required={form.messageRequired} />
            </Field>

            <div ref={human.ref} className="captcha" />
            {human.failed && <p className="error">사람 확인을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>}
            {state.error && <p className="error">{state.error}</p>}
            <p className="hint">제보 내용은 공개 GitHub 이슈로 올라가요. 이름·연락처 같은 개인정보는 적지 마세요.</p>

            <button type="submit" className="primary" disabled={!ready}>
              {state.sending ? '보내는 중…' : '보내기'}
            </button>
          </>
        )}
      </form>
    </dialog>
  );
}
