import type { CSSProperties } from 'react';

export const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** 차례로 나타나는 애니메이션의 순번. max 번째부터는 같이 나온다 */
export const stagger = (i: number, max: number) => ({ '--i': Math.min(i, max) }) as CSSProperties;

/** el 이 scroller 안에서 위에서 offset 만큼 떨어지도록 스크롤 (움직임 줄이기 설정이면 바로) */
export function scrollWithin(scroller: HTMLElement, el: HTMLElement, offset: number) {
  scroller.scrollTo({ top: Math.max(0, el.offsetTop - offset), behavior: reduceMotion() ? 'auto' : 'smooth' });
}
