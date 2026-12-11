import { HANGUL_COUNT, HANGUL_FIRST, JONG_COUNT, JONG_RIEUL } from '../constants/hangul';

/** 조사 '(으)로': '지선' → '지선으로', '본선(순환)' → '본선(순환)으로'. 받침이 없거나 ㄹ 받침이면 '로' */
export function withRo(word: string): string {
  const last = word.replace(/[^가-힣]+$/, '').slice(-1);
  const code = last ? last.charCodeAt(0) - HANGUL_FIRST : -1;
  const jong = code >= 0 && code < HANGUL_COUNT ? code % JONG_COUNT : 0;
  return word + (jong === 0 || jong === JONG_RIEUL ? '로' : '으로');
}
