import { useEffect, useState } from 'react';

/** Remaining boost time as "mm:ss" (or "h:mm:ss"), updated every second; null when inactive. */
export function useBoostTimer(until: string | null | undefined): string | null {
  const [now, setNow] = useState(Date.now());
  const end = until ? new Date(until).getTime() : 0;
  useEffect(() => {
    if (end <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [end]);
  const left = Math.floor((end - now) / 1000);
  if (left <= 0) return null;
  const h = Math.floor(left / 3600);
  const m = String(Math.floor((left % 3600) / 60)).padStart(2, '0');
  const s = String(left % 60).padStart(2, '0');
  return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
}
