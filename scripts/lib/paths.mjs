/** 스크립트가 읽고 쓰는 파일 경로 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** Worker·웹·스크립트가 함께 쓰는 규칙·데이터 */
export const SHARED = resolve(ROOT, 'shared');
export const LINES_JSON = resolve(SHARED, 'data/lines.json');
export const WALKS_JSON = resolve(SHARED, 'data/walks.json');
export const FIXES_JSON = resolve(SHARED, 'data/fixes.json');
export const REPORT_RULES_JSON = resolve(SHARED, 'report-rules.json');
export const REGIONS_JSON = resolve(SHARED, 'regions.json');
/** 로컬 인증키 (git 에 올리지 않음) */
export const DEV_VARS = resolve(ROOT, 'worker/.dev.vars');
/** apply-report.mjs 결과. 워크플로가 PR 본문·이슈 댓글로 쓴다 (git 에 올리지 않음) */
export const REPORT_RESULT_MD = resolve(ROOT, 'report-result.md');

export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** 저장소 기준 경로 (로그용) */
export const rel = (path) => path.slice(ROOT.length + 1).replace(/\\/g, '/');
