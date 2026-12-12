/** Cloudflare Turnstile 로 사람 확인 */
import { TURNSTILE_VERIFY_URL } from '../constants';
import type { HumanCheck } from '../reports/ports';

export const turnstileCheck =
  (secret: string): HumanCheck =>
  async (token, ip) => {
    const form = new FormData();
    form.append('secret', secret);
    form.append('response', token);
    if (ip) form.append('remoteip', ip);
    const res = await fetch(TURNSTILE_VERIFY_URL, { method: 'POST', body: form });
    if (!res.ok) return false;
    const body = (await res.json()) as { success?: boolean };
    return body.success === true;
  };
