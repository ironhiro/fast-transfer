/** 노선 색 */
import type { CSSProperties } from 'react';
import { DARK_TEXT, DARK_TEXT_ABOVE, FALLBACK_COLOR, LIGHT_TEXT, METRO_COLORS, REGION_COLORS } from '../constants/colors';
import { splitKey } from './keys';

export function lineColor(key: string): string {
  const { region, line } = splitKey(key);
  return REGION_COLORS[region]?.[line] ?? METRO_COLORS[line] ?? FALLBACK_COLOR;
}

/** 노선 색 위에 올릴 글자색: 흰색·검정 중 대비가 큰 쪽 */
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  // WCAG 2 상대 휘도 공식 (sRGB 채널 → 선형 → 가중합)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > DARK_TEXT_ABOVE ? DARK_TEXT : LIGHT_TEXT;
}

/** 노선 색을 CSS 변수로: --c 노선 색, --on 그 위 글자색 */
export const lineVars = (key: string, extra?: CSSProperties): CSSProperties => {
  const c = lineColor(key);
  return { '--c': c, '--on': textOn(c), ...extra } as CSSProperties;
};
