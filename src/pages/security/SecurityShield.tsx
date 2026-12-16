import type { ReactNode } from 'react';
import clsx from 'clsx';
import type { ShieldTone } from '../../theme/ambient/ambientModel';
import type { ShieldKind } from './securityPageModel';
import './securityShield.css';

/** The colour of each state (sicurezza.html COL): grey at rest, green armed, orange while it counts, red set off. */
export const SHIELD_TONE_BY_KIND: Record<ShieldKind, ShieldTone> = {
  none: 'rest',
  disarmed: 'rest',
  arming: 'warn',
  armed: 'armed',
  entry: 'warn',
  disarming: 'rest',
  triggered: 'alarm',
  unavailable: 'rest',
};

export type SecurityShieldProps = {
  kind: ShieldKind;
  icon: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  /** The main command, under the state. */
  children?: ReactNode;
};

/**
 * The shield of the Security page (sicurezza.html .shield), standing on the page with no box around
 * it: the ring with the drawing of the state, the state in large and one line under it, the main
 * command. The colour of the state reaches the whole page through the Dynamic background
 * (resolveShieldAmbient); the ring keeps it when that background is off. It breathes while it counts
 * down and when the alarm went off; it stays still with reduced motion.
 */
export function SecurityShield({ kind, icon, title, detail, children }: SecurityShieldProps) {
  const tone = SHIELD_TONE_BY_KIND[kind];
  const pulse = kind === 'arming' || kind === 'entry' || kind === 'triggered';
  return (
    <section className={clsx('security-shield', pulse && 'is-pulse')} data-tone={tone} data-state={kind} data-testid="security-shield">
      <span className="security-shield-ring" aria-hidden="true">
        {icon}
      </span>
      <div className="security-shield-state" role="status" aria-live="polite">
        <b>{title}</b>
        {detail ? <span>{detail}</span> : null}
      </div>
      {children ? <div className="security-shield-actions">{children}</div> : null}
    </section>
  );
}

export default SecurityShield;
