/** GET /fastexit?line=2호선&station=강남 — 빠른하차정보(15143840). 계단·에스컬레이터·엘리베이터와 가까운 칸 */
import type { FastExitResponse, FastExitRow } from '@shared/api';
import { stationKey } from '@shared/station';
import { API_TO_DIAGRAM, FASTEXIT_LINES, FASTEXIT_MAX_PAGES } from '../constants';
import type { DataPortalEnv } from '../env';
import { cached, json, toBrowser } from '../lib/http';
import { diagramKey, lineAndStation } from '../lib/seoulStations';
import type { RequestContext } from '../router';
import { fetchItems } from '../services/seoulApi';

/** 캐시에 두는 행: 모든 역이 섞여 있어 노선·역도 함께 */
interface StationRow extends FastExitRow {
  line: string;
  station: string;
}

/** 모든 역 (원본이 역으로 거르지 못해 전체를 받아 캐시한다) */
async function loadAll(env: DataPortalEnv): Promise<StationRow[]> {
  const items = await fetchItems(env, 'inout/getFstExit', {}, FASTEXIT_MAX_PAGES);
  return items.map((x) => ({
    line: x.lineNm ?? '',
    station: diagramKey(x.stnNm),
    toward: x.drtnInfo ? (API_TO_DIAGRAM[stationKey(x.drtnInfo)] ?? x.drtnInfo) : '',
    ud: x.upbdnbSe ?? '',
    cell: x.qckgffVhclDoorNo ?? '',
    fac: x.plfmCmgFac ?? '',
  }));
}

export async function handleFastExit({ url, env, exec, cors }: RequestContext<DataPortalEnv>): Promise<Response> {
  const { line, key } = lineAndStation(url, (l) => FASTEXIT_LINES.has(l));
  const all = (await (await cached('fastexit/v3', exec, () => loadAll(env))).json()) as StationRow[];
  const rows = all.filter((r) => r.line === line && r.station === key).map(({ toward, ud, cell, fac }) => ({ toward, ud, cell, fac }));
  const body: FastExitResponse = { line, station: key, rows };
  return toBrowser(json(body, 200, {}), cors);
}
