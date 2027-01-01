import { FolderOpen, SearchX, SlidersHorizontal, Star } from 'lucide-react';
import { Button } from './ui';

interface EmptyStateProps {
  variant: 'folder' | 'search' | 'filter' | 'starred';
  query?: string;
  onPrimary?: () => void;
  onSecondary?: () => void;
}

/** Centered empty-state messaging (spec §5.1). */
export function EmptyState({ variant, query, onPrimary, onSecondary }: EmptyStateProps) {
  const config = {
    folder: {
      Icon: FolderOpen,
      title: 'このフォルダにはファイルがまだありません',
      sub: undefined as string | undefined,
      primary: '再スキャン',
      secondary: undefined as string | undefined,
    },
    search: {
      Icon: SearchX,
      title: `"${query ?? ''}" に一致するファイルが見つかりません`,
      sub: undefined,
      primary: '検索をクリア',
      secondary: 'すべて表示',
    },
    filter: {
      Icon: SlidersHorizontal,
      title: 'フィルタ条件に一致するファイルがありません',
      sub: '種別・表示期間の絞り込みで、すべてのファイルが除外されています',
      primary: 'すべて表示（絞り込みを解除）',
      secondary: undefined as string | undefined,
    },
    starred: {
      Icon: Star,
      title: 'スター付きファイルはまだありません',
      sub: 'ファイル名横の ☆ をクリックして追加できます',
      primary: undefined,
      secondary: undefined,
    },
  }[variant];

  return (
    <div
      className="lu-empty"
      data-word={variant === 'search' ? 'NOT FOUND' : variant === 'starred' ? 'NO STARS' : 'NO FILES'}
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: 40,
        textAlign: 'center',
        background: 'var(--bg-app)',
      }}
    >
      <config.Icon size={44} color="var(--text-muted)" />
      <div style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 500, maxWidth: 320, lineHeight: 1.6 }}>
        {config.title}
      </div>
      {config.sub && (
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 320, lineHeight: 1.6 }}>
          {config.sub}
        </div>
      )}
      {(config.primary || config.secondary) && (
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          {config.primary && (
            <Button variant="primary" size="md" onClick={onPrimary}>
              {config.primary}
            </Button>
          )}
          {config.secondary && (
            <Button variant="secondary" size="md" onClick={onSecondary}>
              {config.secondary}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
