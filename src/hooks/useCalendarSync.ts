import { useEffect } from 'react';
import { useCalendarStore } from '../store/calendarStore';
import { useToday } from './useToday';

/** Runs the lost-day check when the app opens and again whenever the date changes (midnight). */
export function useCalendarSync() {
  const today = useToday();
  const sync = useCalendarStore((s) => s.sync);
  useEffect(() => {
    sync();
  }, [today, sync]);
}
