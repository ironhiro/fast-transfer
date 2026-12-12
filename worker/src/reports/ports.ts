/** 제보 처리기가 바깥에 기대하는 것. 실제 구현(GitHub·Turnstile)은 services/ 에 있고 index.ts 에서 이어 준다 */
import type { Issue } from './issue';

/** 사람이 보냈는지 확인 */
export type HumanCheck = (token: string, ip: string) => Promise<boolean>;
/** 이슈를 접수한다. 실패하면 HttpError. dryRun 이면 접수하지 않고 만들 내용만 돌려준 것 */
export type IssueTracker = (issue: Issue) => Promise<{ number: number; url: string } | ({ dryRun: true } & Issue)>;

export interface ReportServices {
  isHuman: HumanCheck;
  submit: IssueTracker;
  /** 이 IP 가 지금 더 보내도 되는지 */
  allow: (ip: string) => Promise<boolean>;
}
