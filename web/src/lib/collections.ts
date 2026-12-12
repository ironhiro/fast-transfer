/** m 에서 꺼내고, 없으면 make() 로 만들어 넣는다 */
export function getOrMake<K, V>(m: Map<K, V>, key: K, make: () => V): V {
  if (!m.has(key)) m.set(key, make());
  return m.get(key)!;
}

export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) getOrMake(m, key(x), () => []).push(x);
  return m;
}

/** 같은 값끼리 센 개수 */
export const countBy = (xs: string[]) => new Map([...groupBy(xs, (x) => x)].map(([k, same]) => [k, same.length]));

/** 가나다순 */
export const ko = (a: string, b: string) => a.localeCompare(b, 'ko');
/** 가나다순, 숫자는 크기 순 */
export const koNumeric = (a: string, b: string) => a.localeCompare(b, 'ko', { numeric: true });
/** 가나다순, 빈 문자열은 맨 뒤 */
export const emptyLast = (a: string, b: string) => (!a ? 1 : !b ? -1 : ko(a, b));
