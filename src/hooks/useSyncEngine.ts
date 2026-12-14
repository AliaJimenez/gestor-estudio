import { useEffect } from 'react';
import { syncEngine } from '../sync/engine';

/** Starts the sync engine once (it connects only if this device is linked to a space). */
export function useSyncEngine(): void {
  useEffect(() => {
    syncEngine.start();
  }, []);
}
