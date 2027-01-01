import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../storeContext';
import { arrivalText, findArrivals, type Arrival } from './arrivals';
import { toast } from './toast';

/** More than this many rows dropping in at once would just be noise. */
const MAX_ROWS = 8;

const quiet = { news: [] as readonly Arrival[], arrived: new Set<string>() as ReadonlySet<string> };

/** Files the latest scan brought in (Midnight theme only): their rows drop into the list. */
export function useArrivals() {
  const { allFiles, lastScanAt, isScanning, theme } = useStore();
  const [seen, setSeen] = useState({ files: allFiles, at: lastScanAt, scans: 0, ...quiet });
  if (seen.files !== allFiles) {
    const scanned = seen.at !== lastScanAt;
    const news = scanned && theme === 'midnight' ? findArrivals(seen.files, allFiles, seen.at) : [];
    setSeen({
      files: allFiles,
      at: lastScanAt,
      scans: seen.scans + (scanned ? 1 : 0),
      ...(news.length ? { news, arrived: new Set(news.slice(0, MAX_ROWS).map((a) => a.path)) } : quiet),
    });
  }

  // Only a scan the user asked for gets a note; the watcher's own rescans stay silent.
  const { news, scans, arrived } = seen;
  const askedAfter = useRef<number | null>(null);
  const expectNews = useCallback(() => {
    askedAfter.current = scans;
  }, [scans]);
  useEffect(() => {
    if (askedAfter.current === null || isScanning) return;
    // No new list means the scan failed; the status bar has already said so.
    if (scans > askedAfter.current) toast(arrivalText(news));
    askedAfter.current = null;
  }, [news, scans, isScanning]);

  return { arrived, expectNews };
}
