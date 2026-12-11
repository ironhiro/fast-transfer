export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return m;
}

/** 가나다순, 빈 문자열은 맨 뒤 */
export const emptyLast = (a: string, b: string) => (!a ? 1 : !b ? -1 : a.localeCompare(b, 'ko'));
