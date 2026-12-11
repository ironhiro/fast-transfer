/** Worker 호출 공통: 제한 시간, 오류 문구, 같은 주소 중복 호출 막기 */
import { API_BASE, REQUEST_TIMEOUT_MS } from '../constants/api';

/** Worker 에 요청하고 JSON 을 돌려준다. 실패하면 사람이 읽을 문구로 던진다 */
export async function request<T>(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<T> {
  // 서버가 응답하지 않을 때 '불러오는 중'에 멈춰 있지 않도록 제한 시간을 둔다
  const ac = new AbortController();
  const onAbort = () => ac.abort();
  signal?.addEventListener('abort', onAbort);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ac.abort();
  }, REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...init, signal: ac.signal });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error ?? `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (timedOut) throw new Error('서버 응답이 없습니다. 잠시 뒤 다시 열어 주세요');
    if (e instanceof TypeError) throw new Error('서버에 연결하지 못했습니다');
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// 같은 역을 여러 칸에서 열어도 한 번만 부른다. 실패하면 다음에 다시
const memo = new Map<string, Promise<unknown>>();

/** GET 결과를 페이지가 떠 있는 동안 기억한다 (Worker 가 하루 캐시하는 데이터용) */
export function requestOnce<T>(path: string): Promise<T> {
  let p = memo.get(path) as Promise<T> | undefined;
  if (!p) {
    p = request<T>(path);
    p.catch(() => memo.delete(path));
    memo.set(path, p);
  }
  return p;
}
