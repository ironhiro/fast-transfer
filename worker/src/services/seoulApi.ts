/** 서울교통공사 공공데이터 호출 (공공데이터포털, SERVICE_KEY 와 같은 키) */
import { NORMAL_CODE, PER_PAGE, SEOUL_API } from '../constants';
import type { DataPortalEnv } from '../env';
import { UpstreamError } from '../lib/errors';
import { fetchPages, logFailure, portalFetch } from './dataPortal';

type Item = Record<string, string | null | undefined>;
interface Body {
  /** 결과가 없으면 items 가 빈 문자열, 한 건이면 item 이 배열이 아니다 */
  response?: { header?: { resultCode?: string }; body?: { totalCount?: number; items?: { item?: Item | Item[] } } };
}

function parse(text: string): Body | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** 원본의 모든 쪽을 받아 행만 모은다 */
export const fetchItems = (env: DataPortalEnv, path: string, params: Record<string, string>, maxPages: number): Promise<Item[]> =>
  fetchPages(maxPages, async (page) => {
    const res = await portalFetch(env, `${SEOUL_API}/${path}`, { ...params, dataType: 'JSON', numOfRows: PER_PAGE, pageNo: page });
    const text = await res.text();
    const parsed = parse(text);
    const { header, body } = parsed?.response ?? {};
    if (!parsed || !res.ok || (header?.resultCode || NORMAL_CODE) !== NORMAL_CODE) {
      logFailure(env, path, res.status, text);
      throw new UpstreamError();
    }
    return { rows: [body?.items?.item ?? []].flat(), total: body?.totalCount ?? 0 };
  });
