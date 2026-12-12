/** 검사를 마친 제보 → 이슈 제목·본문 */
import type { Report } from '@shared/report';
import { specOf } from './kinds';

export interface Issue {
  title: string;
  body: string;
}

/** 이슈 본문에 사용자 글을 넣을 때: @멘션·#참조가 알림을 보내지 않도록 (보이지 않는 U+200B 를 끼움) */
const quiet = (s: string) => s.replace(/@/g, '@​').replace(/#(\d)/g, '#​$1');
const cell = (s: string) => quiet(s).replace(/\|/g, '\\|');

/** 본문 끝의 JSON 블록은 scripts/apply-report.mjs 가 읽는다 */
export function issueFor(rep: Report): Issue {
  const spec = specOf(rep.kind);
  const where = [rep.line, rep.station].filter(Boolean).join(' ') || '노선 전체';
  const rows = [
    ['종류', spec.label],
    ['노선', rep.region && rep.line ? `${rep.line} (${rep.region})` : rep.line],
    ['역', rep.station],
    ...spec.rows(rep),
  ];
  const { message, ...fix } = rep;
  const lines = [
    '사이트 제보하기로 접수된 내용입니다.',
    '',
    '| 항목 | 내용 |',
    '| --- | --- |',
    ...rows.filter(([, v]) => v !== '').map(([k, v]) => `| ${k} | ${cell(v)} |`),
    ...(message ? ['', '> ' + quiet(message).replace(/\n/g, '\n> ')] : []),
    '',
    '---',
    spec.freeform
      ? '자동으로 반영할 수 없는 제보입니다. 확인 후 직접 고쳐 주세요.'
      : '검토 후 아래 블록을 필요하면 고치고 `승인` 라벨을 붙이면 반영 PR 이 만들어집니다.',
    '',
    '```json',
    JSON.stringify(fix, null, 2),
    '```',
  ];
  return { title: `[제보] ${where} · ${spec.label}`, body: lines.join('\n') };
}
