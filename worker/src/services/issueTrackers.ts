/** 제보를 접수하는 곳 */
import { GITHUB_API, GITHUB_API_VERSION, GITHUB_USER_AGENT, LOG_SNIPPET, REPORT_LABEL } from '../constants';
import { HttpError } from '../lib/errors';
import type { IssueTracker } from '../reports/ports';

/** GitHub 저장소의 이슈로 올린다 */
export const githubIssues =
  (repo: string, token: string): IssueTracker =>
  async (issue) => {
    const res = await fetch(`${GITHUB_API}/repos/${repo}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        'User-Agent': GITHUB_USER_AGENT,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...issue, labels: [REPORT_LABEL] }),
    });
    if (!res.ok) {
      // 토큰이 응답에 섞일 일은 없지만 본문은 로그에만
      console.error(`github ${res.status}: ${(await res.text()).slice(0, LOG_SNIPPET)}`);
      throw new HttpError(502, '접수하지 못했습니다. 잠시 뒤 다시 시도해 주세요');
    }
    const created = (await res.json()) as { number: number; html_url: string };
    return { number: created.number, url: created.html_url };
  };

/** 올리지 않고 만들 내용만 돌려준다 (로컬 시험용) */
export const dryRunIssues: IssueTracker = async (issue) => ({ dryRun: true, ...issue });
