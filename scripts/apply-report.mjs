#!/usr/bin/env node
/**
 * 승인된 제보 이슈를 shared/data/fixes.json 에 반영한다. (.github/workflows/apply-report.yml 이 실행)
 *
 *   ISSUE_NUMBER=12 ISSUE_BODY="$(...)" node scripts/apply-report.mjs
 *
 * - 이슈 본문의 마지막 ```json 블록을 읽는다 (검토자가 고쳤으면 고친 내용)
 * - 노선·역이 노선도(shared/data/lines.json)에 있는지, 칸·문 범위가 맞는지 확인
 * - 종류별 규칙은 lib/report-kinds.mjs
 * - 같은 대상(노선·역·방면·갈아탈 노선·다음 역 등)의 이전 보정은 새 것으로 바꿈
 * - 실패하면 이유를 report-result.md 에 쓰고 exit 1 (워크플로가 이슈 댓글로 남김)
 *
 * 이슈 본문은 누구나 쓸 수 있는 입력이므로 셸에 넣지 않고 환경변수로만 받는다.
 */
import { writeFileSync } from 'node:fs';
import { FIXES_JSON, LINES_JSON, REPORT_RESULT_MD, REPORT_RULES_JSON, readJson } from './lib/paths.mjs';
import { describeFix, fixTarget, readFix } from './lib/report-kinds.mjs';
import { ReportError, reportReader } from './lib/report-reader.mjs';

/** 이슈 본문의 마지막 ```json 블록 */
function reportIn(body) {
  const blocks = [...body.matchAll(/```json\s*\n([\s\S]*?)\n```/g)];
  if (!blocks.length) throw new ReportError('본문에 ```json 블록이 없습니다');
  let rep;
  try {
    rep = JSON.parse(blocks[blocks.length - 1][1]);
  } catch (e) {
    throw new ReportError(`JSON 을 읽지 못했습니다: ${e.message}`);
  }
  return rep ?? {};
}

/** 보정을 저장하고, 같은 대상이라 대체된 보정의 이슈 번호를 돌려준다 */
function saveFix(fix, issue) {
  const data = readJson(FIXES_JSON);
  const same = (f) => fixTarget(f) === fixTarget(fix);
  const replaced = data.fixes.filter(same).map((f) => f.issue);
  data.fixes = [...data.fixes.filter((f) => !same(f)), { ...fix, issue }];
  writeFileSync(FIXES_JSON, JSON.stringify(data, null, 1) + '\n');
  return replaced;
}

try {
  const issue = Number(process.env.ISSUE_NUMBER);
  if (!Number.isInteger(issue) || issue <= 0) throw new ReportError('이슈 번호를 알 수 없습니다');
  const rep = reportIn(process.env.ISSUE_BODY ?? '');
  // 칸·문·분 범위, 글자 수, 출구 형식은 Worker·웹 양식과 같은 shared/report-rules.json
  const rules = readJson(REPORT_RULES_JSON);
  const fix = readFix(rep.kind, reportReader(rep, readJson(LINES_JSON).lines, rules), rules);
  const replaced = saveFix(fix, issue);
  const what = describeFix(fix);
  writeFileSync(
    REPORT_RESULT_MD,
    `제보 #${issue} 를 반영합니다.\n\n- ${what}\n${replaced.length ? `- 이전 보정 ${replaced.map((n) => `#${n}`).join(', ')} 을(를) 대체\n` : ''}`,
  );
  console.log(what);
} catch (e) {
  if (!(e instanceof ReportError)) throw e;
  writeFileSync(
    REPORT_RESULT_MD,
    `제보를 자동으로 반영하지 못했습니다.\n\n- ${e.message}\n\n본문의 JSON 블록을 고친 뒤 \`승인\` 라벨을 떼었다가 다시 붙이면 다시 시도합니다.\n`,
  );
  console.error(e.message);
  process.exitCode = 1;
}
