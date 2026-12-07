import { useEffect, useState } from 'react';
import type { UpdateState } from '../types';

/** Live auto-update status from the main process ('unsupported' in the browser preview). */
export function useUpdateState(): UpdateState {
  const [state, setState] = useState<UpdateState>(() =>
    window.localUpdater ? { state: 'idle' } : { state: 'unsupported' },
  );
  useEffect(() => {
    const api = window.localUpdater;
    if (!api) return;
    let alive = true;
    api.getUpdateStatus().then((s) => {
      if (alive) setState(s);
    });
    const off = api.onUpdateStatus(setState);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return state;
}
