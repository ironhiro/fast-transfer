/** 환경값으로 제보 처리기에 넣을 구현을 고른다. 필요한 값이 없으면 null */
import type { ReportEnv } from '../env';
import type { IssueTracker, ReportServices } from '../reports/ports';
import { dryRunIssues, githubIssues } from './issueTrackers';
import { turnstileCheck } from './turnstile';

function issueTracker(env: ReportEnv): IssueTracker | null {
  if (!env.GITHUB_REPO) return null;
  if (env.REPORT_DRY_RUN === '1') return dryRunIssues;
  return env.GITHUB_TOKEN ? githubIssues(env.GITHUB_REPO, env.GITHUB_TOKEN) : null;
}

export function reportServices(env: ReportEnv): ReportServices | null {
  const submit = issueTracker(env);
  if (!submit || !env.TURNSTILE_SECRET) return null;
  const limiter = env.REPORT_LIMITER;
  return {
    submit,
    isHuman: turnstileCheck(env.TURNSTILE_SECRET),
    allow: async (ip) => !limiter || (await limiter.limit({ key: ip || 'unknown' })).success,
  };
}
