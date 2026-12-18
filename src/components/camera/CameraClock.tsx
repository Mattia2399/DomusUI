import React from 'react';
import { useI18n } from '../../i18n/I18nProvider';

/** The time on the picture, as on a camera, every second while it is shown: only this redraws. */
export function CameraClock({ className }: { className?: string }) {
  const { locale } = useI18n();
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className={className} aria-hidden="true">
      {new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now)}
    </span>
  );
}

export default CameraClock;
