import { useEffect, useState } from 'react';

export type ResponsiveSheetLayout = 'sheet' | 'window' | 'column';

/** App-level surfaces: bottom sheet on phones, centred on tablets, right column on desktop. */
export function useResponsiveSheetLayout(): ResponsiveSheetLayout {
  const read = (): ResponsiveSheetLayout => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'sheet';
    if (window.matchMedia('(min-width: 1024px)').matches) return 'column';
    return window.matchMedia('(min-width: 761px)').matches ? 'window' : 'sheet';
  };
  const [layout, setLayout] = useState(read);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const queries = [window.matchMedia('(min-width: 1024px)'), window.matchMedia('(min-width: 761px)')];
    const update = () => setLayout(read());
    update();
    queries.forEach((query) => query.addEventListener?.('change', update));
    return () => queries.forEach((query) => query.removeEventListener?.('change', update));
  }, []);
  return layout;
}
