import { useState } from 'react';
import { motionLevel } from './motion';
import type { Screen } from '../types';

const ORDER: Screen[] = ['main', 'starred', 'usage', 'settings'];

export interface Cut {
  to: Screen;
  back: boolean;
}

/**
 * The screen to draw right now. With motion at すべて the old one stays up until the band covers it;
 * otherwise this is simply `screen`.
 */
export function useScreenCut(screen: Screen) {
  const [last, setLast] = useState(screen);
  const [held, setHeld] = useState<Screen | null>(null);
  const [cut, setCut] = useState<Cut | null>(null);
  if (screen !== last) {
    setLast(screen);
    const from = held ?? last;
    if (motionLevel() === 2 && from !== screen) {
      setHeld(from);
      setCut({ to: screen, back: ORDER.indexOf(screen) < ORDER.indexOf(from) });
    } else {
      setHeld(null);
      setCut(null);
    }
  }
  return { shown: held ?? screen, cut, uncover: () => setHeld(null), finish: () => setCut(null) };
}
