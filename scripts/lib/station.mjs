/** 역명 대조용: 괄호, 끝의 '역', 공백·마침표 제거 (웹 src/lib/keys.ts, Worker 와 같은 규칙) */
export function stationKey(name) {
  let s = String(name).replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  if (s.length > 2 && s.endsWith('역')) s = s.slice(0, -1);
  return s;
}
