import { useEffect, useRef, useState } from 'react';
import { TURNSTILE_SITE_KEY } from '../constants/report';
import { loadTurnstile } from '../lib/turnstile';

/** 사람 확인 위젯을 ref 자리에 그린다. token 은 확인을 마치면 채워지고, 한 번 쓴 뒤에는 clear() 로 비운다 */
export function useTurnstile() {
  const ref = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let id = '';
    let gone = false;
    loadTurnstile()
      .then((t) => {
        if (gone || !ref.current) return;
        id = t.render(ref.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language: 'ko',
          callback: (tk: string) => setToken(tk),
          'expired-callback': () => setToken(''),
          'error-callback': () => setFailed(true),
        });
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, []);
  return { ref, token, failed, clear: () => setToken('') };
}
