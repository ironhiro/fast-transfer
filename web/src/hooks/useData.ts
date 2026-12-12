import { useEffect, useState } from 'react';

interface DataState<T> {
  /** 불러오는 동안·실패하면 없음 */
  data?: T;
  /** 실패했을 때 사람이 읽을 문구 */
  error?: string;
}

/** 비동기 데이터를 불러오는 동안·실패했을 때의 상태까지. load 가 null 이면 부르지 않는다 */
export function useData<T>(load: (() => Promise<T>) | null, deps: unknown[]): DataState<T> {
  const [state, setState] = useState<DataState<T>>({});
  useEffect(() => {
    if (!load) return;
    let alive = true;
    setState({});
    load().then(
      (data) => alive && setState({ data }),
      (e) => alive && setState({ error: String(e.message ?? e) }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
