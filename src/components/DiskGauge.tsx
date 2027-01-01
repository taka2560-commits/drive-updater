// Capacity visuals for the drive list: a ring gauge (drive cards) and a slim segmented bar
// (sidebar meter, whole-drive breakdown). Colours come from theme tokens so all three themes work.
import { useEffect, useState } from 'react';

/** Grow from 0 on first show (and glide on later changes). Reduced motion zeroes --dur-*, so it just appears. */
function useAnimatedValue(target: number) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return shown;
}

export function RingGauge({
  ratio,
  color,
  size = 60,
  stroke = 7,
  label,
  caption,
  title,
}: {
  /** 0 … 1 */
  ratio: number;
  color: string;
  size?: number;
  stroke?: number;
  label: string;
  caption?: string;
  title?: string;
}) {
  const clamped = Math.min(1, Math.max(0, ratio));
  const shown = useAnimatedValue(clamped);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-label={title}
      title={title}
      style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', transform: 'rotate(-90deg)' }}>
        {/* Track: a faint tint of the state colour reads as "the rest of the drive". */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          style={{ stroke: `color-mix(in srgb, ${color} 16%, var(--surface-hover))` }}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown)}
          style={{
            stroke: color,
            // A tiny ratio with a round cap would still draw a dot; hide it at exactly 0.
            opacity: shown > 0 ? 1 : 0,
            transition: 'stroke-dashoffset calc(var(--dur-slow) * 2.6) var(--ease-out), stroke var(--dur-base) var(--ease-out)',
          }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          lineHeight: 1,
        }}
      >
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: size >= 56 ? 14 : 12,
            fontWeight: 700,
            color: 'var(--text-primary)',
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: '-0.02em',
          }}
        >
          {label}
        </span>
        {caption && <span style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 3, letterSpacing: '0.08em' }}>{caption}</span>}
      </div>
    </div>
  );
}

export interface BarSegment {
  value: number;
  color: string;
  /** Diagonal stripes instead of a solid fill (space we can't account for). */
  hatched?: boolean;
  title?: string;
}

export function UsageBar({ segments, total, height = 6 }: { segments: BarSegment[]; total: number; height?: number }) {
  const widths = segments.map((s) => (total > 0 ? Math.max(0, (s.value / total) * 100) : 0));
  const shown = useAnimatedValue(1);
  return (
    <div
      className="lu-bar"
      style={{
        display: 'flex',
        height,
        borderRadius: height,
        overflow: 'hidden',
        background: 'var(--surface-hover)',
        boxShadow: 'var(--shadow-inset)',
      }}
    >
      {segments.map((s, i) => (
        <div
          key={i}
          title={s.title}
          style={{
            width: `${widths[i] * shown}%`,
            // Lets a theme stretch one gradient over the whole bar instead of each segment.
            ['--share' as string]: widths[i],
            height: '100%',
            flexShrink: 0,
            background: s.hatched
              ? `repeating-linear-gradient(135deg, ${s.color} 0 2px, transparent 2px 5px)`
              : s.color,
            opacity: s.hatched ? 0.7 : 1,
            transition: 'width calc(var(--dur-slow) * 2.6) var(--ease-out)',
          }}
        />
      ))}
    </div>
  );
}
