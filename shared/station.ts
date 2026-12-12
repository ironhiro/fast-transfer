/** 역명 대조용: 괄호, 끝의 '역', 공백·마침표 제거. 웹·Worker·스크립트가 같은 규칙을 쓴다 (스크립트는 Node 가 .ts 를 바로 읽음) */
export function stationKey(name: string): string {
  const n = name.replace(/\(.*?\)/g, '').replace(/[\s.·]/g, '');
  return n.length > 2 && n.endsWith('역') ? n.slice(0, -1) : n;
}
