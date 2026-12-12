import { useEffect, useRef, useState } from 'react';
import { TURNSTILE_SITE_KEY } from '../constants/report';
import { loadTurnstile } from '../lib/turnstile';

/** 사람 확인 위젯을 ref 자리에 그린다. token 은 확인을 마치면 채워진다. 한 번만 쓸 수 있어, 다시 보내려면 reset() 으로 새로 받는다 */
export function useTurnstile() {
  const ref = useRef<HTMLDivElement>(null);
  const widget = useRef('');
  const [token, setToken] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    loadTurnstile()
      .then((t) => {
        if (gone || !ref.current) return;
        widget.current = t.render(ref.current, {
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
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = '';
    };
  }, []);
  const reset = () => {
    setToken('');
    if (widget.current) window.turnstile?.reset(widget.current);
  };
  return { ref, token, failed, reset };
}
