import React from 'react';
import clsx from 'clsx';
import type { GlassIndicatorProps, GlassMeaning } from './glassIndicator';
import type { GlassTone } from './glassControl';
import './glassMiniRing.css';

export type GlassMiniRingProps = GlassIndicatorProps & {
  percent: number;
  label: React.ReactNode;
  value?: React.ReactNode;
  meaning?: GlassMeaning;
  /** `device`: in the colour of the device, as the time left on its timer; the meaning is then not drawn. */
  tone?: GlassTone;
  /** The value inside the ring, the label read only by a screen reader. Its size: --mini-ring-size. */
  centered?: boolean;
};

const STROKE: Record<GlassMeaning, string> = {
  ok: 'var(--glass-ok)',
  warn: 'var(--glass-warn)',
  bad: 'var(--glass-bad)',
  info: 'var(--glass-info)',
  off: 'var(--control-ink-2)',
};

/* A small ring to put in a row beside the text. As the protagonist, use GlassGauge. */
export function GlassMiniRing({ percent, label, value, meaning = 'ok', tone = 'neutral', centered = false, size = 'group', className }: GlassMiniRingProps) {
  const full = Math.max(0, Math.min(100, percent));
  return (
    <div className={clsx('glass-mini-ring', `is-${size}`, centered && 'is-centered', className)}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="15" className="glass-mini-ring-track" />
        <circle
          cx="20"
          cy="20"
          r="15"
          style={{ stroke: tone === 'device' ? 'var(--device-accent)' : STROKE[meaning] }}
          pathLength={100}
          strokeDasharray={`${full} 100`}
          transform="rotate(-90 20 20)"
        />
      </svg>
      <span>{label}</span>
      {value !== undefined ? <b>{value}</b> : null}
    </div>
  );
}

export default GlassMiniRing;
