import { useEffect, useRef } from 'react';
import { play } from '../../lib/motion';
import type { Cut } from '../../lib/useScreenCut';
import type { Screen } from '../../types';

const NAMES: Record<Screen, string> = { main: 'ファイル一覧', starred: 'スター付き', usage: '容量分析', settings: '設定' };
const DURATION = 460;

/** The chevron band that crosses the window on the way to another screen (motion: すべて). */
export function CutBand({ cut, onCover, onDone }: { cut: Cut; onCover: () => void; onDone: () => void }) {
  const band = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onCover, onDone });
  useEffect(() => {
    handlers.current = { onCover, onDone };
  });

  useEffect(() => {
    play(band.current, [{ transform: 'translateX(102%)' }, { transform: 'translateX(-322%)' }], DURATION, {
      need: 2,
      easing: 'cubic-bezier(.3,.3,.6,.9)',
      fill: 'both',
    });
    play(
      plate.current,
      [
        { clipPath: 'inset(0 0 0 100%)' },
        { clipPath: 'inset(0)', offset: 0.25 },
        { clipPath: 'inset(0)', offset: 0.74 },
        { clipPath: 'inset(0 100% 0 0)' },
      ],
      DURATION,
      { need: 2, easing: 'linear', fill: 'both' },
    );
    // Timers rather than the animation's own events: the screen must change even if nothing could play.
    const cover = window.setTimeout(() => handlers.current.onCover(), DURATION * 0.46);
    const done = window.setTimeout(() => handlers.current.onDone(), DURATION);
    return () => {
      window.clearTimeout(cover);
      window.clearTimeout(done);
    };
  }, [cut]);

  return (
    <div className="lu-cut" aria-hidden>
      <div style={cut.back ? { transform: 'scaleX(-1)' } : undefined}>
        <div ref={band} className="lu-cut-band">
          <i style={{ background: '#FFFF00' }} />
          <i style={{ background: '#A3A300' }} />
          <i style={{ background: '#3A3A00' }} />
        </div>
      </div>
      <div ref={plate} className="lu-cut-name">
        {NAMES[cut.to]}
      </div>
    </div>
  );
}
