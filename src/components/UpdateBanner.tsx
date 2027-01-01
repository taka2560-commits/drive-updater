import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { useUpdateState } from '../lib/useUpdate';

/** Shown once a new version has been downloaded in the background. */
export function UpdateBanner() {
  const update = useUpdateState();
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (update.state !== 'downloaded' || dismissed === update.version) return null;

  return (
    <div
      role="status"
      className="lu-banner"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '7px var(--gutter-window)',
        background: 'var(--accent-soft)',
        borderTop: '1px solid var(--border-subtle)',
        fontSize: 12,
        color: 'var(--text-primary)',
        flexShrink: 0,
      }}
    >
      <Download size={14} color="var(--accent)" />
      <span style={{ flex: 1 }}>
        新しいバージョン <b>v{update.version}</b> の準備ができました。再起動すると更新されます（終了時にも自動で更新されます）。
      </span>
      <button
        className="lu-chip"
        onClick={() => void window.localUpdater?.installUpdate()}
        style={{
          padding: '4px 12px',
          borderRadius: 'var(--radius-md)',
          border: 'none',
          background: 'var(--accent)',
          color: 'var(--bg-app)',
          fontWeight: 700,
          fontSize: 12,
          cursor: 'pointer',
          fontFamily: 'var(--font-sans)',
        }}
      >
        再起動して更新
      </button>
      <button
        onClick={() => setDismissed(update.version)}
        title="あとで"
        style={{ background: 'none', border: 'none', padding: 2, cursor: 'pointer', color: 'var(--text-muted)', display: 'inline-flex' }}
      >
        <X size={13} />
      </button>
    </div>
  );
}
