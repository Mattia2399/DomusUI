import React from 'react';

/*
 * The round ‹ in the head of the editor (03/12/2026): every page inside a tab that is a detail (one
 * control, the steps to add one) says where ‹ goes back to, and the head shows it on the row of the
 * title and of Fine, with the tabs out of the way. The same in every panel of the Dashboard.
 */
export const HeadBackContext = React.createContext<((back: (() => void) | null) => void) | null>(null);

/** Puts ‹ in the head while this page is shown; null takes it away. True when a head shows it. */
export function useHeadBack(onBack: (() => void) | null) {
  const setBack = React.useContext(HeadBackContext);
  const latest = React.useRef(onBack);
  latest.current = onBack;
  const active = onBack !== null;
  React.useEffect(() => {
    if (!setBack || !active) return undefined;
    setBack(() => latest.current?.());
    return () => setBack(null);
  }, [setBack, active]);
  return Boolean(setBack);
}
