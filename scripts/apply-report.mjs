#!/usr/bin/env node
/**
 * 승인된 제보 이슈를 web/src/data/fixes.json 에 반영한다. (.github/workflows/apply-report.yml 이 실행)
 *
 *   ISSUE_NUMBER=12 ISSUE_BODY="$(...)" node scripts/apply-report.mjs
 *
 * - 이슈 본문의 마지막 ```json 블록을 읽는다 (검토자가 고쳤으면 고친 내용)
 * - 노선·역이 노선도(web/src/data/lines.json)에 있는지, 칸·문 범위가 맞는지 확인
 * - 종류: spot(환승 자리), exit(빠른하차), walk(환승 시간), status(개통 상태)
 * - 같은 대상(노선·역·방면·갈아탈 노선·다음 역 등)의 이전 보정은 새 것으로 바꿈
 * - 실패하면 이유를 report-result.md 에 쓰고 exit 1 (워크플로가 이슈 댓글로 남김)
 *
 * 이슈 본문은 누구나 쓸 수 있는 입력이므로 셸에 넣지 않고 환경변수로만 받는다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXES = resolve(ROOT, 'web/src/data/fixes.json');
const LINES = resolve(ROOT, 'web/src/data/lines.json');
const RESULT = resolve(ROOT, 'report-result.md');
/** 칸·문·분 범위, 글자 수, 출구 형식 (Worker·웹 양식과 같은 규칙) */
const RULES = JSON.parse(readFileSync(resolve(ROOT, 'web/src/data/report-rules.json'), 'utf8'));
const EXIT_RE = new RegExp(RULES.exit.pattern);

const stationKey = (n) => {
  let s = String(n).replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  if (s.length > 2 && s.endsWith('역')) s = s.slice(0, -1);
  return s;
};

function fail(msg) {
  writeFileSync(RESULT, `제보를 자동으로 반영하지 못했습니다.\n\n- ${msg}\n\n본문의 JSON 블록을 고친 뒤 \`승인\` 라벨을 떼었다가 다시 붙이면 다시 시도합니다.\n`);
  console.error(msg);
  process.exit(1);
}

const issue = Number(process.env.ISSUE_NUMBER);
const body = process.env.ISSUE_BODY ?? '';
if (!Number.isInteger(issue) || issue <= 0) fail('이슈 번호를 알 수 없습니다');

const blocks = [...body.matchAll(/```json\s*\n([\s\S]*?)\n```/g)];
if (!blocks.length) fail('본문에 ```json 블록이 없습니다');
let rep;
try {
  rep = JSON.parse(blocks[blocks.length - 1][1]);
} catch (e) {
  fail(`JSON 을 읽지 못했습니다: ${e.message}`);
}

const lines = JSON.parse(readFileSync(LINES, 'utf8')).lines;
const str = (v, field, required = true) => {
  if (v === undefined || v === null || v === '') {
    if (required) fail(`${field} 이(가) 비어 있습니다`);
    return '';
  }
  if (typeof v !== 'string' || v.length > RULES.nameMax || /[\u0000-\u001f`]/.test(v)) fail(`${field} 형식이 잘못됐습니다`);
  return v.trim();
};
const line = (region, name, field) => {
  const d = lines[`${region}\t${name}`];
  if (!d) fail(`${field} '${name} (${region})' 이(가) 노선도에 없습니다`);
  return d;
};
/** 노선도에 있는 역 이름 그대로 (괄호 등 표기를 노선도에 맞춤) */
const onLine = (d, st, field) => {
  const found = d.runs.flatMap((r) => r.stations).find((s) => stationKey(s) === stationKey(st));
  if (!found) fail(`${field} '${st}' 이(가) 노선도에 없습니다`);
  return found;
};

const int = (v, field, { min, max }) => {
  if (!Number.isInteger(v) || v < min || v > max) fail(`${field} 은(는) ${min}~${max} 사이 정수여야 합니다`);
  return v;
};

let fix;
if (rep?.kind === 'spot') {
  const region = str(rep.region, '권역');
  const lineName = str(rep.line, '노선');
  const toRegion = str(rep.toRegion, '갈아탈 권역');
  const toLine = str(rep.toLine, '갈아탈 노선');
  const from = line(region, lineName, '노선');
  const to = line(toRegion, toLine, '갈아탈 노선');
  const station = onLine(from, str(rep.station, '역'), '역');
  onLine(to, station, '갈아탈 노선의 역');
  const terminus = str(rep.terminus, '방면', false);
  const toNextStation = str(rep.toNextStation, '갈아탄 뒤 다음 역', false);
  if (terminus) onLine(from, terminus, '방면');
  if (toNextStation) onLine(to, toNextStation, '갈아탄 뒤 다음 역');
  fix = {
    kind: 'spot',
    region,
    line: lineName,
    station,
    terminus,
    toRegion,
    toLine,
    toNextStation,
    car: int(rep.car, '칸', RULES.car),
    door: int(rep.door, '문', RULES.door),
  };
} else if (rep?.kind === 'exit') {
  const region = str(rep.region, '권역');
  const lineName = str(rep.line, '노선');
  const from = line(region, lineName, '노선');
  const station = onLine(from, str(rep.station, '역'), '역');
  const terminus = onLine(from, str(rep.terminus, '방면'), '방면');
  const exit = str(rep.exit, '출구');
  if (!EXIT_RE.test(exit)) fail('출구는 "3" 또는 "3-1" 모양이어야 합니다');
  fix = { kind: 'exit', region, line: lineName, station, terminus, exit, car: int(rep.car, '칸', RULES.car), door: int(rep.door, '문', RULES.door) };
} else if (rep?.kind === 'walk') {
  const region = str(rep.region, '권역');
  const lineName = str(rep.line, '노선');
  const toRegion = str(rep.toRegion, '갈아탈 권역');
  const toLine = str(rep.toLine, '갈아탈 노선');
  const station = onLine(line(region, lineName, '노선'), str(rep.station, '역'), '역');
  onLine(line(toRegion, toLine, '갈아탈 노선'), station, '갈아탈 노선의 역');
  fix = { kind: 'walk', region, line: lineName, station, toRegion, toLine, minutes: int(rep.minutes, '걸린 시간(분)', RULES.minutes) };
} else if (rep?.kind === 'status') {
  const region = str(rep.region, '권역');
  const lineName = str(rep.line, '노선');
  const station = onLine(line(region, lineName, '노선'), str(rep.station, '역'), '역');
  if (rep.closed !== undefined && typeof rep.closed !== 'boolean') fail('closed 는 true/false 여야 합니다');
  if (rep.cut !== undefined && typeof rep.cut !== 'boolean') fail('cut 은 true/false 여야 합니다');
  if (rep.closed === undefined && rep.cut === undefined) fail('closed 나 cut 중 하나는 있어야 합니다');
  fix = {
    kind: 'status',
    region,
    line: lineName,
    station,
    ...(rep.closed !== undefined ? { closed: rep.closed } : {}),
    ...(rep.cut !== undefined ? { cut: rep.cut } : {}),
  };
} else if (rep?.kind === 'other') {
  fail("'기타' 제보는 자동으로 반영할 수 없습니다. 직접 고쳐 주세요");
} else {
  fail('kind 는 spot, exit, walk, status 중 하나여야 합니다');
}

// 같은 대상의 이전 보정은 바꿈
const target = (f) => {
  const base = [f.kind, f.region, f.line, stationKey(f.station)];
  if (f.kind === 'spot') base.push(stationKey(f.terminus), f.toRegion, f.toLine, stationKey(f.toNextStation));
  if (f.kind === 'exit') base.push(stationKey(f.terminus), f.exit);
  if (f.kind === 'walk') base.push(f.toRegion, f.toLine);
  return base.join('|');
};
const data = JSON.parse(readFileSync(FIXES, 'utf8'));
const replaced = data.fixes.filter((f) => target(f) === target(fix)).map((f) => f.issue);
data.fixes = data.fixes.filter((f) => target(f) !== target(fix));
data.fixes.push({ ...fix, issue });
writeFileSync(FIXES, JSON.stringify(data, null, 1) + '\n');

const what =
  fix.kind === 'exit'
    ? `${fix.line} ${fix.station} (${fix.terminus} 방면) ${fix.exit}번 출구: ${fix.car}-${fix.door}`
    : fix.kind === 'walk'
    ? `${fix.line} ${fix.station} → ${fix.toLine} 환승: 걸어서 ${fix.minutes}분`
    : fix.kind === 'spot'
    ? `${fix.line} ${fix.station} (${fix.terminus || '방면 없음'}) → ${fix.toLine} ${fix.toNextStation || ''}: ${fix.car}-${fix.door}`
    : `${fix.line} ${fix.station}: ${[fix.closed !== undefined && (fix.closed ? '미개통' : '개통'), fix.cut !== undefined && (fix.cut ? '다음 역 운행 안 함' : '다음 역 운행')].filter(Boolean).join(', ')}`;
writeFileSync(
  RESULT,
  `제보 #${issue} 를 반영합니다.\n\n- ${what}\n${replaced.length ? `- 이전 보정 ${replaced.map((n) => `#${n}`).join(', ')} 을(를) 대체\n` : ''}`,
);
console.log(what);
