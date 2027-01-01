import { useEffect, useState } from 'react';
import { Palette, Filter, FolderPlus, Info, Check, Folder, Plus, X, ExternalLink, Power, Download, RefreshCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '../components/ui';
import { useStore } from '../storeContext';
import { THEMES, THEME_LABELS, THEME_ORDER, THEME_SUBTITLES, type ThemeName } from '../theme/tokens';
import { MOTION_LEVELS, setMotion, useMotionSettings } from '../lib/motion';
import { Plate } from '../components/midnight/Plate';
import type { SettingsTab, UpdateState } from '../types';
import { useUpdateState } from '../lib/useUpdate';
import { formatDateTime } from '../lib/format';

const TABS: { key: SettingsTab; label: string; Icon: LucideIcon }[] = [
  { key: 'appearance', label: '外観', Icon: Palette },
  { key: 'behavior', label: '動作', Icon: Power },
  { key: 'exclude', label: 'スキャン除外', Icon: Filter },
  { key: 'folders', label: '追加フォルダ', Icon: FolderPlus },
  { key: 'about', label: 'アプリ情報', Icon: Info },
];

export function SettingsContent() {
  const { settingsTab, setSettingsTab } = useStore();

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
      {/* Settings nav column */}
      <div
        style={{
          width: 180,
          flexShrink: 0,
          background: 'var(--surface)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          padding: '14px 0',
        }}
      >
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: 'var(--text-muted)',
            letterSpacing: '0.08em',
            padding: '0 18px 6px',
            textTransform: 'uppercase',
          }}
        >
          設定項目
        </div>
        <div className="lu-plates lu-settings-nav">
        <Plate at={settingsTab} />
        {TABS.map((t) => {
          const active = settingsTab === t.key;
          return (
            <div
              key={t.key}
              className="lu-nav-item"
              data-plate-on={active || undefined}
              onClick={() => setSettingsTab(t.key)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setSettingsTab(t.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '0 18px',
                height: 36,
                fontSize: 13,
                cursor: 'pointer',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                background: active ? 'var(--bg-app)' : 'transparent',
                borderLeft: active ? '3px solid var(--accent)' : '3px solid transparent',
                boxSizing: 'border-box',
              }}
            >
              <t.Icon size={15} color={active ? 'var(--accent)' : 'currentColor'} />
              {t.label}
            </div>
          );
        })}
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 36px' }}>
        {settingsTab === 'appearance' && <AppearanceTab />}
        {settingsTab === 'behavior' && <BehaviorTab />}
        {settingsTab === 'exclude' && <ExcludeTab />}
        {settingsTab === 'folders' && <FoldersTab />}
        {settingsTab === 'about' && <AboutTab />}
      </div>
    </div>
  );
}

function AppearanceTab() {
  const { theme, setTheme } = useStore();
  return (
    <>
      <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px' }}>外観</h1>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 28px' }}>
        アプリケーションの配色テーマを調整します。
      </p>

      <div style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-brand)', margin: '0 0 4px' }}>
          テーマ <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>— {THEME_ORDER.length}つから選択</span>
        </h2>
        <p style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '0 0 12px' }}>
          クリックで即座にアプリ全体の配色が切り替わります。
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          {THEME_ORDER.map((t) => (
            <ThemeCard key={t} name={t} selected={theme === t} onSelect={() => setTheme(t)} />
          ))}
        </div>
      </div>

      {theme === 'midnight' && <MotionRows />}
    </>
  );
}

/** How much the Midnight theme moves. The other themes have nothing to set here. */
function MotionRows() {
  const { level, drift } = useMotionSettings();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 640 }}>
      <div className="lu-setrow" style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <span style={{ flex: '1 1 260px' }}>
          <b>動きの強さ</b>
          <small>
            「ひかえめ」は、押した手ごたえと札の滑りなどの短い動きだけです。「すべて」にすると、画面を移る時の帯も出ます。
          </small>
        </span>
        <div role="radiogroup" aria-label="動きの強さ" className="lu-plates lu-tabs">
          <Plate at={level} />
          {MOTION_LEVELS.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={level === m.id}
              data-plate-on={level === m.id || undefined}
              onClick={() => setMotion({ level: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <SwitchRow
        label="背景の字を流す"
        note={level === 'off' ? '動きの強さが「なし」の間は止まります。' : 'この窓が前にある時だけ、ゆっくり動きます。'}
        checked={drift}
        disabled={level === 'off'}
        onChange={(v) => setMotion({ drift: v })}
      />
    </div>
  );
}

function ThemeCard({ name, selected, onSelect }: { name: ThemeName; selected: boolean; onSelect: () => void }) {
  const tk = THEMES[name];
  const swatches = [tk.primary, tk.secondary, tk.accent, tk.bg];
  return (
    <div
      className="lu-theme"
      data-on={selected || undefined}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onSelect()}
      style={{
        flex: 1,
        background: 'var(--surface)',
        border: selected ? '2px solid var(--accent)' : '1px solid var(--border)',
        borderRadius: 8,
        padding: 14,
        cursor: 'pointer',
        position: 'relative',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      {selected && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            width: 16,
            height: 16,
            borderRadius: '50%',
            background: 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Check size={10} color="var(--bg-app)" />
        </div>
      )}
      {name === 'midnight' && !selected && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            background: '#F5563D',
            color: '#fff',
            fontSize: 9,
            fontWeight: 700,
            padding: '2px 6px',
            borderRadius: 9999,
            letterSpacing: '0.04em',
          }}
        >
          NEW
        </div>
      )}
      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
        {swatches.map((c, i) => (
          <div
            key={i}
            style={{
              width: 18,
              height: 18,
              borderRadius: 4,
              background: c,
              border: i === 3 ? '1px solid var(--border)' : 'none',
            }}
          />
        ))}
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, color: selected ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
        {THEME_LABELS[name]}
      </div>
      <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginTop: 2 }}>{THEME_SUBTITLES[name]}</div>
    </div>
  );
}

function ExcludeTab() {
  const { excludeKeywords, addExclude, removeExclude } = useStore();
  const [draft, setDraft] = useState('');
  return (
    <>
      <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px' }}>スキャン除外</h1>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 24px' }}>
        ファイル名・フォルダ名がこれらと一致する項目を一覧から除外します（例: node_modules, dist）。
      </p>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          padding: 10,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 6,
          maxWidth: 560,
        }}
      >
        {excludeKeywords.map((kw) => (
          <span
            key={kw}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 8px 3px 10px',
              background: 'var(--bg-app)',
              border: '1px solid var(--border)',
              borderRadius: 9999,
              fontSize: 11,
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            {kw}
            <button
              onClick={() => removeExclude(kw)}
              aria-label={`${kw} を削除`}
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'inline-flex', color: 'var(--text-muted)' }}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter while the IME is composing only confirms the conversion.
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === 'Enter') {
              addExclude(draft);
              setDraft('');
            }
          }}
          placeholder="+ 追加..."
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-secondary)',
            fontSize: 11,
            padding: '3px 8px',
            outline: 'none',
            fontFamily: 'var(--font-mono)',
            minWidth: 90,
            flex: 1,
          }}
        />
      </div>
    </>
  );
}

function FoldersTab() {
  const { folders, addCustomFolder, removeCustomFolder } = useStore();
  const custom = folders.filter((f) => !f.isStandard);

  const handleAdd = async () => {
    const api = window.localUpdater;
    if (api?.selectFolder) {
      const result = await api.selectFolder();
      if (result) addCustomFolder(result.name, result.path);
    }
  };

  return (
    <>
      <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px' }}>追加フォルダ</h1>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 24px' }}>
        サイドバーに表示するカスタムフォルダ。
      </p>
      {custom.length > 0 && (
        <div className="lu-card" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', maxWidth: 560, marginBottom: 10 }}>
          {custom.map((f, i) => (
            <div
              key={f.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '10px 14px',
                borderBottom: i === custom.length - 1 ? 'none' : '1px solid var(--border)',
                gap: 12,
              }}
            >
              <Folder size={15} color="var(--text-brand)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{f.label}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{f.path}</div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => removeCustomFolder(f.key)}>削除</Button>
            </div>
          ))}
        </div>
      )}
      <div style={{ marginTop: 10 }}>
        <Button variant="primary" size="md" Icon={Plus} onClick={handleAdd}>フォルダを追加</Button>
      </div>
    </>
  );
}

function BehaviorTab() {
  const api = window.localUpdater;
  const [settings, setSettings] = useState<{ tray: boolean; autoStart: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api?.getAppSettings().then((s) => {
      if (!cancelled) setSettings(s);
    });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const change = async (patch: { tray?: boolean; autoStart?: boolean }) => {
    if (!api || saving) return;
    setSaving(true);
    try {
      setSettings(await api.setAppSettings(patch));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px' }}>動作</h1>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 24px' }}>
        ウィンドウを閉じたときの動きと、PC 起動時の自動起動を設定します。
      </p>
      {!api && <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>デスクトップアプリでのみ設定できます。</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 560 }}>
        <SwitchRow
          label="× で閉じたらタスクトレイに残す"
          note="閉じても裏で動き続け、トレイのアイコンから再表示や最近のファイルを開けます。完全に終了するにはトレイのアイコンを右クリック →「終了」。"
          checked={settings?.tray ?? false}
          disabled={!settings || saving}
          onChange={(v) => void change({ tray: v })}
        />
        <SwitchRow
          label="Windows 起動時に自動で起動"
          note={
            settings && !settings.tray
              ? 'サインイン時に起動します（トレイに残す設定がオフのため、ウィンドウを開いた状態で起動します）。'
              : 'サインイン時にタスクトレイで静かに起動します。'
          }
          checked={settings?.autoStart ?? false}
          disabled={!settings || saving}
          onChange={(v) => void change({ autoStart: v })}
        />
      </div>
    </>
  );
}

function SwitchRow({
  label,
  note,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  note: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className="lu-setrow"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 14,
        padding: '14px 16px',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 8,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <span style={{ flex: 1 }}>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>{label}</span>
        <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{note}</span>
      </span>
      <button
        type="button"
        role="switch"
        className="lu-switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        style={{
          flexShrink: 0,
          width: 38,
          height: 22,
          borderRadius: 11,
          border: 'none',
          padding: 2,
          background: checked ? 'var(--accent)' : 'var(--border)',
          cursor: disabled ? 'default' : 'pointer',
          transition: 'background var(--dur-fast) var(--ease-out)',
          marginTop: 2,
        }}
      >
        <span
          style={{
            display: 'block',
            width: 18,
            height: 18,
            borderRadius: '50%',
            background: 'var(--surface)',
            transform: checked ? 'translateX(16px)' : 'translateX(0)',
            transition: 'transform var(--dur-fast) var(--ease-out)',
          }}
        />
      </button>
    </label>
  );
}

function updateText(u: UpdateState): string {
  switch (u.state) {
    case 'unsupported':
      return '開発版のため自動更新はありません。';
    case 'idle':
      return '起動後しばらくすると、新しいバージョンを自動で確認します。';
    case 'checking':
      return '新しいバージョンを確認しています…';
    case 'none':
      return `最新のバージョンです（${formatDateTime(u.checkedAt)} に確認）。`;
    case 'available':
      return `v${u.version} が見つかりました。ダウンロードしています…`;
    case 'downloading':
      return `v${u.version} をダウンロード中… ${u.percent}%`;
    case 'downloaded':
      return `v${u.version} の準備ができました。再起動すると更新されます。`;
    case 'error':
      return `更新を確認できませんでした（${u.message.split('\n')[0].slice(0, 120)}）。`;
  }
}

function UpdatePanel() {
  const update = useUpdateState();
  const api = window.localUpdater;
  const busy = update.state === 'checking' || update.state === 'available' || update.state === 'downloading';
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
        padding: '10px 12px',
        margin: '0 0 16px',
        background: 'var(--bg-app)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        fontSize: 12,
        color: 'var(--text-secondary)',
      }}
    >
      <span style={{ flex: 1, minWidth: 200 }}>{updateText(update)}</span>
      {update.state === 'downloaded' ? (
        <Button variant="primary" size="sm" Icon={Download} onClick={() => void api?.installUpdate()}>
          再起動して更新
        </Button>
      ) : (
        update.state !== 'unsupported' && (
          <Button variant="secondary" size="sm" Icon={RefreshCw} disabled={busy} onClick={() => void api?.checkForUpdate()}>
            更新を確認
          </Button>
        )
      )}
    </div>
  );
}

function AboutTab() {
  return (
    <>
      <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px' }}>アプリ情報</h1>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 24px' }}>
        LocalUpdater について。
      </p>
      <div className="lu-card" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 20, maxWidth: 480, boxShadow: 'var(--shadow-sm)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FolderPlus size={20} color="var(--bg-app)" />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>LocalUpdater</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>バージョン {__APP_VERSION__}</div>
          </div>
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7, margin: '0 0 16px' }}>
          ローカルの特定フォルダをスキャンして「最近更新されたファイル」を一覧表示する
          デスクトップアプリ。Electron + React 19 で動作します。
        </p>
        <UpdatePanel />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            size="md"
            Icon={ExternalLink}
            onClick={() => window.localUpdater?.openExternal('https://github.com/taka2560-commits/drive-updater/releases')}
          >
            リリースページ
          </Button>
          <Button
            variant="ghost"
            size="md"
            Icon={ExternalLink}
            onClick={() => window.localUpdater?.openExternal('https://github.com/taka2560-commits/drive-updater')}
          >
            GitHub で見る
          </Button>
        </div>
      </div>
    </>
  );
}
