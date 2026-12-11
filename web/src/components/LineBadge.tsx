/**
 * 노선 기호: 숫자 노선은 노선 색 원 안에 굵은 숫자, 이름 노선은 같은 색의 둥근 막대에 줄임 이름.
 * 장식 없이 단색으로만 그린다.
 */
import { BADGE_SHORT } from '../constants/lines';
import { lineVars } from '../lib/colors';
import { splitKey } from '../lib/keys';

export function badgeText(line: string): { text: string; round: boolean } {
  const m = line.match(/^(\d)호선$/);
  if (m) return { text: m[1], round: true };
  return { text: BADGE_SHORT[line] ?? line.replace(/선$/, ''), round: false };
}

export function LineBadge({ lineKey, size = 'md', label }: { lineKey: string; size?: 'sm' | 'md'; label?: string }) {
  const { line } = splitKey(lineKey);
  const { text, round } = badgeText(line);
  return (
    <span
      className={`badge ${round ? 'round' : 'pill'} ${size}`}
      style={lineVars(lineKey)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {text}
    </span>
  );
}
