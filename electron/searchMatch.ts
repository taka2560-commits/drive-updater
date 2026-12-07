// Matching and ranking for the quick search (Ctrl+K). Pure, so it is unit-tested.

export interface IndexEntry {
  path: string;
  name: string;
  /** Lowercased path and name, computed once when indexing. */
  pathLower: string;
  nameLower: string;
  modifiedAt: number;
  sizeBytes: number;
  isDir: boolean;
}

export interface SearchHit {
  path: string;
  name: string;
  modifiedAt: number;
  sizeBytes: number;
  isDir: boolean;
  /** [start, end) ranges in `name` that matched, for highlighting. */
  ranges: [number, number][];
}

export function tokenize(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Every word must appear somewhere in the path. Ranked: name starts with the first word →
 * all words in the name → matched through folder names; ties go to the newest file.
 */
export function search(entries: readonly IndexEntry[], query: string, limit = 50): SearchHit[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const scored: { e: IndexEntry; tier: number }[] = [];
  for (const e of entries) {
    if (!tokens.every((t) => e.pathLower.includes(t))) continue;
    const inName = tokens.every((t) => e.nameLower.includes(t));
    const tier = inName ? (e.nameLower.startsWith(tokens[0]) ? 0 : 1) : 2;
    scored.push({ e, tier });
  }
  scored.sort((a, b) => a.tier - b.tier || b.e.modifiedAt - a.e.modifiedAt || a.e.path.localeCompare(b.e.path));
  return scored.slice(0, limit).map(({ e }) => ({
    path: e.path,
    name: e.name,
    modifiedAt: e.modifiedAt,
    sizeBytes: e.sizeBytes,
    isDir: e.isDir,
    ranges: nameRanges(e.nameLower, tokens),
  }));
}

/** First occurrence of each word in the name, merged where they overlap. */
export function nameRanges(nameLower: string, tokens: string[]): [number, number][] {
  const raw: [number, number][] = [];
  for (const t of tokens) {
    const i = nameLower.indexOf(t);
    if (i >= 0) raw.push([i, i + t.length]);
  }
  raw.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const r of raw) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}
