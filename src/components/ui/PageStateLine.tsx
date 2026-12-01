import type { ReactNode } from 'react';
import clsx from 'clsx';
import './pageStateLine.css';

/** `ok` green, `warn` orange (something to look at), `muted` grey (nothing working yet). */
export type PageStateTone = 'ok' | 'warn' | 'muted';

export type PageStateLineProps = {
  tone?: PageStateTone;
  children: ReactNode;
  className?: string;
  testId?: string;
};

/**
 * The line of state under the title of a page: a dot in the colour of the state, and what it is.
 * For the `detail` of PageHeader. docs/design/app/casa.html (.state), consumi.html (.state).
 */
export function PageStateLine({ tone = 'ok', children, className, testId }: PageStateLineProps) {
  return (
    <span className={clsx('page-state', tone === 'warn' && 'is-warn', tone === 'muted' && 'is-muted', className)} role="status" data-testid={testId}>
      <i aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export default PageStateLine;
