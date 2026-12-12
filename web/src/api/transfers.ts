import type { Transfer as ApiTransfer, TransfersResponse } from '@shared/api';
import { requestOnce } from './client';

/** 빠른 환승 한 행. 제보로 보정한 행이면 그 이슈 번호가 붙는다 (웹에서만) */
export type Transfer = ApiTransfer & { issue?: number };

/** 빠른 환승 정보 전체 */
export const fetchTransfers = () => requestOnce<TransfersResponse>('/transfers');
