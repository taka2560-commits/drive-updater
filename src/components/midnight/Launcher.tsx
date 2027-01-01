import { useEffect, useRef, useState } from 'react';
import { CalendarRange, Clock, FileSearch, HardDrive, List, RefreshCw, Settings, Star } from 'lucide-react';
import { useStore } from '../../storeContext';
import { play } from '../../lib/motion';
import type { LauncherPoint } from '../../lib/useHoldToLaunch';

const R_IN = 78;
const R_OUT = 168;
const R_ICON = 124;
const HALF = 176; // how much room the wheel needs on each side

const ITEMS = [
  { key: 'list', label: 'リスト', Icon: List },
  { key: 'timeline', label: 'タイムライン', Icon: Clock },
  { key: 'calendar', label: 'カレンダー', Icon: CalendarRange },
  { key: 'usage', label: '容量分析', Icon: HardDrive },
  { key: 'settings', label: '設定', Icon: Settings },
  { key: 'rescan', label: '再スキャン', Icon: RefreshCw },
  { key: 'quick', label: '検索', Icon: FileSearch },
  { key: 'starred', label: 'スター付き', Icon: Star },
] as const;
type Key = (typeof ITEMS)[number]['key'];

const STEP = 360 / ITEMS.length;
const at = (r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
};
const pt = (r: number, deg: number) => at(r, deg).map((n) => n.toFixed(1)).join(' ');
const wedge = (i: number) => {
  const d = i * STEP;
  return `M${pt(R_IN, d - 20.6)}A${R_IN} ${R_IN} 0 0 1 ${pt(R_IN, d + 20.6)}L${pt(R_OUT, d + 21.6)}A${R_OUT} ${R_OUT} 0 0 0 ${pt(R_OUT, d - 21.6)}Z`;
};
/** Which item the pointer is towards, or -1 while it is still near the middle. */
const aimOf = (dx: number, dy: number) =>
  Math.hypot(dx, dy) < 40
    ? -1
    : Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 450) / STEP) % ITEMS.length;

export function Launcher({
  point,
  onClose,
  onQuickOpen,
  onRescan,
}: {
  point: LauncherPoint;
  onClose: () => void;
  onQuickOpen: () => void;
  onRescan: () => void;
}) {
  const { screen, viewMode, setScreen, setViewMode } = useStore();
  const [aim, setAim] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const cx = Math.max(HALF, Math.min(window.innerWidth - HALF, point.x));
  const cy = Math.max(HALF, Math.min(window.innerHeight - HALF, point.y));
  const here: Key = screen === 'main' ? viewMode : screen;

  const choose = (k: Key) => {
    onClose();
    if (k === 'rescan') onRescan();
    else if (k === 'quick') onQuickOpen();
    else if (k === 'list' || k === 'timeline' || k === 'calendar') {
      setViewMode(k);
      setScreen('main');
    } else setScreen(k);
  };

  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    const wheel = root.current;
    wheel?.querySelectorAll('path').forEach((p, i) =>
      play(p, [{ transform: 'scale(.45) rotate(-40deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, {
        delay: i * 12,
        fill: 'backwards',
      }),
    );
    if (!point.held) wheel?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    return () => {
      if (was?.isConnected) was.focus({ preventScroll: true });
    };
  }, [point]);

  // While open the wheel owns the keyboard, like the other overlays.
  const live = useRef({ choose, onClose, aim });
  useEffect(() => {
    live.current = { choose, onClose, aim };
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Tab: e.shiftKey ? -1 : 1 }[e.key];
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        live.current.onClose();
      } else if (step) {
        e.preventDefault();
        const b = [...(root.current?.querySelectorAll<HTMLElement>('button') ?? [])];
        const n = live.current.aim;
        b[n < 0 ? 0 : (n + step + b.length) % b.length]?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', key, true);
    const close = () => live.current.onClose();
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', close);
    };
  }, []);

  // Hold, slide, let go.
  useEffect(() => {
    if (!point.held) return;
    const aimAt = (e: PointerEvent) => aimOf(e.clientX - cx, e.clientY - cy);
    const move = (e: PointerEvent) => setAim(aimAt(e));
    const up = (e: PointerEvent) => {
      const i = aimAt(e);
      window.removeEventListener('pointermove', move);
      if (i >= 0) live.current.choose(ITEMS[i].key);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [point, cx, cy]);

  return (
    <div
      ref={root}
      className="lu-launcher"
      role="menu"
      aria-label="行き先"
      onPointerDown={(e) => {
        if (!(e.target as Element).closest('button')) onClose();
      }}
    >
      <div style={{ position: 'absolute', left: cx, top: cy }}>
        <svg viewBox="-172 -172 344 344" aria-hidden>
          {ITEMS.map((it, i) => (
            <path key={it.key} d={wedge(i)} data-on={i === aim || undefined} data-here={it.key === here || undefined} />
          ))}
          <circle r={R_IN - 7} />
        </svg>
        {ITEMS.map(({ key, label, Icon }, i) => {
          const [x, y] = at(R_ICON, i * STEP);
          return (
            <button
              key={key}
              role="menuitem"
              data-no-tap
              data-on={i === aim || undefined}
              style={{ left: x, top: y }}
              onFocus={() => setAim(i)}
              onMouseEnter={() => setAim(i)}
              onClick={() => choose(key)}
            >
              <Icon size={24} />
              {label}
            </button>
          );
        })}
        <p>{aim < 0 ? '行き先を選ぶ' : ITEMS[aim].label}</p>
      </div>
    </div>
  );
}
