import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Star, Folder, ChevronRight, Ellipsis } from 'lucide-react';
import { useStore } from '../storeContext';
import { FileTypeBadge } from './FileTypeBadge';
import { ContextMenu, type MenuState } from './ContextMenu';
import { menuTargetsFor } from '../lib/selection';
import { startFileDrag } from '../lib/drag';
import { FilteredOutHint } from './FilteredOutHint';
import { groupByTime, limitGroups } from '../lib/grouping';
import { formatRelativeTime, isRecent } from '../lib/format';
import { locationLabel } from '../lib/paths';
import type { FileEntry } from '../types';
import { slideRows } from '../lib/flip';

// Rendering tens of thousands of rows makes the list sluggish; show the newest
// N (in display order) and point the user at the filters for the rest.
const MAX_ROWS = 500;

function formatSizeNum(bytes: number): string {
  if (bytes < 1024) return `${bytes}`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return v >= 100 || Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1);
}

function formatSizeUnit(bytes: number): string {
  if (bytes < 1024) return 'B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return units[i];
}

export function FileTable({ arrived }: { arrived: ReadonlySet<string> }) {
  const {
    filteredFiles,
    selectedPath,
    selectedPaths,
    selectOne,
    toggleInSelection,
    selectRange,
    isStarred,
    toggleStar,
    folders,
    browseInto,
    editingPath,
    setEditingPath,
    renameFile,
    requestDelete,
    sortKey,
    sortDir,
    folderFiles,
    theme,
  } = useStore();
  const midnight = theme === 'midnight';

  // After a sort, a filter or a delete the rows slide to their new places (Midnight theme).
  useLayoutEffect(() => slideRows(), [filteredFiles]);

  const [menu, setMenu] = useState<MenuState | null>(null);

  const dirs = useMemo(() => filteredFiles.filter((f) => f.isDir), [filteredFiles]);
  const files = useMemo(() => filteredFiles.filter((f) => !f.isDir), [filteredFiles]);
  const { groups, hidden } = useMemo(
    () =>
      limitGroups(
        groupByTime(files, new Date(), sortKey === 'modified' && sortDir === 'asc'),
        MAX_ROWS,
      ),
    [files, sortKey, sortDir],
  );

  const whereOf = (f: FileEntry) => {
    const fd = folders.find((x) => x.key === f.folder);
    return fd ? locationLabel(fd.label, fd.path, f.path) : '';
  };

  const onRowClick = (e: React.MouseEvent, file: FileEntry) => {
    if (e.metaKey || e.ctrlKey) toggleInSelection(file.path);
    else if (e.shiftKey) selectRange(file.path, filteredFiles.map((f) => f.path));
    else selectOne(file.path);
  };

  const openMenu = (e: React.MouseEvent, file: FileEntry) => {
    e.preventDefault();
    if (!selectedPaths.has(file.path)) selectOne(file.path);
    setMenu({ x: e.clientX, y: e.clientY, file });
  };

  const menuTargets = menu ? menuTargetsFor(menu.file.path, selectedPaths) : [];
  const contextMenuEl = menu && (
    <ContextMenu
      state={menu}
      count={menuTargets.length}
      starred={isStarred(menu.file.path)}
      onClose={() => setMenu(null)}
      onOpenFolder={() => browseInto(menu.file.path)}
      onToggleStar={() => toggleStar(menu.file.path)}
      onRename={() => setEditingPath(menu.file.path)}
      onDelete={() => requestDelete(menuTargets)}
    />
  );

  const editProps = (file: FileEntry) => ({
    editing: editingPath === file.path,
    onRenameCommit: (name: string) => {
      renameFile(file.path, name);
      setEditingPath(null);
    },
    onRenameCancel: () => setEditingPath(null),
  });

  return (
    <div
      className="lu-scroll"
      data-flip
      data-menu={menu ? true : undefined}
      data-multi={selectedPaths.size > 1 || undefined}
      style={{ flex: 1, overflow: 'auto', padding: '8px 16px 24px' }}
    >
      <div className="lu-pan">
      {/* Folder section */}
      {dirs.length > 0 && (
        <section style={{ marginTop: 4 }}>
          <BucketHeader label="フォルダ" count={dirs.length} />
          <div className="lu-rows" style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {dirs.map((f) => (
              <FolderRow
                key={f.path}
                file={f}
                selected={selectedPaths.has(f.path) || selectedPath === f.path}
                onSelect={(e) => onRowClick(e, f)}
                onOpen={() => browseInto(f.path)}
                onContextMenu={(e) => openMenu(e, f)}
                onDragStart={(e) => startFileDrag(e, f.path, selectedPaths)}
                {...editProps(f)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Time-bucketed file sections */}
      {groups.map((g) => (
        <section key={g.key} style={{ marginTop: 12 }}>
          <BucketHeader label={g.label} count={g.files.length} />
          <div className="lu-rows" style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {g.files.map((f) => (
              <FileRow
                key={f.path}
                file={f}
                selected={selectedPaths.has(f.path) || selectedPath === f.path}
                starred={isStarred(f.path)}
                onSelect={(e) => onRowClick(e, f)}
                onToggleStar={() => toggleStar(f.path)}
                onContextMenu={(e) => openMenu(e, f)}
                onDragStart={(e) => startFileDrag(e, f.path, selectedPaths)}
                folderLabel={whereOf(f)}
                arrived={arrived.has(f.path)}
                // A menu button on the row itself; the other themes only have right-click.
                menuButton={midnight}
                {...editProps(f)}
              />
            ))}
          </div>
        </section>
      ))}

      {files.length === 0 && dirs.length > 0 && folderFiles.some((f) => !f.isDir) && <FilteredOutHint />}

      {hidden > 0 && (
        <div
          style={{
            margin: '16px 12px 0',
            padding: '10px 12px',
            fontSize: 12,
            color: 'var(--text-secondary)',
            background: 'var(--surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            textAlign: 'center',
          }}
        >
          ほか {hidden.toLocaleString('ja-JP')} 件は表示していません。期間・種別・検索で絞り込むと表示できます。
        </div>
      )}

      </div>
      {contextMenuEl}
    </div>
  );
}

function BucketHeader({ label, count }: { label: string; count: number }) {
  return (
    <header
      className="lu-bucket"
      style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        padding: '8px 12px',
        position: 'sticky',
        top: 0,
        background: 'var(--bg-app)',
        zIndex: 1,
      }}
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: 'var(--text-secondary)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
        }}
      >
        {label}
      </span>
      <span
        className="lu-count"
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 10.5,
          color: 'var(--text-muted)',
        }}
      >
        {count} 件
      </span>
    </header>
  );
}

function FileRow({
  file,
  selected,
  starred,
  onSelect,
  onToggleStar,
  onContextMenu,
  onDragStart,
  folderLabel,
  editing,
  onRenameCommit,
  onRenameCancel,
  arrived,
  menuButton,
}: {
  file: FileEntry;
  selected: boolean;
  starred: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onToggleStar: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onDragStart?: (e: React.DragEvent) => void;
  folderLabel: string;
  editing: boolean;
  onRenameCommit: (name: string) => void;
  onRenameCancel: () => void;
  arrived: boolean;
  menuButton: boolean;
}) {
  const [hover, setHover] = useState(false);
  const rowRef = useScrollIntoViewWhen(selected);
  const recent = isRecent(file.modifiedAt);

  return (
    <div
      ref={rowRef}
      className="lu-row lu-file-row"
      data-path={file.path}
      data-on={selected || undefined}
      data-arrived={arrived || undefined}
      onClick={onSelect}
      onDoubleClick={editing ? undefined : () => window.localUpdater?.openPath(file.path)}
      onContextMenu={onContextMenu}
      draggable={!editing}
      onDragStart={onDragStart}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'grid',
        // The name keeps a readable minimum; the location column gives way first.
        gridTemplateColumns: 'auto minmax(140px, 1fr) minmax(0, 170px) auto auto',
        alignItems: 'center',
        gap: 12,
        height: 36,
        padding: '0 12px',
        borderRadius: 'var(--radius-sm)',
        background: selected ? 'var(--accent-soft)' : hover ? 'var(--surface-hover)' : 'transparent',
        cursor: 'pointer',
        transition: 'background var(--dur-fast) var(--ease-out)',
      }}
    >
      <FileTypeBadge ext={file.ext} size={22} showLabel={false} />
      <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        {editing ? (
          <RenameInput initial={file.name} isDir={false} onCommit={onRenameCommit} onCancel={onRenameCancel} />
        ) : (
          <span
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {file.name}
          </span>
        )}
        {recent && !editing && (
          <span
            className="lu-new"
            style={{
              fontSize: 9,
              fontFamily: 'var(--font-mono)',
              fontWeight: 600,
              color: 'var(--accent)',
              background: 'var(--accent-soft)',
              padding: '1px 5px',
              borderRadius: 3,
              letterSpacing: '0.08em',
              lineHeight: 1.4,
              flexShrink: 0,
            }}
          >
            NEW
          </span>
        )}
      </div>
      <span
        className="lu-where"
        style={{
          fontSize: 11,
          color: 'var(--text-muted)',
          fontFamily: 'var(--font-mono)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
        title={folderLabel}
      >
        {folderLabel}
      </span>
      <span
        style={{
          textAlign: 'right',
          minWidth: 76,
          display: 'inline-flex',
          alignItems: 'baseline',
          justifyContent: 'flex-end',
          gap: 3,
          fontFamily: 'var(--font-mono)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
          {formatSizeNum(file.sizeBytes)}
        </span>
        <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
          {formatSizeUnit(file.sizeBytes)}
        </span>
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 80, justifyContent: 'flex-end' }}>
        <button
          className="lu-star"
          onClick={(e) => { e.stopPropagation(); onToggleStar(); }}
          aria-label={starred ? 'スターを外す' : 'スターを付ける'}
          style={{
            background: 'none', border: 'none', padding: 0, cursor: 'pointer',
            display: 'inline-flex', opacity: starred || hover ? 1 : 0,
            transition: 'opacity var(--dur-fast) var(--ease-out)',
          }}
        >
          <Star
            size={13}
            color={starred ? 'var(--accent)' : 'var(--text-muted)'}
            fill={starred ? 'var(--accent)' : 'none'}
          />
        </button>
        <span style={{ fontSize: 11, color: recent ? 'var(--accent)' : 'var(--text-muted)', minWidth: 52, textAlign: 'right' }}>
          {formatRelativeTime(file.modifiedAt)}
        </span>
        {menuButton && (
          <button
            className="lu-more"
            aria-label={`${file.name} のメニュー`}
            onClick={(e) => {
              e.stopPropagation();
              onContextMenu(e);
            }}
          >
            <Ellipsis size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

function FolderRow({
  file,
  selected,
  onSelect,
  onOpen,
  onContextMenu,
  onDragStart,
  editing,
  onRenameCommit,
  onRenameCancel,
}: {
  file: FileEntry;
  selected: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onOpen: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onDragStart?: (e: React.DragEvent) => void;
  editing: boolean;
  onRenameCommit: (name: string) => void;
  onRenameCancel: () => void;
}) {
  const [hover, setHover] = useState(false);
  const rowRef = useScrollIntoViewWhen(selected);

  return (
    <div
      ref={rowRef}
      className="lu-row"
      data-path={file.path}
      data-on={selected || undefined}
      onClick={onSelect}
      onDoubleClick={editing ? undefined : onOpen}
      onContextMenu={onContextMenu}
      draggable={!editing}
      onDragStart={onDragStart}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto 1fr auto',
        alignItems: 'center',
        gap: 12,
        height: 36,
        padding: '0 12px',
        borderRadius: 'var(--radius-sm)',
        background: selected ? 'var(--accent-soft)' : hover ? 'var(--surface-hover)' : 'transparent',
        cursor: 'pointer',
        transition: 'background var(--dur-fast) var(--ease-out)',
      }}
    >
      <Folder size={18} color="var(--text-brand)" style={{ flexShrink: 0 }} />
      <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        {editing ? (
          <RenameInput initial={file.name} isDir onCommit={onRenameCommit} onCancel={onRenameCancel} />
        ) : (
          <span
            style={{
              fontSize: 13,
              fontWeight: selected ? 700 : 500,
              color: 'var(--text-brand)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {file.name}
          </span>
        )}
        {hover && !editing && (
          <ChevronRight size={12} color="var(--text-muted)" style={{ flexShrink: 0, marginLeft: 'auto' }} />
        )}
      </div>
      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        {formatRelativeTime(file.modifiedAt)}
      </span>
    </div>
  );
}

function RenameInput({
  initial,
  isDir,
  onCommit,
  onCancel,
}: {
  initial: string;
  isDir: boolean;
  onCommit: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  // Enter commits and unmounts the input, which can also fire blur: commit only once.
  const done = useRef(false);
  const commit = () => {
    if (done.current) return;
    done.current = true;
    onCommit(value);
  };
  return (
    <input
      autoFocus
      className="lu-rename"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onFocus={(e) => {
        const dot = isDir ? -1 : initial.lastIndexOf('.');
        e.currentTarget.setSelectionRange(0, dot > 0 ? dot : initial.length);
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        // Enter/Esc while the IME is composing confirm or cancel the conversion, not the rename.
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') commit();
        else if (e.key === 'Escape') {
          done.current = true;
          onCancel();
        }
      }}
      onBlur={commit}
      style={{
        flex: 1,
        minWidth: 0,
        fontSize: 13,
        fontFamily: 'var(--font-sans)',
        padding: '2px 6px',
        border: '1px solid var(--accent)',
        borderRadius: 4,
        background: 'var(--surface)',
        color: 'var(--text-primary)',
        outline: 'none',
      }}
    />
  );
}


/** Keeps a row visible when it becomes selected (e.g. moving with the arrow keys). */
function useScrollIntoViewWhen(selected: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  return ref;
}

export function Skeleton() {
  return (
    <div style={{ flex: 1, overflow: 'hidden', padding: '8px 16px' }}>
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="blink"
          style={{
            height: 20,
            margin: '8px 0',
            borderRadius: 4,
            background: 'var(--surface-elevated)',
            animationDelay: `${i * 0.08}s`,
          }}
        />
      ))}
    </div>
  );
}
