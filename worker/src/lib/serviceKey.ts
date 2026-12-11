/**
 * 공공데이터포털 인증키 다루기. 키는 Worker secret(SERVICE_KEY)에만 있고
 * 로그·오류 응답에도 실리지 않게 가린다
 */
import type { Env } from '../env';

/** Decoding 키(base64)에는 % 가 없으므로, % 가 있으면 Encoding 키로 보고 한 번 디코딩 */
export function decodeServiceKey(key: string): string {
  const k = key.trim();
  if (!k.includes('%')) return k;
  try {
    return decodeURIComponent(k);
  } catch {
    return k;
  }
}

/** 로그·응답에 인증키(원문/디코딩/인코딩 형태)가 섞이지 않게 가림 */
export function redact(text: string, env: Pick<Env, 'SERVICE_KEY'>): string {
  const raw = env.SERVICE_KEY?.trim();
  if (!raw) return text;
  const decoded = decodeServiceKey(raw);
  let out = text;
  for (const k of new Set([raw, decoded, encodeURIComponent(decoded)])) out = out.split(k).join('***');
  return out;
}

/** 원본 API 가 실패했을 때. 상태 코드만 들고 다닌다 */
export class UpstreamError extends Error {
  constructor(readonly status: number) {
    super(`upstream ${status}`);
  }
}
