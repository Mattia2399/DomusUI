import { Bell } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { PageHeaderButton } from '../ui/PageHeader';
import { attentionBridge, useAttentionBridge } from '../homeAttention/attentionBridge';
import { AvvisiBadge, AvvisiSheetHost, useAvvisiLabel } from './AvvisiBell';

/** The bell of the phone: opens the sheet «Avvisi», what to fix now above the notifications (centro-notifiche.html). */
export function XsNotificationBell() {
  const { t } = useI18n();
  const label = useAvvisiLabel();
  const { open } = useAttentionBridge();

  return (
    <>
      {/* The same round glass button of every page (PageHeader, REGOLE-app.md §2). */}
      <PageHeaderButton
        label={label || t('navigation.notifications.open')}
        icon={<Bell />}
        expanded={open}
        onClick={attentionBridge.openSheet}
        badge={<AvvisiBadge />}
      />
      <AvvisiSheetHost />
    </>
  );
}
