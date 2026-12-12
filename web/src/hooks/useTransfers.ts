import { fetchTransfers } from '../api/transfers';
import { fixTransferStations } from '../lib/transfers';
import { useData } from './useData';

const load = async () => fixTransferStations((await fetchTransfers()).items);

/** 바로잡은 빠른 환승 정보 전체 */
export const useTransfers = () => useData(load, []);
