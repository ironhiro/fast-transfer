/**
 * POST /reports — 사이트 제보를 받아 GitHub 이슈로 올린다.
 *
 * - 허용한 사이트(ALLOWED_ORIGINS)에서 온 요청만, IP당 분당 횟수 제한(REPORT_LIMITER), Turnstile 확인
 * - 이슈 본문 끝에 정해진 모양의 JSON 블록을 넣는다. 검토자가 고친 뒤 '승인' 라벨을 붙이면
 *   .github/workflows/apply-report.yml 이 그 블록으로 web/src/data/fixes.json 을 고치는 PR 을 만든다
 * - 연락처 등 개인정보는 받지 않는다. 저장소가 공개라 제보 내용도 공개된다
 */
import rulesData from '../../web/src/data/report-rules.json';
import { LOG_SNIPPET, json } from './http';
import type { Env } from './index';

export type ReportKind = 'spot' | 'exit' | 'walk' | 'status' | 'other';

export interface Report {
  kind: ReportKind;
  region: string;
  line: string;
  station: string;
  // spot
  terminus?: string;
  toRegion?: string;
  toLine?: string;
  toNextStation?: string;
  car?: number;
  door?: number;
  // exit (빠른하차): 출구 번호. terminus, car, door 도 씀
  exit?: string;
  // walk (환승 시간): 걸어서 걸리는 분. toRegion, toLine 도 씀
  minutes?: number;
  // status
  closed?: boolean;
  cut?: boolean;
  message?: string;
}

/** 칸·문·분 범위, 글자 수, 출구 형식 (웹 양식·scripts/apply-report.mjs 와 같은 규칙) */
const RULES = rulesData;
const EXIT_RE = new RegExp(RULES.exit.pattern);
/** 요청 본문 최대 길이. 가장 긴 설명(messageMax)에 토큰과 다른 칸을 더해도 넉넉하게 */
const MAX_BODY = 8 * 1024;
/** Turnstile 응답 토큰 최대 길이 (문서상 2048자) */
const MAX_TOKEN = 2048;
const GITHUB_API_VERSION = '2022-11-28';
const REPORT_LABEL = '제보';
const KIND_LABEL: Record<ReportKind, string> = { spot: '환승 자리', exit: '빠른하차', walk: '환승 시간', status: '개통 상태', other: '기타' };

class BadRequest extends Error {}

/** 짧은 이름 칸: 길이 제한, 제어 문자·백틱 금지 (이슈 본문 코드 블록을 깨지 않도록) */
function name(v: unknown, field: string, required: boolean, max = RULES.nameMax): string {
  if (v === undefined || v === null || v === '') {
    if (required) throw new BadRequest(`${field} 이(가) 필요합니다`);
    return '';
  }
  if (typeof v !== 'string') throw new BadRequest(`${field} 형식이 잘못됐습니다`);
  const s = v.trim();
  if (s.length > max || /[\u0000-\u001f`]/.test(s)) throw new BadRequest(`${field} 형식이 잘못됐습니다`);
  return s;
}

function int(v: unknown, field: string, { min, max }: { min: number; max: number }): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new BadRequest(`${field} 은(는) ${min}~${max} 사이 숫자여야 합니다`);
  return v;
}

export function validateReport(raw: unknown): Report {
  if (!raw || typeof raw !== 'object') throw new BadRequest('형식이 잘못됐습니다');
  const r = raw as Record<string, unknown>;
  const kind = r.kind;
  if (kind !== 'spot' && kind !== 'exit' && kind !== 'walk' && kind !== 'status' && kind !== 'other') throw new BadRequest('제보 종류가 잘못됐습니다');
  const message = name(r.message, '설명', kind === 'other', RULES.messageMax).replace(/\r\n/g, '\n');
  const base = {
    kind,
    region: name(r.region, '권역', kind !== 'other'),
    line: name(r.line, '노선', kind !== 'other'),
    station: name(r.station, '역', kind !== 'other'),
    ...(message ? { message } : {}),
  } as Report;
  if (kind === 'spot') {
    return {
      ...base,
      terminus: name(r.terminus, '방면', false),
      toRegion: name(r.toRegion, '갈아탈 권역', true),
      toLine: name(r.toLine, '갈아탈 노선', true),
      toNextStation: name(r.toNextStation, '갈아탄 뒤 다음 역', false),
      car: int(r.car, '칸', RULES.car),
      door: int(r.door, '문', RULES.door),
    };
  }
  if (kind === 'exit') {
    const exit = name(r.exit, '출구', true, RULES.exit.maxLength);
    if (!EXIT_RE.test(exit)) throw new BadRequest('출구는 3 또는 3-1 처럼 적어 주세요');
    return {
      ...base,
      terminus: name(r.terminus, '방면', true),
      exit,
      car: int(r.car, '칸', RULES.car),
      door: int(r.door, '문', RULES.door),
    };
  }
  if (kind === 'walk') {
    return {
      ...base,
      toRegion: name(r.toRegion, '갈아탈 권역', true),
      toLine: name(r.toLine, '갈아탈 노선', true),
      minutes: int(r.minutes, '걸린 시간(분)', RULES.minutes),
    };
  }
  if (kind === 'status') {
    const closed = r.closed;
    const cut = r.cut;
    if (closed !== undefined && typeof closed !== 'boolean') throw new BadRequest('개통 상태 형식이 잘못됐습니다');
    if (cut !== undefined && typeof cut !== 'boolean') throw new BadRequest('운행 상태 형식이 잘못됐습니다');
    if (closed === undefined && cut === undefined) throw new BadRequest('바뀐 상태를 골라 주세요');
    return { ...base, ...(closed !== undefined ? { closed } : {}), ...(cut !== undefined ? { cut } : {}) };
  }
  return base;
}

/** 이슈 본문에 사용자 글을 넣을 때: @멘션·#참조가 알림을 보내지 않도록 */
const quiet = (s: string) => s.replace(/@/g, '@​').replace(/#(\d)/g, '#​$1');

export function issueFor(rep: Report): { title: string; body: string } {
  const where = [rep.line, rep.station].filter(Boolean).join(' ') || '노선 전체';
  const title = `[제보] ${where} · ${KIND_LABEL[rep.kind]}`;
  const lines: string[] = ['사이트 제보하기로 접수된 내용입니다.', ''];
  const row = (k: string, v: string | number | boolean | undefined) => {
    if (v === undefined || v === '') return;
    lines.push(`| ${k} | ${quiet(String(v)).replace(/\|/g, '\\|')} |`);
  };
  lines.push('| 항목 | 내용 |', '| --- | --- |');
  row('종류', KIND_LABEL[rep.kind]);
  row('노선', rep.region && rep.line ? `${rep.line} (${rep.region})` : rep.line);
  row('역', rep.station);
  if (rep.kind === 'spot') {
    row('타는 열차', rep.terminus ? `${rep.terminus} 방면` : '방면 정보 없음');
    row('갈아탈 노선', `${rep.toLine} (${rep.toRegion})`);
    row('갈아탄 뒤 다음 역', rep.toNextStation || '없음');
    row('제보한 자리', `${rep.car}-${rep.door} (${rep.car}번째 칸 ${rep.door}번 문)`);
  }
  if (rep.kind === 'exit') {
    row('타는 열차', `${rep.terminus} 방면`);
    row('출구', `${rep.exit}번`);
    row('제보한 자리', `${rep.car}-${rep.door} (${rep.car}번째 칸 ${rep.door}번 문)`);
  }
  if (rep.kind === 'walk') {
    row('갈아탈 노선', `${rep.toLine} (${rep.toRegion})`);
    row('걸어서', `${rep.minutes}분`);
  }
  if (rep.kind === 'status') {
    if (rep.closed !== undefined) row('역 상태', rep.closed ? '미개통' : '개통 (열차가 섬)');
    if (rep.cut !== undefined) row('다음 역까지', rep.cut ? '운행 안 함' : '운행함');
  }
  if (rep.message) lines.push('', '> ' + quiet(rep.message).replace(/\n/g, '\n> '));
  const { message: _m, ...fix } = rep;
  lines.push(
    '',
    '---',
    rep.kind === 'other'
      ? '자동으로 반영할 수 없는 제보입니다. 확인 후 직접 고쳐 주세요.'
      : '검토 후 아래 블록을 필요하면 고치고 `승인` 라벨을 붙이면 반영 PR 이 만들어집니다.',
    '',
    '```json',
    JSON.stringify(fix, null, 2),
    '```',
  );
  return { title, body: lines.join('\n') };
}

async function verifyTurnstile(token: string, ip: string, secret: string): Promise<boolean> {
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  if (!res.ok) return false;
  const body = (await res.json()) as { success?: boolean };
  return body.success === true;
}

export async function handleReport(req: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  const dryRun = env.REPORT_DRY_RUN === '1';
  if (!env.TURNSTILE_SECRET || !env.GITHUB_REPO || (!env.GITHUB_TOKEN && !dryRun)) {
    return json({ error: '제보 기능이 아직 준비되지 않았습니다' }, 503, cors);
  }
  // CORS 는 응답만 막으므로, 허용하지 않은 사이트의 요청은 여기서 거절
  if (!cors['Access-Control-Allow-Origin']) return json({ error: 'forbidden' }, 403, cors);

  const ip = req.headers.get('CF-Connecting-IP') ?? '';
  if (env.REPORT_LIMITER) {
    const { success } = await env.REPORT_LIMITER.limit({ key: ip || 'unknown' });
    if (!success) return json({ error: '잠시 뒤 다시 보내 주세요' }, 429, cors);
  }

  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: '내용이 너무 깁니다' }, 413, cors);

  let rep: Report;
  let token: unknown;
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    token = raw.turnstileToken;
    rep = validateReport(raw);
  } catch (e) {
    const msg = e instanceof BadRequest ? e.message : '형식이 잘못됐습니다';
    return json({ error: msg }, 400, cors);
  }
  if (typeof token !== 'string' || !token || token.length > MAX_TOKEN) return json({ error: '사람 확인이 필요합니다' }, 400, cors);
  if (!(await verifyTurnstile(token, ip, env.TURNSTILE_SECRET))) return json({ error: '사람 확인에 실패했습니다. 다시 시도해 주세요' }, 400, cors);

  const issue = issueFor(rep);
  if (dryRun) return json({ ok: true, dryRun: true, ...issue }, 200, cors);

  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': GITHUB_API_VERSION,
      'User-Agent': 'fast-transfer-report',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...issue, labels: [REPORT_LABEL] }),
  });
  if (!res.ok) {
    // 토큰이 응답에 섞일 일은 없지만 본문은 로그에만
    console.error(`github ${res.status}: ${(await res.text()).slice(0, LOG_SNIPPET)}`);
    return json({ error: '접수하지 못했습니다. 잠시 뒤 다시 시도해 주세요' }, 502, cors);
  }
  const created = (await res.json()) as { number: number; html_url: string };
  return json({ ok: true, number: created.number, url: created.html_url }, 201, cors);
}
