import { useEffect, useRef, useState } from 'react';
import { Monitor, FileText, Download, Folder, Plus, RefreshCw, Calendar, Star, HardDrive, AlertTriangle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useStore } from '../storeContext';
import type { FolderKey, PeriodFilter } from '../types';
import { THEMES, THEME_LABELS, THEME_ORDER } from '../theme/tokens';
import { useDisks } from '../lib/useDisks';
import { LEVEL_COLOR, diskLevel, diskTitle, usedBytes, usedPercentLabel } from '../lib/disk';
import { formatBytes } from '../lib/format';
import { UsageBar } from './DiskGauge';
import { Plate } from './midnight/Plate';
import { colourShift } from '../lib/motion';

const FOLDER_ICONS: Record<string, LucideIcon> = {
  desktop: Monitor,
  documents: FileText,
  downloads: Download,
  folder: Folder,
};

const PERIODS: { id: PeriodFilter; label: string }[] = [
  { id: '1d', label: '24 時間' },
  { id: '7d', label: '1 週間' },
  { id: '14d', label: '2 週間' },
  { id: '30d', label: '1 か月' },
  { id: 'all', label: 'すべて' },
];

// Night's accent is a yellow very close to Midnight's, so Night is shown by its blue instead.
const THEME_SWATCHES = THEME_ORDER.map((id) => ({
  id,
  color: id === 'night' || id === 'midnight' ? THEMES[id].primary : THEMES[id].accent,
  label: THEME_LABELS[id].split(' ')[0],
}));

export function Sidebar() {
  const {
    activeFolder,
    setActiveFolder,
    starredFiles,
    folderCounts,
    screen,
    setScreen,
    folders,
    addCustomFolder,
    periodFilter,
    setPeriodFilter,
    theme,
    setTheme,
    viewMode,
  } = useStore();
  // The calendar pages through months itself, so the period list doesn't apply there.
  const periodIgnored = screen === 'main' && viewMode === 'calendar';

  const standard = folders.filter((f) => f.isStandard);
  const custom = folders.filter((f) => !f.isStandard);
  const countFor = (key: FolderKey) => folderCounts[key] ?? 0;
  const starredCount = starredFiles.length;

  const goFolder = (key: FolderKey) => {
    setActiveFolder(key);
    setScreen('main');
  };

  const isFolderActive = (key: FolderKey) => screen === 'main' && activeFolder === key;

  const handleAdd = async () => {
    const api = window.localUpdater;
    if (api?.selectFolder) {
      const result = await api.selectFolder();
      if (result) addCustomFolder(result.name, result.path);
    }
  };

  return (
    <aside
      className="lu-side"
      style={{
        width: 'var(--sidebar-width)',
        background: 'var(--bg-sidebar)',
        borderRight: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      {/* Brand strip */}
      <div
        className="lu-brand"
        style={{
          padding: '16px 14px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <span
          style={{
            width: 18,
            height: 18,
            borderRadius: 5,
            background: 'var(--accent)',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--text-on-accent)',
          }}
        >
          <RefreshCw size={11} strokeWidth={2.25} />
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '0.01em' }}>
            LocalUpdater
          </span>
          <span style={{ fontSize: 10.5, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
            最近更新されたファイル
          </span>
        </div>
      </div>

      {/* Folders + Period */}
      <div style={{ padding: '12px 8px', flex: 1, overflow: 'auto' }}>
        {/* Section: 監視中フォルダ */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 8px 6px',
          }}
        >
          <SectionLabel>監視中フォルダ</SectionLabel>
          <button
            onClick={handleAdd}
            title="フォルダを追加"
            style={{
              width: 20,
              height: 20,
              borderRadius: 3,
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
            }}
          >
            <Plus size={13} />
          </button>
        </div>
        <div className="lu-plates lu-nav">
        <Plate at={`${screen}/${activeFolder}`} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {standard.map((f) => (
            <SidebarItem
              key={f.key}
              Icon={FOLDER_ICONS[f.icon] ?? Folder}
              label={f.label}
              count={countFor(f.key)}
              selected={isFolderActive(f.key)}
              onClick={() => goFolder(f.key)}
            />
          ))}
          {custom.map((f) => (
            <SidebarItem
              key={f.key}
              Icon={Folder}
              label={f.label}
              count={countFor(f.key)}
              selected={isFolderActive(f.key)}
              onClick={() => goFolder(f.key)}
            />
          ))}
        </div>

        <div style={{ marginTop: 10 }}>
          <SidebarItem
            Icon={Star}
            label="スター付き"
            count={starredCount}
            selected={screen === 'starred'}
            onClick={() => setScreen('starred')}
          />
          <SidebarItem
            Icon={HardDrive}
            label="容量分析"
            selected={screen === 'usage'}
            onClick={() => setScreen('usage')}
          />
        </div>
        </div>

        {/* Section: 表示期間 */}
        <div style={{ marginTop: 18, padding: '4px 8px 6px' }}>
          <SectionLabel>表示期間</SectionLabel>
          {periodIgnored && (
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.5 }}>
              カレンダーでは全期間を表示します
            </div>
          )}
        </div>
        <div className="lu-plates lu-periods" style={{ display: 'flex', flexDirection: 'column', gap: 1, opacity: periodIgnored ? 0.45 : 1 }}>
          <Plate at={periodFilter} outline />
          {PERIODS.map((p) => (
            <SidebarItem
              key={p.id}
              Icon={Calendar}
              label={p.label}
              selected={periodFilter === p.id}
              onClick={() => setPeriodFilter(p.id)}
            />
          ))}
        </div>
      </div>

      <SystemDiskMeter onOpen={() => setScreen('usage')} />

      {/* Theme footer */}
      <div
        className="lu-themes"
        style={{
          padding: '10px 12px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span
          style={{
            fontSize: 10,
            color: 'var(--text-muted)',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            marginRight: 4,
          }}
        >
          テーマ
        </span>
        {THEME_SWATCHES.map((t) => (
          <button
            key={t.id}
            className="lu-swatch"
            aria-pressed={theme === t.id}
            onClick={() => setTheme(t.id)}
            title={t.label}
            aria-label={t.label}
            style={{
              width: 18,
              height: 18,
              borderRadius: '50%',
              background: t.color,
              border: theme === t.id ? '2px solid var(--text-primary)' : '2px solid transparent',
              outline: theme === t.id ? '1px solid var(--accent)' : 'none',
              outlineOffset: 1,
              cursor: 'pointer',
              padding: 0,
            }}
          />
        ))}
      </div>
    </aside>
  );
}

/** The system drive's free space, always in view; warns when another drive is nearly full too. */
function SystemDiskMeter({ onOpen }: { onOpen: () => void }) {
  const { disks } = useDisks();
  const [hover, setHover] = useState(false);
  if (!disks || disks.length === 0) return null;
  const sys = disks.find((d) => d.system) ?? disks[0];
  const level = diskLevel(sys);
  const color = LEVEL_COLOR[level];
  const others = disks.filter((d) => d !== sys && diskLevel(d) === 'critical');
  const title = [
    `${sys.id} ${diskTitle(sys)}: 空き ${formatBytes(sys.free)} / ${formatBytes(sys.total)}`,
    ...others.map((d) => `⚠ ${d.id} ${diskTitle(d)} は残りわずか（空き ${formatBytes(d.free)}）`),
    'クリックで容量分析を開く',
  ].join('\n');
  return (
    <button
      type="button"
      className="lu-meter"
      onClick={onOpen}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={title}
      style={{
        display: 'block',
        width: '100%',
        padding: '9px 14px 10px',
        background: hover ? 'var(--surface-hover)' : 'transparent',
        border: 'none',
        borderTop: '1px solid var(--border-subtle)',
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: 'var(--font-sans)',
        transition: 'background var(--dur-fast) var(--ease-out)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, fontSize: 11 }}>
        <HardDrive size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)' }}>{sys.id}</span>
        <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
          空き {formatBytes(sys.free)}
        </span>
        <span style={{ flex: 1 }} />
        {others.length > 0 && <AlertTriangle size={12} color="var(--danger)" style={{ flexShrink: 0 }} />}
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10.5,
            fontWeight: 600,
            color: level === 'ok' ? 'var(--text-muted)' : color,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {usedPercentLabel(sys)}
        </span>
      </div>
      <UsageBar height={4} total={sys.total} segments={[{ value: usedBytes(sys), color }]} />
    </button>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <span
      style={{
        fontSize: 10,
        color: 'var(--text-muted)',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        fontWeight: 600,
      }}
    >
      {children}
    </span>
  );
}

function SidebarItem({
  Icon,
  label,
  count,
  selected = false,
  onClick,
}: {
  Icon: LucideIcon;
  label: string;
  count?: number;
  selected?: boolean;
  onClick?: () => void;
}) {
  const [hover, setHover] = useState(false);
  const countRef = useRef<HTMLSpanElement>(null);
  const lastCount = useRef(count);
  useEffect(() => {
    if (lastCount.current !== count) colourShift(countRef.current);
    lastCount.current = count;
  }, [count]);
  return (
    <button
      type="button"
      className="lu-nav-item"
      data-plate-on={selected || undefined}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        width: '100%',
        height: 28,
        padding: '0 8px',
        borderRadius: 'var(--radius-md)',
        background: selected ? 'var(--accent-soft)' : hover ? 'var(--surface-hover)' : 'transparent',
        border: 'none',
        position: 'relative',
        color: selected ? 'var(--text-accent)' : 'var(--text-primary)',
        fontFamily: 'var(--font-sans)',
        fontSize: 13,
        fontWeight: selected ? 600 : 500,
        letterSpacing: '0.01em',
        textAlign: 'left',
        cursor: 'pointer',
        transition: 'background var(--dur-fast) var(--ease-out)',
      }}
    >
      {selected && (
        <span
          aria-hidden
          className="lu-nav-bar"
          style={{
            position: 'absolute',
            left: 0,
            top: 4,
            bottom: 4,
            width: 2,
            borderRadius: 2,
            background: 'var(--accent)',
          }}
        />
      )}
      <span style={{ color: selected ? 'var(--accent)' : 'var(--text-muted)', display: 'inline-flex' }}>
        <Icon size={14} />
      </span>
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {label}
      </span>
      {count !== undefined && (
        <span
          ref={countRef}
          className="lu-count"
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: selected ? 'var(--text-accent)' : 'var(--text-muted)',
            opacity: 0.85,
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}
