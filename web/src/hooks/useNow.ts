import { useEffect, useState } from 'react';
import { REFRESH_MS } from '../constants/ui';
import { serviceNow, type ServiceTime } from '../lib/time';

/** 운행일 기준 지금 시각. REFRESH_MS 마다 다시 그린다 */
export function useNow(): ServiceTime {
  const [now, setNow] = useState(serviceNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serviceNow()), REFRESH_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}
