import { useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { LogOut } from 'lucide-react';
import { GlassConfirmDialog } from '../ui/GlassConfirmDialog';

/** One confirmed sign-out action, shared by Profile and accounts without a Profile. */
export function SignOutListAction({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <GlassList ariaLabel={t('navigation.logout.confirm')}>
        <GlassListRow
          title={<span className="text-[color:var(--ui-danger)]">{t('navigation.logout.confirm')}</span>}
          onPress={() => setIsOpen(true)}
        />
      </GlassList>
      <GlassConfirmDialog
        isOpen={isOpen}
        onClose={close}
        onConfirm={() => { close(); onSignOut(); }}
        title={t('navigation.logout.title')}
        description={t('navigation.logout.description')}
        icon={<LogOut size={22} strokeWidth={2.2} />}
        iconTone="danger"
        confirmTone="danger"
        cancelLabel={t('navigation.logout.cancel')}
        confirmLabel={t('navigation.logout.confirm')}
      />
    </>
  );
}

export default SignOutListAction;
