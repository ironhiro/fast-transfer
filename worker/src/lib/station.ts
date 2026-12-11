/** 역명 대조용: 괄호, 끝의 '역', 공백·마침표 제거 (웹 src/lib/keys.ts, scripts 와 같은 규칙) */
export function stationKey(name: string): string {
  let n = name.replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  if (n.length > 2 && n.endsWith('역')) n = n.slice(0, -1);
  return n;
}
