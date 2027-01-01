import { startFileDrag } from '../lib/drag';
import { useMemo } from 'react';
import { Star, Monitor, FileText, Download, Folder } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { FileTypeBadge } from '../components/FileTypeBadge';
import { useStore } from '../storeContext';
import { fileMeta } from '../lib/fileType';
import { formatBytes, formatRelativeTime, isRecent } from '../lib/format';
import type { FileEntry } from '../types';

const FOLDER_ICON: Record<string, LucideIcon> = {
  desktop: Monitor,
  documents: FileText,
  downloads: Download,
  folder: Folder,
};

export function StarredContent() {
  const { starredFiles, revealFile, toggleStar, folders, theme } = useStore();

  const groups = useMemo(() => {
    const byNewest = (a: FileEntry, b: FileEntry) => b.modifiedAt - a.modifiedAt;
    const known = new Set(folders.map((f) => f.key));
    const grouped: { key: string; icon: string; label: string; files: FileEntry[] }[] = folders.map((folder) => ({
      key: folder.key as string,
      icon: folder.icon,
      label: folder.label,
      files: starredFiles.filter((f) => f.folder === folder.key).sort(byNewest),
    }));
    // Starred files whose watched folder was removed still deserve a place.
    grouped.push({
      key: '__other',
      icon: 'folder',
      label: 'その他の場所',
      files: starredFiles.filter((f) => !known.has(f.folder)).sort(byNewest),
    });
    return grouped.filter((g) => g.files.length > 0);
  }, [starredFiles, folders]);

  // Jump to the file's own folder (and sub-folder) with it selected.
  const open = (path: string) => revealFile(path);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
      <div style={{ padding: '18px var(--gutter-window) 12px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Star size={16} color="var(--accent)" fill="var(--accent)" />
            スター付きファイル
          </h1>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {starredFiles.length}件 · 全フォルダ横断
          </span>
        </div>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '4px 0 0', lineHeight: 1.5 }}>
          頻繁にアクセスするファイル。プロジェクトをまたいで一覧表示します。
        </p>
      </div>

      {starredFiles.length === 0 ? (
        <EmptyState variant="starred" />
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px var(--gutter-window)' }}>
          {groups.map(({ key, icon, label, files }) => (
            <Group key={key} icon={icon} label={label} count={files.length}>
              {files.map((f, i) => (
                <StarredRow
                  key={f.path}
                  file={f}
                  last={i === files.length - 1}
                  typePlate={theme === 'midnight'}
                  onOpen={() => open(f.path)}
                  onUnstar={() => toggleStar(f.path)}
                />
              ))}
            </Group>
          ))}
        </div>
      )}
    </div>
  );
}

function Group({
  icon,
  label,
  count,
  children,
}: {
  icon: string;
  label: string;
  count: number;
  children: React.ReactNode;
}) {
  const Icon = FOLDER_ICON[icon] ?? FOLDER_ICON['folder'];
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <Icon size={12} color="var(--text-brand)" />
        <span className="lu-heading" style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-brand)', letterSpacing: '0.04em' }}>
          {label}
        </span>
        <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{count}件</span>
      </div>
      <div className="lu-rowbox" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
        {children}
      </div>
    </div>
  );
}

function StarredRow({
  file,
  last,
  typePlate,
  onOpen,
  onUnstar,
}: {
  file: FileEntry;
  last: boolean;
  /** Midnight shows the same type plate as the list; the other themes keep the plain icon. */
  typePlate: boolean;
  onOpen: () => void;
  onUnstar: () => void;
}) {
  const meta = fileMeta(file.ext);
  const recent = isRecent(file.modifiedAt);
  return (
    <div
      className="lu-row"
      onClick={onOpen}
      draggable
      onDragStart={(e) => startFileDrag(e, file.path)}
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '10px 14px',
        borderBottom: last ? 'none' : '1px solid var(--border)',
        cursor: 'pointer',
      }}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onUnstar();
        }}
        aria-label="スターを外す"
        className="lu-star"
        style={{ background: 'none', border: 'none', padding: 0, marginRight: 12, cursor: 'pointer', display: 'inline-flex' }}
      >
        <Star size={13} color="var(--accent)" fill="var(--accent)" />
      </button>
      {typePlate ? (
        <span style={{ marginRight: 10, display: 'inline-flex' }}>
          <FileTypeBadge ext={file.ext} size={22} showLabel={false} />
        </span>
      ) : (
        <meta.Icon size={15} color={meta.color} style={{ marginRight: 10, flexShrink: 0 }} />
      )}
      <span style={{ flex: 1, fontSize: 13, color: 'var(--text-primary)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {file.name}
      </span>
      <span style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 14, fontFamily: 'var(--font-mono)' }}>
        {formatBytes(file.sizeBytes)}
      </span>
      <span style={{ fontSize: 11, color: recent ? 'var(--accent)' : 'var(--text-muted)', width: 80, textAlign: 'right' }}>
        {formatRelativeTime(file.modifiedAt)}
      </span>
    </div>
  );
}
