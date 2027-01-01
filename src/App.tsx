import { useEffect, useRef, useState } from 'react';
import { StoreProvider } from './store';
import { useStore } from './storeContext';
import { Window } from './components/Window';
import { Sidebar } from './components/Sidebar';
import { Toolbar } from './components/Toolbar';
import { FilterBar } from './components/FilterBar';
import { BreadcrumbBar } from './components/BreadcrumbBar';
import { StatusBar } from './components/StatusBar';
import { ConfirmDialog } from './components/ConfirmDialog';

import { FileTable, Skeleton } from './components/FileTable';
import { FileGroupList } from './components/FileGroupList';
import { CalendarView } from './components/CalendarView';
import { BulkActionBar } from './components/BulkActionBar';
import { DetailPane } from './components/DetailPane';
import { EmptyState } from './components/EmptyState';
import { StarredContent } from './screens/StarredScreen';
import { SettingsContent } from './screens/SettingsScreen';
import { UsageContent } from './screens/UsageScreen';
import { QuickOpen } from './components/QuickOpen';
import { UpdateBanner } from './components/UpdateBanner';
import { Backdrop } from './components/midnight/Backdrop';
import { CutBand } from './components/midnight/ScreenCut';
import { Launcher } from './components/midnight/Launcher';
import { Toaster } from './components/midnight/Toaster';
import { useArrivals } from './lib/useArrivals';
import { useHoldToLaunch, type LauncherPoint } from './lib/useHoldToLaunch';
import { useScreenCut } from './lib/useScreenCut';
import { play } from './lib/motion';

function Shell() {
  const store = useStore();
  const searchRef = useRef<HTMLInputElement>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const midnight = store.theme === 'midnight';
  const { shown: screen, cut, uncover, finish } = useScreenCut(store.screen);
  const { arrived, expectNews } = useArrivals();
  const [launcher, setLauncher] = useState<LauncherPoint | null>(null);
  useHoldToLaunch(setLauncher, midnight && !launcher && !quickOpen && !store.pendingDelete);
  const rescan = () => {
    expectNews();
    store.rescan();
  };

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing =
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      const mod = e.metaKey || e.ctrlKey;

      // While the delete dialog or the quick search is open it owns the keyboard.
      if (store.pendingDelete || quickOpen) return;
      // Keys pressed while a Japanese IME is composing belong to the IME (Enter confirms, Esc cancels).
      if (e.isComposing || e.keyCode === 229) return;

      if (e.key === 'Escape') {
        if (store.searchQuery) store.setSearchQuery('');
        else if (store.selectedPaths.size > 0) store.clearSelection();
        (document.activeElement as HTMLElement)?.blur?.();
        return;
      }

      if (mod && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setQuickOpen(true);
        return;
      }
      if (mod && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        store.setScreen('main');
        searchRef.current?.focus();
        return;
      }
      if (mod && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        rescan();
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        store.setScreen('settings');
        return;
      }

      if (typing) return;

      if (e.key === '/') {
        e.preventDefault();
        store.setScreen('main');
        searchRef.current?.focus();
        return;
      }

      if (mod && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        if (store.selectedPath) store.toggleStar(store.selectedPath);
        return;
      }

      // Backspace = delete is a macOS habit; on Windows it's too easy to hit by accident.
      if ((e.key === 'Delete' || (store.isMac && e.key === 'Backspace')) && store.screen === 'main') {
        const targets = [...store.selectedPaths];
        if (targets.length > 0) {
          e.preventDefault();
          store.requestDelete(targets);
        }
        return;
      }

      // Enter opens the selected file (skipped when a button has focus: Enter should press it).
      if (
        e.key === 'Enter' &&
        target.tagName !== 'BUTTON' &&
        store.screen === 'main' &&
        store.viewMode === 'list' &&
        store.selectedFile &&
        store.selectedPaths.size === 1
      ) {
        e.preventDefault();
        if (store.selectedFile.isDir) store.browseInto(store.selectedFile.path);
        else window.localUpdater?.openPath(store.selectedFile.path);
        return;
      }

      if (e.key === 'F2' && store.selectedPath && store.viewMode === 'list') {
        e.preventDefault();
        store.setEditingPath(store.selectedPath);
        return;
      }

      if (store.viewMode !== 'list') return;

      if (store.screen === 'main' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const list = store.filteredFiles;
        if (list.length === 0) return;
        const idx = list.findIndex((f) => f.path === store.selectedPath);
        let next = e.key === 'ArrowDown' ? idx + 1 : idx - 1;
        if (idx === -1) next = 0;
        next = Math.max(0, Math.min(list.length - 1, next));
        store.setSelected(list[next].path);
        return;
      }

      if (e.key === ' ' && store.screen === 'main') {
        e.preventDefault();
        store.setSelected(store.selectedPath ? null : (store.filteredFiles[0]?.path ?? null));
      }
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <Window title="LocalUpdater">
        <Sidebar />
        <main className="lu-main" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg-app)' }}>
          {midnight && <Backdrop />}
          <Toolbar
            searchRef={searchRef}
            onQuickOpen={() => setQuickOpen(true)}
            onRescan={rescan}
            onLaunch={midnight ? setLauncher : undefined}
          />
          {screen === 'main' && <MainContent arrived={arrived} />}
          {screen === 'starred' && <StarredContent />}
          {screen === 'settings' && <SettingsContent />}
          {screen === 'usage' && <UsageContent />}
          <UpdateBanner />
          <StatusBar />
          {midnight && <Toaster />}
          {midnight && cut && <CutBand cut={cut} onCover={uncover} onDone={finish} />}
        </main>
      </Window>
      <ConfirmDialog />
      {quickOpen && <QuickOpen onClose={() => setQuickOpen(false)} />}
      {midnight && launcher && (
        <Launcher
          point={launcher}
          onClose={() => setLauncher(null)}
          onQuickOpen={() => setQuickOpen(true)}
          onRescan={rescan}
        />
      )}
    </>
  );
}

const VIEW_ORDER = ['list', 'timeline', 'calendar'];

function MainContent({ arrived }: { arrived: ReadonlySet<string> }) {
  const {
    viewMode,
    folderFiles,
    filteredFiles,
    searchQuery,
    setSearchQuery,
    resetFilters,
    selectedFile,
    rescan,
    isScanning,
    activeFolder,
    browsePath,
  } = useStore();

  // Midnight: switching the view slides sideways, opening another folder rises a little.
  const pane = useRef<HTMLDivElement>(null);
  const was = useRef({ viewMode, place: `${activeFolder}\n${browsePath}` });
  useEffect(() => {
    const place = `${activeFolder}\n${browsePath}`;
    const from = was.current;
    was.current = { viewMode, place };
    if (from.viewMode !== viewMode) {
      const back = VIEW_ORDER.indexOf(viewMode) < VIEW_ORDER.indexOf(from.viewMode);
      play(pane.current, [{ translate: back ? '-70px' : '70px', opacity: 0 }, { translate: '0px', opacity: 1 }], 240);
    } else if (from.place !== place) {
      play(pane.current, [{ translate: '0 16px', opacity: 0.2 }, { translate: '0 0', opacity: 1 }], 180);
    }
  }, [viewMode, activeFolder, browsePath]);

  const isEmpty = filteredFiles.length === 0;
  const emptyVariant = folderFiles.length === 0
    ? 'folder' as const
    : searchQuery
      ? 'search' as const
      : 'filter' as const;

  return (
    <>
      <FilterBar />
      <BreadcrumbBar />
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0, position: 'relative' }}>
        <div ref={pane} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
          {isEmpty && isScanning ? (
            <Skeleton />
          ) : isEmpty ? (
            <EmptyState
              variant={emptyVariant}
              query={searchQuery}
              onPrimary={
                emptyVariant === 'folder' ? rescan
                  : emptyVariant === 'search' ? () => setSearchQuery('')
                    : resetFilters
              }
              onSecondary={emptyVariant === 'search' ? resetFilters : undefined}
            />
          ) : viewMode === 'list' ? (
            <FileTable arrived={arrived} />
          ) : viewMode === 'timeline' ? (
            <FileGroupList arrived={arrived} />
          ) : (
            <CalendarView />
          )}
          {viewMode !== 'calendar' && <BulkActionBar />}
        </div>
        {/* The detail pane only takes space while a file is selected. */}
        {viewMode === 'list' && selectedFile && <DetailPane />}
      </div>
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
