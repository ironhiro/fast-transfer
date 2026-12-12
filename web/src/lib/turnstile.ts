/** Cloudflare Turnstile (사람 확인) 스크립트를 한 번만 불러온다 */
import { TURNSTILE_SCRIPT } from '../constants/report';

export interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  /** 새 토큰을 받도록 다시 확인 */
  reset: (id: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileLoad: Promise<TurnstileApi> | null = null;

export function loadTurnstile(): Promise<TurnstileApi> {
  turnstileLoad ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TURNSTILE_SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => {
      turnstileLoad = null;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(s);
  });
  return turnstileLoad;
}
