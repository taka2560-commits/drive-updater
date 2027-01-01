import { useEffect, useRef, useSyncExternalStore } from 'react';
import { dismissToast, toastStore, type Toast } from '../../lib/toast';

/** Notes at the bottom; the line under each one is the time it has left. Hovering stops the clock. */
export function Toaster() {
  const items = useSyncExternalStore(toastStore.subscribe, toastStore.get);
  return (
    <div className="lu-toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <ToastNote key={t.id} item={t} />
      ))}
    </div>
  );
}

function ToastNote({ item }: { item: Toast }) {
  const line = useRef<HTMLElement>(null);
  const clock = useRef<Animation | null>(null);

  useEffect(() => {
    // Also runs with motion off: it is the timer, and a thin line running out is the only hint of it.
    const a = line.current!.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
      duration: item.undo ? 6000 : 2800,
      fill: 'forwards',
    });
    a.onfinish = () => dismissToast(item.id);
    clock.current = a;
    return () => a.cancel();
  }, [item]);

  const hold = () => clock.current?.pause();
  const go = () => clock.current?.play();
  return (
    <div className="lu-toast" onMouseEnter={hold} onMouseLeave={go} onFocus={hold} onBlur={go}>
      <span>{item.text}</span>
      {item.undo && (
        <button
          onClick={() => {
            item.undo?.();
            dismissToast(item.id);
          }}
        >
          元に戻す
        </button>
      )}
      <i ref={line} />
    </div>
  );
}
