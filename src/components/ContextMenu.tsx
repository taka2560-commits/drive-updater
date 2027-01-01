import { useEffect, useState } from 'react';
import {
  Star,
  Folder,
  ExternalLink,
  FolderOpen,
  Copy,
  Pencil,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { FileEntry } from '../types';
import { toast } from '../lib/toast';

function api() {
  return window.localUpdater;
}

export interface MenuState {
  x: number;
  y: number;
  file: FileEntry;
}

export function ContextMenu({
  state,
  count = 1,
  starred,
  onClose,
  onOpenFolder,
  onToggleStar,
  onRename,
  onDelete,
}: {
  state: { x: number; y: number; file: Pick<FileEntry, 'path' | 'name' | 'isDir'> };
  /** Number of items the delete acts on (the selection, when the clicked item is in it). */
  count?: number;
  /** Omit with onToggleStar where starring doesn't apply (the disk-usage screen). */
  starred?: boolean;
  onClose: () => void;
  onOpenFolder: () => void;
  onToggleStar?: () => void;
  onRename?: () => void;
  /** Omit where nothing can be deleted (e.g. the browser preview). */
  onDelete?: () => void;
}) {
  const { x, y, file } = state;

  useEffect(() => {
    const onDown = () => onClose();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div
      className="lu-menu"
      // Keep the whole menu on screen when opened near the right/bottom edge.
      ref={(el) => {
        if (!el) return;
        // offsetWidth/Height: the laid-out size, unaffected by an opening animation.
        const left = Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8));
        const top = Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8));
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.transformOrigin = `${x - left}px ${y - top}px`;
      }}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: y,
        left: x,
        background: 'var(--surface-elevated)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-md)',
        zIndex: 100,
        padding: 4,
        minWidth: 190,
      }}
    >
      <div
        style={{
          padding: '7px 12px 8px',
          fontSize: 11,
          fontWeight: 700,
          color: 'var(--text-muted)',
          borderBottom: '1px solid var(--border)',
          marginBottom: 4,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {file.name}
      </div>

      {file.isDir ? (
        <MenuItem Icon={Folder} label="フォルダを開く" onClick={() => { onOpenFolder(); onClose(); }} />
      ) : (
        <MenuItem Icon={ExternalLink} label="開く" onClick={() => { api()?.openPath(file.path); onClose(); }} />
      )}
      <MenuItem Icon={FolderOpen} label="保存場所を開く" onClick={() => { api()?.showInFolder(file.path); onClose(); }} />
      {!file.isDir && onToggleStar && (
        <MenuItem Icon={Star} label={starred ? 'スターを外す' : 'スターをつける'} onClick={() => { onToggleStar(); onClose(); }} />
      )}
      <MenuItem Icon={Copy} label="パスをコピー" onClick={() => { navigator.clipboard?.writeText(file.path).then(() => toast('パスをコピーしました')).catch(() => {}); onClose(); }} />
      {(onRename || onDelete) && <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />}
      {count === 1 && onRename && (
        <MenuItem Icon={Pencil} label="名前を変更" onClick={() => { onRename(); onClose(); }} />
      )}
      {onDelete && (
        <MenuItem
          Icon={Trash2}
          label={count > 1 ? `選択中の ${count} 件をゴミ箱に移動` : 'ゴミ箱に移動'}
          danger
          onClick={() => { onDelete(); onClose(); }}
        />
      )}
    </div>
  );
}

function MenuItem({
  Icon,
  label,
  onClick,
  danger = false,
}: {
  Icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const color = danger ? 'var(--danger)' : 'var(--text-primary)';
  return (
    <button
      className="lu-menu-item"
      data-danger={danger || undefined}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: '100%',
        textAlign: 'left',
        padding: '7px 12px',
        fontSize: 12,
        border: 'none',
        background: hovered ? 'var(--surface-hover)' : 'transparent',
        color,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        borderRadius: 'var(--radius-sm)',
        fontFamily: 'var(--font-sans)',
      }}
    >
      <Icon size={14} style={{ flexShrink: 0, color: danger ? 'var(--danger)' : 'var(--text-muted)' }} />
      {label}
    </button>
  );
}
