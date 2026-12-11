import { useEffect, useState } from 'react';
import type { IsoDate } from '../data/types';
import { localDate } from '../domain/time';

/** Today's local date. Re-checks every minute so the app rolls over at midnight. */
export function useToday(): IsoDate {
  const [today, setToday] = useState(() => localDate(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setToday(localDate(new Date())), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return today;
}
