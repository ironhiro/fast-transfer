/**
 * 제보하기: 노선도 곳곳의 '제보' 버튼이 그 자리의 노선·역·방향을 채운 양식을 연다.
 * 보내면 Worker(/reports)가 GitHub 이슈로 올리고, 검토 후 '승인' 라벨이 붙으면 반영 PR 이 만들어진다.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { postReport, type ReportPayload } from './api';
import { LineBadge } from './LineBadge';
import RULES from './data/report-rules.json';

/** Cloudflare 가 공개한 '항상 통과' Turnstile 시험 사이트 키 (개발 서버에서만) */
const TURNSTILE_TEST_SITE_KEY = '1x00000000000000000000AA';
/** Turnstile 사이트 키 (공개 값) */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || (import.meta.env.DEV ? TURNSTILE_TEST_SITE_KEY : '');
export const REPORTS_ENABLED = !!SITE_KEY;

export interface Choice {
  label: string;
  value: string;
}

/** 양식을 열 때 채워 둘 내용 */
export type ReportDraft =
  | {
      kind: 'spot';
      fromKey: string;
      toKey: string;
      station: string;
      /** 사람이 읽는 설명 (예: '외선순환 열차에서 → 성수지선') */
      context: string;
      terminus: Choice[];
      toNext: Choice[];
      car?: number;
      door?: number;
    }
  | { kind: 'exit'; lineKey: string; station: string; context: string; terminus: Choice[] }
  | { kind: 'walk'; fromKey: string; toKey: string; station: string; context: string; minutes?: number }
  | { kind: 'status'; lineKey: string; station: string; context: string; closed?: boolean; cut?: boolean }
  | { kind: 'other'; lineKey?: string; station?: string; context?: string };

const ReportContext = createContext<(d: ReportDraft) => void>(() => {});
export const useReport = () => useContext(ReportContext);

/** 작은 '제보' 버튼 */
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

/* ---------- Turnstile ---------- */

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}
let turnstileLoad: Promise<TurnstileApi> | null = null;
function loadTurnstile(): Promise<TurnstileApi> {
  turnstileLoad ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => {
      turnstileLoad = null;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(s);
  });
  return turnstileLoad;
}

/* ---------- 양식 ---------- */

/** 출구 번호: 3, 3-1 */
/** 칸·문·분 범위, 글자 수, 출구 형식은 Worker·반영 스크립트와 같은 data/report-rules.json */
const EXIT_RE = new RegExp(RULES.exit.pattern);
const inRange = (n: number, { min, max }: { min: number; max: number }) => Number.isInteger(n) && n >= min && n <= max;

const split = (key: string) => {
  const [region, line] = key.split('\t');
  return { region, line };
};

function ReportDialog({ draft, onClose }: { draft: ReportDraft; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState('');
  const [captchaError, setCaptchaError] = useState(false);
  const [message, setMessage] = useState('');
  const [terminus, setTerminus] = useState(draft.kind === 'spot' || draft.kind === 'exit' ? (draft.terminus[0]?.value ?? '') : '');
  const [toNext, setToNext] = useState(draft.kind === 'spot' ? (draft.toNext[0]?.value ?? '') : '');
  const [car, setCar] = useState(draft.kind === 'spot' && draft.car ? String(draft.car) : '');
  const [door, setDoor] = useState(draft.kind === 'spot' && draft.door ? String(draft.door) : '');
  const [exit, setExit] = useState('');
  const [minutes, setMinutes] = useState(draft.kind === 'walk' && draft.minutes ? String(draft.minutes) : '');
  const [opened, setOpened] = useState(true); // status: 역이 열렸는지
  const [runs, setRuns] = useState(true); // status: 다음 역까지 운행하는지
  const [state, setState] = useState<{ sending?: boolean; error?: string; done?: { number?: number; url?: string; dryRun?: boolean } }>({});

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  useEffect(() => {
    let id = '';
    let gone = false;
    loadTurnstile()
      .then((t) => {
        if (gone || !widgetRef.current) return;
        id = t.render(widgetRef.current, {
          sitekey: SITE_KEY,
          language: 'ko',
          callback: (tk: string) => setToken(tk),
          'expired-callback': () => setToken(''),
          'error-callback': () => setCaptchaError(true),
        });
      })
      .catch(() => setCaptchaError(true));
    return () => {
      gone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, []);

  const lineKey = draft.kind === 'spot' || draft.kind === 'walk' ? draft.fromKey : draft.lineKey;
  const carN = Number(car);
  const doorN = Number(door);
  const minutesN = Number(minutes);
  const spotOk = inRange(carN, RULES.car) && inRange(doorN, RULES.door);
  const valid =
    draft.kind === 'spot'
      ? spotOk
      : draft.kind === 'exit'
        ? spotOk && EXIT_RE.test(exit.trim())
        : draft.kind === 'walk'
          ? inRange(minutesN, RULES.minutes)
          : draft.kind === 'other'
        ? message.trim().length > 0
        : true;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || !token || state.sending) return;
    let payload: ReportPayload;
    if (draft.kind === 'spot') {
      const from = split(draft.fromKey);
      const to = split(draft.toKey);
      payload = {
        kind: 'spot',
        region: from.region,
        line: from.line,
        station: draft.station,
        terminus,
        toRegion: to.region,
        toLine: to.line,
        toNextStation: toNext,
        car: carN,
        door: doorN,
      };
    } else if (draft.kind === 'exit') {
      payload = { kind: 'exit', ...split(draft.lineKey), station: draft.station, terminus, exit: exit.trim(), car: carN, door: doorN };
    } else if (draft.kind === 'walk') {
      const to = split(draft.toKey);
      payload = { kind: 'walk', ...split(draft.fromKey), station: draft.station, toRegion: to.region, toLine: to.line, minutes: minutesN };
    } else if (draft.kind === 'status') {
      const { region, line } = split(draft.lineKey);
      payload = {
        kind: 'status',
        region,
        line,
        station: draft.station,
        ...(draft.closed !== undefined ? { closed: !opened } : {}),
        ...(draft.cut !== undefined ? { cut: !runs } : {}),
      };
    } else {
      const lk = draft.lineKey ? split(draft.lineKey) : { region: '', line: '' };
      payload = { kind: 'other', region: lk.region, line: lk.line, station: draft.station ?? '' };
    }
    if (message.trim()) payload.message = message.trim();
    setState({ sending: true });
    try {
      const done = await postReport({ ...payload, turnstileToken: token });
      setState({ done });
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : String(err) });
      setToken('');
    }
  };

  const select = (label: string, choices: Choice[], value: string, set: (v: string) => void) =>
    choices.length > 1 ? (
      <label className="field">
        <span>{label}</span>
        <select value={value} onChange={(e) => set(e.target.value)}>
          {choices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  return (
    <dialog ref={ref} className="report" onClose={onClose} aria-labelledby="report-title">
      <form method="dialog" className="report-form" onSubmit={submit}>
        <header className="report-head">
          <h2 id="report-title">제보하기</h2>
          <button type="button" className="x plain" onClick={() => ref.current?.close()} aria-label="닫기">
            ×
          </button>
        </header>

        {state.done ? (
          <div className="report-done">
            <p>
              {state.done.dryRun ? '시험 모드라 접수 내용만 확인했어요.' : '제보가 접수됐어요. 검토한 뒤 반영할게요.'}
            </p>
            {state.done.url && (
              <p>
                <a href={state.done.url} target="_blank" rel="noreferrer">
                  접수 내용 보기 (#{state.done.number})
                </a>
              </p>
            )}
            <button type="button" className="primary" onClick={() => ref.current?.close()}>
              닫기
            </button>
          </div>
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

            {draft.kind === 'walk' && (
              <>
                <label className="field">
                  <span>걸어서 걸린 시간 (분)</span>
                  <input type="number" inputMode="numeric" min={RULES.minutes.min} max={RULES.minutes.max} value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
                </label>
                <p className="hint">내린 승강장에서 갈아탈 승강장까지, 보통 걸음으로 걸린 시간을 적어 주세요.</p>
              </>
            )}

            {(draft.kind === 'spot' || draft.kind === 'exit') && (
              <>
                {select('타는 열차', draft.terminus, terminus, setTerminus)}
                {draft.kind === 'spot' && select('갈아탄 뒤 방향', draft.toNext, toNext, setToNext)}
                {draft.kind === 'exit' && (
                  <label className="field">
                    <span>출구 번호</span>
                    <input inputMode="text" maxLength={RULES.exit.maxLength} placeholder="3 또는 3-1" pattern={RULES.exit.pattern} value={exit} onChange={(e) => setExit(e.target.value)} required />
                  </label>
                )}
                <div className="field-row">
                  <label className="field">
                    <span>칸</span>
                    <input type="number" inputMode="numeric" min={RULES.car.min} max={RULES.car.max} value={car} onChange={(e) => setCar(e.target.value)} required />
                  </label>
                  <label className="field">
                    <span>문</span>
                    <input type="number" inputMode="numeric" min={RULES.door.min} max={RULES.door.max} value={door} onChange={(e) => setDoor(e.target.value)} required />
                  </label>
                </div>
                <p className="hint">타는 방향 기준 맨 앞 칸이 1번째 칸, 각 칸의 문은 앞쪽부터 1번이에요.</p>
              </>
            )}

            {draft.kind === 'status' && (
              <fieldset className="field">
                <legend>지금 상태</legend>
                {draft.closed !== undefined && (
                  <label className="check">
                    <input type="checkbox" checked={opened} onChange={(e) => setOpened(e.target.checked)} /> 이 역에 열차가 서요
                  </label>
                )}
                {draft.cut !== undefined && (
                  <label className="check">
                    <input type="checkbox" checked={runs} onChange={(e) => setRuns(e.target.checked)} /> 다음 역까지 열차가 다녀요
                  </label>
                )}
              </fieldset>
            )}

            <label className="field">
              <span>{draft.kind === 'other' ? '내용' : '덧붙일 말 (선택)'}</span>
              <textarea rows={3} maxLength={RULES.messageMax} value={message} onChange={(e) => setMessage(e.target.value)} required={draft.kind === 'other'} />
            </label>

            <div ref={widgetRef} className="captcha" />
            {captchaError && <p className="error">사람 확인을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>}
            {state.error && <p className="error">{state.error}</p>}
            <p className="hint">제보 내용은 공개 GitHub 이슈로 올라가요. 이름·연락처 같은 개인정보는 적지 마세요.</p>

            <button type="submit" className="primary" disabled={!valid || !token || state.sending}>
              {state.sending ? '보내는 중…' : '보내기'}
            </button>
          </>
        )}
      </form>
    </dialog>
  );
}
