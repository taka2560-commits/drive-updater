// PC のドライブ容量: the "この PC" drive cards on the disk-usage screen, and the whole-drive breakdown
// (what the analysis could count vs. what it couldn't) shown when a drive itself was analysed.
import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Disc3, HardDrive, RefreshCw, Server, Usb } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { RingGauge, UsageBar } from './DiskGauge';
import { formatBytes, formatDate } from '../lib/format';
import { LEVEL_COLOR, diskLevel, diskTitle, KIND_LABEL, sameRoot, usedBytes, usedPercentLabel, usedRatio } from '../lib/disk';
import type { DiskInfo, UsageSummary } from '../types';

const OPEN_KEY = 'localUpdater.usageDrivesOpen';

const KIND_ICON: Record<DiskInfo['kind'], LucideIcon> = {
  local: HardDrive,
  removable: Usb,
  network: Server,
  optical: Disc3,
  unknown: HardDrive,
};

function loadOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

/** "104.6 GB" → number and unit, so the number can be set large and the unit small. */
function splitBytes(n: number): [string, string] {
  const s = formatBytes(n);
  const i = s.lastIndexOf(' ');
  return i > 0 ? [s.slice(0, i), s.slice(i + 1)] : [s, ''];
}

export function DriveSection({
  disks,
  saved,
  root,
  running,
  onSelect,
}: {
  disks: DiskInfo[];
  saved: UsageSummary[];
  root: string | null;
  /** Root of the analysis in progress, if any. */
  running: string | null;
  onSelect: (root: string) => void;
}) {
  const [open, setOpen] = useState(loadOpen);
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(OPEN_KEY, o ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !o;
    });
  };
  const freeTotal = disks.reduce((s, d) => s + d.free, 0);
  const alerts = disks.filter((d) => diskLevel(d) === 'critical');

  return (
    <section style={{ marginBottom: 12 }}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          width: '100%',
          padding: '2px 0',
          marginBottom: open ? 8 : 0,
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          fontFamily: 'var(--font-sans)',
          textAlign: 'left',
        }}
      >
        {open ? <ChevronDown size={13} color="var(--text-muted)" /> : <ChevronRight size={13} color="var(--text-muted)" />}
        <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--text-secondary)' }}>この PC</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {disks.length} ドライブ · 空き 合計 {formatBytes(freeTotal)}
        </span>
        {alerts.length > 0 && (
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--danger)', marginLeft: 4 }}
            title={alerts.map((d) => `${d.id} ${diskTitle(d)}`).join('、')}
          >
            <AlertTriangle size={12} />
            残りわずか {alerts.length} 件
          </span>
        )}
      </button>
      {open && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 10 }}>
          {disks.map((d) => (
            <DriveCard
              key={d.id}
              disk={d}
              savedAt={saved.find((s) => sameRoot(s.root, d.root))?.scannedAt ?? null}
              active={root !== null && sameRoot(root, d.root)}
              analyzing={running !== null && sameRoot(running, d.root)}
              onSelect={() => onSelect(d.root)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function DriveCard({
  disk,
  savedAt,
  active,
  analyzing,
  onSelect,
}: {
  disk: DiskInfo;
  savedAt: number | null;
  active: boolean;
  analyzing: boolean;
  onSelect: () => void;
}) {
  const [hover, setHover] = useState(false);
  const level = diskLevel(disk);
  const color = LEVEL_COLOR[level];
  const used = usedBytes(disk);
  const [freeNum, freeUnit] = splitBytes(disk.free);
  const KindIcon = KIND_ICON[disk.kind];
  const title = [
    `${disk.id} ${diskTitle(disk)}`,
    `${KIND_LABEL[disk.kind]}${disk.fileSystem ? ` · ${disk.fileSystem}` : ''}`,
    `使用 ${formatBytes(used)} / ${formatBytes(disk.total)}（${usedPercentLabel(disk)}）`,
    `空き ${formatBytes(disk.free)}`,
    analyzing
      ? '分析中です（上の進捗表示から中止できます）'
      : savedAt
        ? 'クリックで分析結果を表示'
        : 'クリックでドライブ全体を分析（数分かかることがあります）',
  ].join('\n');

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={title}
      aria-pressed={active}
      className="lu-drive"
      data-on={active || undefined}
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '12px 14px 12px 12px',
        minWidth: 0,
        textAlign: 'left',
        fontFamily: 'var(--font-sans)',
        background: active ? 'color-mix(in srgb, var(--accent) 6%, var(--surface))' : 'var(--surface)',
        border: `1px solid ${active ? 'var(--accent)' : hover ? 'var(--border)' : 'var(--border-subtle)'}`,
        borderRadius: 'var(--radius-lg)',
        boxShadow: hover ? 'var(--shadow-md)' : 'var(--shadow-xs)',
        transform: hover ? 'translateY(-1px)' : 'none',
        transition:
          'box-shadow var(--dur-base) var(--ease-out), transform var(--dur-base) var(--ease-out), border-color var(--dur-fast) var(--ease-out)',
        cursor: 'pointer',
        overflow: 'hidden',
      }}
    >
      {/* A thin edge in the state colour when the drive needs attention. */}
      {level !== 'ok' && (
        <span aria-hidden className="lu-drive-edge" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: color }} />
      )}
      <RingGauge ratio={usedRatio(disk)} color={color} size={60} label={usedPercentLabel(disk)} caption="使用" title={`${disk.id} 使用率`} />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span
            className="lu-drive-letter"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-soft)',
              color: 'var(--text-accent)',
              flexShrink: 0,
            }}
          >
            {disk.id}
          </span>
          <span
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0,
            }}
          >
            {diskTitle(disk)}
          </span>
          <KindIcon size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }} />
          {disk.system && <Tag>システム</Tag>}
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, marginTop: 6 }}>
          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>空き</span>
          <span
            className="lu-figure"
            style={{
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              lineHeight: 1.1,
              color: level === 'ok' ? 'var(--text-primary)' : color,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {freeNum}
          </span>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>{freeUnit}</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums', marginTop: 1 }}>
          {formatBytes(disk.total)} 中 {formatBytes(used)} 使用
          {disk.fileSystem && <span style={{ color: 'var(--text-muted)' }}> · {disk.fileSystem}</span>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
          {level === 'critical' && (
            <Tag tone="var(--danger)">
              <AlertTriangle size={10} />
              残りわずか
            </Tag>
          )}
          {level === 'warn' && <Tag tone="var(--warning)">空きが少なめ</Tag>}
          {analyzing ? (
            <Tag tone="var(--accent)">
              <RefreshCw size={10} style={{ animation: 'lu-spin 0.8s linear infinite' }} />
              分析中…
            </Tag>
          ) : savedAt ? (
            <Tag>分析済み {formatDate(savedAt).slice(5).replace('-', '/')}</Tag>
          ) : (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--text-accent)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
                opacity: hover || active ? 1 : 0.8,
              }}
            >
              中身を分析
              <ChevronRight size={11} />
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

function Tag({ children, tone }: { children: React.ReactNode; tone?: string }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        fontSize: 10,
        fontWeight: 600,
        padding: '1px 7px',
        borderRadius: 'var(--radius-pill)',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        color: tone ?? 'var(--text-secondary)',
        background: tone ? `color-mix(in srgb, ${tone} 14%, transparent)` : 'var(--surface-hover)',
      }}
    >
      {children}
    </span>
  );
}

/**
 * Whole-drive view: how the drive's used space splits into what the analysis counted and what it
 * couldn't (system files, folders without access, the page/hibernation files), plus the free space.
 */
export function DriveBreakdown({ disk, counted }: { disk: DiskInfo; counted: number }) {
  const used = usedBytes(disk);
  const known = Math.min(counted, used);
  const other = Math.max(0, used - known);
  const level = diskLevel(disk);
  const rows: { color: string; hatched?: boolean; label: string; note: string; bytes: number }[] = [
    { color: 'var(--accent)', label: '分析で集計したファイル', note: '下の一覧に出るもの', bytes: known },
    { color: 'var(--text-muted)', hatched: true, label: '集計できなかった使用領域', note: 'システム・アクセスできないフォルダなど', bytes: other },
    { color: 'var(--surface-hover)', label: '空き', note: disk.kind === 'optical' ? '光学ディスク' : LEVEL_NOTE[level], bytes: disk.free },
  ];
  return (
    <section
      className="lu-card"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        padding: '12px 14px',
        marginBottom: 18,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
        <h2 style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
          ドライブ {disk.id} の内訳
        </h2>
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {formatBytes(disk.total)} 中 {formatBytes(used)} 使用（{usedPercentLabel(disk)}）
        </span>
      </div>
      <UsageBar
        height={10}
        total={disk.total}
        segments={[
          { value: known, color: 'var(--accent)', title: `集計済み ${formatBytes(known)}` },
          { value: other, color: 'var(--text-muted)', hatched: true, title: `集計外 ${formatBytes(other)}` },
        ]}
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 12 }}>
        {rows.map((r) => (
          <div key={r.label} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', minWidth: 0 }}>
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                marginTop: 3,
                flexShrink: 0,
                background: r.hatched ? `repeating-linear-gradient(135deg, ${r.color} 0 2px, transparent 2px 4px)` : r.color,
                border: r.label === '空き' ? '1px solid var(--border)' : 'none',
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span className="lu-figure" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatBytes(r.bytes)}
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  {disk.total > 0 ? `${((r.bytes / disk.total) * 100).toFixed(1)}%` : ''}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{r.label}</div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{r.note}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const LEVEL_NOTE: Record<ReturnType<typeof diskLevel>, string> = {
  ok: '余裕があります',
  warn: '少なくなってきています',
  critical: '残りわずかです。整理をおすすめします',
};
