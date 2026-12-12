/** GET /schedule?line=2호선&station=강남&day=평일 — 열차시간표(15143847). 그 역의 양방향 열차를 하루 캐시 */
import type { ScheduleResponse } from '@shared/api';
import { stationKey } from '@shared/station';
import { DAY_TYPES, DIAGRAM_TO_API, LOOP_DIRS, LOOP_LINE, SCHEDULE_LINES, SCHEDULE_MAX_PAGES, UP_DOWN } from '../constants';
import type { DataPortalEnv } from '../env';
import { BadRequest } from '../lib/errors';
import { cached, toBrowser } from '../lib/http';
import { hhmm, kstDate, kstNow } from '../lib/kst';
import { diagramKey, lineAndStation } from '../lib/seoulStations';
import type { RequestContext } from '../router';
import { fetchItems } from '../services/seoulApi';

async function loadSchedule(env: DataPortalEnv, line: string, key: string, day: string): Promise<ScheduleResponse> {
  // 2호선은 본선·지선 모두 내선/외선으로 나뉜다
  const dirNames = line === LOOP_LINE ? LOOP_DIRS : UP_DOWN;
  const now = kstNow();
  const loadDir = async (dir: string) => {
    const items = await fetchItems(env, 'schedule/getTrainSch', {
      tmprTmtblYn: 'N',
      upbdnbSe: dir,
      wkndSe: day,
      lineNm: SCHEDULE_LINES[line],
      stnNm: DIAGRAM_TO_API[line]?.[key] ?? key,
    }, SCHEDULE_MAX_PAGES);
    // 원본은 지난 개정판까지 함께 돌려주므로 지금 유효한 판만, 열차번호마다 하나만
    const seen = new Set<string>();
    const trains = items
      .filter((x) => diagramKey(x.stnNm) === key && (x.vldBgngDt ?? '') <= now && (!x.vldEndDt || now < x.vldEndDt))
      .filter((x) => !seen.has(x.trainno ?? '') && (seen.add(x.trainno ?? ''), true))
      .map((x) => ({
        t: hhmm(x.trainDptreTm || x.trainArvlTm),
        to: x.arvlStnNm ?? '',
        x: x.etrnYn === 'Y' ? (1 as const) : undefined,
        br: x.brlnNm || undefined,
      }))
      .filter((x) => /^\d\d:\d\d$/.test(x.t) && stationKey(x.to) !== key) // 이 역이 종착인 열차는 탈 수 없음
      .sort((a, b) => a.t.localeCompare(b.t));
    return { dir, trains };
  };
  // 원본이 가끔 몇 초씩 걸려서 두 방향을 함께 받는다
  return { line, station: key, day, at: now, dirs: await Promise.all(dirNames.map(loadDir)) };
}

export async function handleSchedule({ url, env, exec, cors }: RequestContext<DataPortalEnv>): Promise<Response> {
  const { line, key } = lineAndStation(url, (l) => l in SCHEDULE_LINES);
  const day = url.searchParams.get('day') ?? '';
  if (!DAY_TYPES.includes(day)) throw new BadRequest('day 는 평일 또는 주말');
  // 개정판이 바뀌는 날을 넘기지 않도록 날짜별로 캐시
  const res = await cached(`schedule/v2/${line}/${key}/${day}/${kstDate()}`, exec, () => loadSchedule(env, line, key, day));
  return toBrowser(res, cors);
}
