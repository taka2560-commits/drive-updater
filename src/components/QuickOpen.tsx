import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Folder, Loader2 } from 'lucide-react';
import { useStore } from '../storeContext';
import { FileTypeBadge } from './FileTypeBadge';
import { formatBytes, formatRelativeTime } from '../lib/format';
import { dirName, locationLabel, relativeTo, trimTrailingSep } from '../lib/paths';
import { search as searchEntries, type IndexEntry } from '../../electron/searchMatch';
import type { FileEntry, FolderDef, QuickSearchHit } from '../types';

const RECENT_COUNT = 15;

function toHit(f: FileEntry): QuickSearchHit {
  return { path: f.path, name: f.name, modifiedAt: f.modifiedAt, sizeBytes: f.sizeBytes, isDir: f.isDir, ranges: [] };
}

/** "ドキュメント › 図面" for a path inside a watched folder (deepest match). */
function whereLabel(folders: FolderDef[], p: string): string {
  const f = folders
    .filter((x) => relativeTo(x.path, p) !== null)
    .sort((a, b) => b.path.length - a.path.length)[0];
  return f ? locationLabel(f.label, f.path, p) : trimTrailingSep(dirName(p));
}

function Highlighted({ name, ranges }: { name: string; ranges: [number, number][] }) {
  if (ranges.length === 0) return <>{name}</>;
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [s, e] of ranges) {
    if (s > at) parts.push(name.slice(at, s));
    parts.push(
      <mark key={s} style={{ background: 'var(--accent-soft-2)', color: 'inherit', borderRadius: 2, padding: '0 1px' }}>
        {name.slice(s, e)}
      </mark>,
    );
    at = e;
  }
  if (at < name.length) parts.push(name.slice(at));
  return <>{parts}</>;
}

/** Ctrl+K: find any file in the watched folders (all depths) by part of its name or folder. */
export function QuickOpen({ onClose }: { onClose: () => void }) {
  const { folders, excludeKeywords, allFiles, revealFile } = useStore();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; hits: QuickSearchHit[]; indexing: boolean } | null>(null);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  const recent = useMemo(
    () =>
      allFiles
        .filter((f) => !f.isDir)
        .sort((a, b) => b.modifiedAt - a.modifiedAt)
        .slice(0, RECENT_COUNT)
        .map(toHit),
    [allFiles],
  );

  // Browser preview: search the loaded sample files with the same ranking.
  const sampleIndex = useMemo<IndexEntry[]>(
    () =>
      allFiles.map((f) => ({
        path: f.path,
        name: f.name,
        pathLower: f.path.toLowerCase(),
        nameLower: f.name.toLowerCase(),
        modifiedAt: f.modifiedAt,
        sizeBytes: f.sizeBytes,
        isDir: f.isDir,
      })),
    [allFiles],
  );

  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    const api = window.localUpdater;
    let cancelled = false;
    let timer: number | undefined;
    const run = () => {
      if (!api) {
        setFound({ query: q, hits: searchEntries(sampleIndex, q), indexing: false });
        return;
      }
      api
        .quickSearch(q, folders.map((f) => f.path), excludeKeywords)
        .then((res) => {
          if (cancelled) return;
          setFound({ query: q, hits: res.results, indexing: res.indexing });
          // While the index is still being built, ask again to pick up newly found files.
          if (res.indexing) timer = window.setTimeout(run, 600);
        })
        .catch(() => {});
    };
    timer = window.setTimeout(run, 60); // light debounce while typing
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q, folders, excludeKeywords, sampleIndex]);

  const showingRecent = !q;
  const hits = showingRecent ? recent : found?.query === q ? found.hits : (found?.hits ?? []);
  const indexing = !showingRecent && found?.indexing === true;
  const searching = !showingRecent && found?.query !== q;
  const cur = Math.min(active, Math.max(0, hits.length - 1));

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${cur}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [cur]);

  const act = (hit: QuickSearchHit, how: 'open' | 'folder' | 'reveal') => {
    onClose();
    if (how === 'reveal') revealFile(hit.path);
    else if (how === 'folder') void window.localUpdater?.showInFolder(hit.path);
    else void window.localUpdater?.openPath(hit.path);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // The global shortcuts must not see keys typed here.
    e.stopPropagation();
    if (e.nativeEvent.isComposing || e.keyCode === 229) return; // IME owns Enter/Esc while composing
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length === 0) return;
      setActive((cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = hits[cur];
      if (!hit) return;
      act(hit, e.ctrlKey || e.metaKey ? 'reveal' : e.shiftKey ? 'folder' : 'open');
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="lu-overlay"
      onMouseDown={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--surface-overlay)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingTop: '12vh',
        zIndex: 250,
        animation: 'lu-expand 120ms ease-out',
      }}
    >
      <div
        role="dialog"
        className="lu-dialog lu-quick"
        aria-label="クイック検索"
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          width: 620,
          maxWidth: '92vw',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-lg)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '70vh',
        }}
      >
        <div className="lu-quick-field" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
          {searching || indexing ? (
            <Loader2 size={16} color="var(--accent)" style={{ animation: 'lu-spin 0.8s linear infinite', flexShrink: 0 }} />
          ) : (
            <Search size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          )}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="ファイル名やフォルダ名の一部を入力（スペース区切りで絞り込み）"
            aria-label="クイック検索"
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: 15,
              fontFamily: 'var(--font-sans)',
            }}
          />
        </div>

        <div ref={listRef} role="listbox" className="lu-rows" style={{ overflowY: 'auto', padding: 6, flex: 1 }}>
          {showingRecent && hits.length > 0 && <SectionLabel>最近更新したファイル</SectionLabel>}
          {hits.map((h, i) => (
            <div
              key={h.path}
              data-idx={i}
              className="lu-row lu-tall"
              data-on={i === cur || undefined}
              role="option"
              aria-selected={i === cur}
              onMouseMove={() => i !== cur && setActive(i)}
              onClick={(e) => act(h, e.ctrlKey || e.metaKey ? 'reveal' : e.shiftKey ? 'folder' : 'open')}
              title={h.path}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '7px 10px',
                borderRadius: 'var(--radius-md)',
                cursor: 'pointer',
                background: i === cur ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              {h.isDir ? (
                <Folder size={20} color="var(--text-brand)" style={{ flexShrink: 0 }} />
              ) : (
                <FileTypeBadge ext={h.name.includes('.') ? h.name.slice(h.name.lastIndexOf('.') + 1) : ''} size={22} showLabel={false} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <Highlighted name={h.name} ranges={h.ranges} />
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {whereLabel(folders, h.path)}
                </div>
              </div>
              <span className="lu-num" style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {formatRelativeTime(h.modifiedAt)}
                {!h.isDir && <span style={{ display: 'block' }}>{formatBytes(h.sizeBytes)}</span>}
              </span>
            </div>
          ))}
          {hits.length === 0 && (
            <div style={{ padding: '22px 12px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
              {showingRecent
                ? '入力すると、監視中フォルダのすべての階層から探します'
                : searching || indexing
                  ? '探しています…'
                  : `「${q}」に一致するファイルはありません`}
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 14,
            flexWrap: 'wrap',
            padding: '8px 16px',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 11,
            color: 'var(--text-muted)',
          }}
        >
          <Hint k="Enter">開く</Hint>
          <Hint k="Shift+Enter">保存場所を開く</Hint>
          <Hint k="Ctrl+Enter">アプリ内で表示</Hint>
          <Hint k="Esc">閉じる</Hint>
          {indexing && <span style={{ marginLeft: 'auto', color: 'var(--accent)' }}>索引を作成中…（結果が増えることがあります）</span>}
        </div>
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 10.5, color: 'var(--text-muted)', padding: '6px 10px 4px', letterSpacing: '0.06em' }}>{children}</div>;
}

function Hint({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <span>
      <kbd
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 10.5,
          padding: '1px 5px',
          borderRadius: 4,
          border: '1px solid var(--border)',
          color: 'var(--text-secondary)',
          marginRight: 4,
        }}
      >
        {k}
      </kbd>
      {children}
    </span>
  );
}
