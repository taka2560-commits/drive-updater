import { useEffect, useRef } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useStore } from '../storeContext';
import { captureRows } from '../lib/flip';
import { play } from '../lib/motion';

/** The list views' "move to trash?" dialog (driven by the store). */
export function ConfirmDialog() {
  const { pendingDelete, cancelDelete, confirmDelete } = useStore();
  if (!pendingDelete) return null;
  return <TrashDialog paths={pendingDelete} onCancel={cancelDelete} onConfirm={confirmDelete} />;
}

/** Confirmation before moving `paths` to the OS trash. */
export function TrashDialog({
  paths,
  onCancel,
  onConfirm,
}: {
  paths: string[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { theme } = useStore();
  // Midnight's dialog is the careful kind: it starts on "keep", and a click outside only nudges it.
  const careful = theme === 'midnight';
  const box = useRef<HTMLDivElement>(null);
  const nudge = () =>
    play(box.current, [0, 11, -9, 6, -3, 0].map((x) => ({ translate: `${x}px` })), 260);
  const pendingDelete = paths;
  const cancelDelete = onCancel;
  const confirmDelete = () => {
    captureRows(); // the rows left behind slide up into the gap
    onConfirm();
  };
  const open = true;
  const count = paths.length;

  // Enter is deliberately not intercepted: it presses whichever button has focus
  // (the primary "move to trash" button by default, "cancel" if the user tabbed to it).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelDelete();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, cancelDelete]);

  const name = count === 1 ? pendingDelete![0].split(/[\\/]/).pop() : null;

  return (
    <div
      className="lu-overlay lu-doors"
      onClick={careful ? nudge : cancelDelete}
      // Pressing the shade would otherwise take the focus off "keep", and Enter would do nothing.
      onMouseDown={careful ? (e) => e.target === e.currentTarget && e.preventDefault() : undefined}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--surface-overlay)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 300,
        animation: 'lu-expand 120ms ease-out',
      }}
    >
      <div
        ref={box}
        className="lu-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label="ゴミ箱に移動しますか？"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 420,
          maxWidth: '90vw',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-lg)',
          padding: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div
            className="lu-dialog-icon"
            style={{
              width: 38,
              height: 38,
              borderRadius: '50%',
              background: 'rgba(245,160,160,0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AlertTriangle size={20} color="var(--danger)" />
          </div>
          <div className="lu-heading" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
            ゴミ箱に移動しますか？
          </div>
        </div>

        <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 20 }}>
          {name ? (
            <>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600, wordBreak: 'break-all' }}>{name}</span>
              {' をゴミ箱に移動します。'}
            </>
          ) : (
            <>
              選択中の <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{count}件</span>{' '}
              をゴミ箱に移動します。
            </>
          )}
          {count > 1 && (
            <ul
              style={{
                margin: '8px 0 0',
                padding: '6px 10px 6px 26px',
                background: 'var(--bg-sidebar)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                fontSize: 12,
                color: 'var(--text-primary)',
                maxHeight: 110,
                overflowY: 'auto',
              }}
            >
              {pendingDelete!.map((p) => (
                <li key={p} style={{ wordBreak: 'break-all' }}>
                  {p.split(/[\\/]/).pop()}
                </li>
              ))}
            </ul>
          )}
          <div style={{ marginTop: 8 }}>OS のゴミ箱から復元できます。</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button className="lu-btn" data-size="md" onClick={cancelDelete} style={btnSecondary} autoFocus={careful}>
            {careful && <X />}
            {careful ? '残す' : 'キャンセル'}
          </button>
          <button className="lu-btn lu-danger" data-size="md" onClick={confirmDelete} style={btnDanger} autoFocus={!careful}>
            {careful && <Trash2 />}
            ゴミ箱に移動
          </button>
        </div>
      </div>
    </div>
  );
}

const btnBase: React.CSSProperties = {
  padding: '8px 16px',
  borderRadius: 'var(--radius-md)',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'var(--font-sans)',
  border: '1px solid var(--border)',
};

const btnSecondary: React.CSSProperties = {
  ...btnBase,
  background: 'var(--surface-elevated)',
  color: 'var(--text-primary)',
};

const btnDanger: React.CSSProperties = {
  ...btnBase,
  background: 'var(--danger)',
  borderColor: 'var(--danger)',
  color: '#fff',
};
