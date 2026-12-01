import { RefreshCw, RotateCcw } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassNotice } from '../ui/GlassNotice';
import type { DomusUpdateView } from '../../services/domusUpdate';

export type DomusUpdateNoticeViewProps = {
  kind: 'reload' | 'restart';
  domus: DomusUpdateView;
  onOpenUpdates: () => void;
  onDismiss: () => void;
};

/** What DomusUpdateNotice shows, loaded only when there is something to say (the Home stays light). */
export function DomusUpdateNoticeView({ kind, domus, onOpenUpdates, onDismiss }: DomusUpdateNoticeViewProps) {
  const { t } = useI18n();
  return kind === 'reload' ? (
    <GlassNotice
      icon={<RefreshCw size={17} strokeWidth={2.2} />}
      tone="accent"
      title={t('settings.ha.sys.reloadReady')}
      note={t('settings.ha.sys.reloadNote', { old: domus.frontend ?? '—', new: domus.installed ?? domus.current ?? '—' })}
      action={{ label: t('settings.ha.sys.reload'), onPress: () => window.location.reload() }}
      onDismiss={onDismiss}
      dismissLabel={t('settings.ha.sys.noticeHide')}
    />
  ) : (
    <GlassNotice
      icon={<RotateCcw size={17} strokeWidth={2.2} />}
      tone="warning"
      title={t('settings.ha.sys.needsRestart')}
      note={t('settings.ha.sys.needsRestartNote', { version: domus.installed ?? '—' })}
      action={{ label: t('settings.ha.sys.noticeOpen'), onPress: onOpenUpdates }}
      onDismiss={onDismiss}
      dismissLabel={t('settings.ha.sys.noticeHide')}
    />
  );
}

export default DomusUpdateNoticeView;
