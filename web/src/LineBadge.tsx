import type { CSSProperties } from 'react';
import { lineColor, splitKey, textOn } from './lines';

/**
 * 노선 기호: 숫자 노선은 노선 색 원 안에 굵은 숫자, 이름 노선은 같은 색의 둥근 막대에 줄임 이름.
 * 장식 없이 단색으로만 그린다.
 */

/** 이름 노선의 기호 글자 (노선명 → 줄임) */
const SHORT: Record<string, string> = {
  경의중앙: '경의중앙',
  경춘: '경춘',
  수인분당: '수인분당',
  신분당선: '신분당',
  공항철도: '공항',
  경강: '경강',
  우이신설: '우이신설',
  의정부경전철: '의정부',
  용인에버라인: '에버라인',
  인천1호선: '인천1',
  인천2호선: '인천2',
  자기부상: '자기부상',
  서해선: '서해',
  김포골드라인: '김포골드',
  신림선: '신림',
  동해: '동해',
  부산김해경전철: '부산김해',
  대경선: '대경',
};

export function badgeText(line: string): { text: string; round: boolean } {
  const m = line.match(/^(\d)호선$/);
  if (m) return { text: m[1], round: true };
  return { text: SHORT[line] ?? line.replace(/선$/, ''), round: false };
}

export function LineBadge({ lineKey, size = 'md', label }: { lineKey: string; size?: 'sm' | 'md'; label?: string }) {
  const { line } = splitKey(lineKey);
  const { text, round } = badgeText(line);
  const c = lineColor(lineKey);
  return (
    <span
      className={`badge ${round ? 'round' : 'pill'} ${size}`}
      style={{ '--c': c, '--on': textOn(c) } as CSSProperties}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {text}
    </span>
  );
}
