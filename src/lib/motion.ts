// Motion for the Midnight theme: how strong it is, and the small helpers that play it.
// Every other theme gets level 0 here, so nothing in this file changes how they behave.
import { useSyncExternalStore } from 'react';

/** full = すべて, subtle = ひかえめ, off = なし */
export type MotionLevel = 'full' | 'subtle' | 'off';

export const MOTION_LEVELS: { id: MotionLevel; label: string }[] = [
  { id: 'full', label: 'すべて' },
  { id: 'subtle', label: 'ひかえめ' },
  { id: 'off', label: 'なし' },
];

const MOTION_KEY = 'localUpdater.motion';
const DRIFT_KEY = 'localUpdater.backdropDrift';
const EASE = 'cubic-bezier(.215,.61,.355,1)';

/** A saved value we don't know falls back to the quiet default. */
export function parseMotion(raw: string | null): MotionLevel {
  return raw === 'full' || raw === 'off' ? raw : 'subtle';
}

/** 0 = nothing moves, 1 = quiet, 2 = everything. The OS "reduce motion" setting always wins. */
export function motionRank(theme: string | undefined, saved: MotionLevel, reduced: boolean): 0 | 1 | 2 {
  if (theme !== 'midnight' || reduced || saved === 'off') return 0;
  return saved === 'full' ? 2 : 1;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

interface MotionSettings {
  level: MotionLevel;
  /** Let the big letters behind the list drift (off by default: this app stays open all day). */
  drift: boolean;
}

let settings: MotionSettings = { level: 'subtle', drift: false };
let reducedQuery: MediaQueryList | null = null;
const listeners = new Set<() => void>();

function reflect() {
  const root = document.documentElement;
  const level: MotionLevel = reducedQuery?.matches ? 'off' : settings.level;
  root.dataset.motion = level;
  root.toggleAttribute('data-drift', settings.drift && level !== 'off');
}

export function setMotion(patch: Partial<MotionSettings>) {
  settings = { ...settings, ...patch };
  write(MOTION_KEY, settings.level);
  write(DRIFT_KEY, settings.drift ? '1' : '0');
  reflect();
  listeners.forEach((l) => l());
}

export function useMotionSettings(): MotionSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => settings,
  );
}

export function motionLevel(): 0 | 1 | 2 {
  return motionRank(document.documentElement.dataset.theme, settings.level, reducedQuery?.matches ?? false);
}

/** Play `frames` on `el` when the level allows it (need 1 = also in ひかえめ, 2 = only in すべて). */
export function play(
  el: Element | null | undefined,
  frames: Keyframe[],
  duration: number,
  { need = 1, ...opts }: KeyframeAnimationOptions & { need?: 1 | 2 } = {},
): Animation | null {
  if (!el || motionLevel() < need) return null;
  return el.animate(frames, { duration, easing: EASE, ...opts });
}

/**
 * The bounce as a button is released. It uses `scale`/`rotate` rather than `transform`, so a button
 * that is placed with a transform stays where it is.
 */
function tap(el: Element) {
  if (motionLevel() === 2) {
    play(
      el,
      [
        { scale: '.93', rotate: '0deg' },
        { scale: '.9', rotate: '-1.5deg', offset: 0.2 },
        { scale: '1.06', rotate: '1deg', offset: 0.6 },
        { scale: '1', rotate: '0deg' },
      ],
      260,
    );
  } else {
    play(el, [{ scale: '.94' }, { scale: '1' }], 130);
  }
}

/** Numbers that just changed slip sideways for a moment (すべて only). */
export function colourShift(el: Element | null | undefined) {
  play(
    el,
    [
      { textShadow: '5px 0 #FF2E7E, -5px 0 #19D3FF', translate: '4px' },
      { textShadow: '-4px 0 #FF2E7E, 4px 0 #19D3FF', translate: '-3px' },
      { textShadow: '2px 0 #FF2E7E, -2px 0 #19D3FF', translate: '1px' },
      { textShadow: 'none', translate: '0px' },
    ],
    260,
    { need: 2, easing: 'steps(4, end)' },
  );
}

/** Called once at startup, before the first render. */
export function installMotion() {
  settings = { level: parseMotion(read(MOTION_KEY)), drift: read(DRIFT_KEY) === '1' };
  reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  reducedQuery.addEventListener('change', reflect);
  reflect();

  // One listener gives every button the same feel; the pressed-in part is CSS (:active).
  document.addEventListener(
    'click',
    (e) => {
      if (motionLevel() === 0) return;
      const el = (e.target as Element | null)?.closest?.('button, [role="button"]');
      if (el && !el.hasAttribute('data-no-tap')) tap(el);
    },
    true,
  );

  // The app sits in the tray all day: nothing loops while its window isn't the one in front.
  const away = () =>
    document.documentElement.toggleAttribute('data-away', document.hidden || !document.hasFocus());
  window.addEventListener('focus', away);
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', away);
  away();
}
