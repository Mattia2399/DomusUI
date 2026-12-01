import { useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import GlassModal from '../ui/GlassModal';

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
      <GlassModal
        isOpen={isOpen}
        onClose={close}
        title={t('navigation.logout.title')}
        description={t('navigation.logout.description')}
        variant="dialog"
        size="sm"
        footer={(
          <div className="flex justify-end gap-2">
            <button type="button" className="liquid-glass-control inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-semibold" onClick={close}>
              {t('navigation.logout.cancel')}
            </button>
            <button type="button" className="inline-flex min-h-10 items-center justify-center rounded-full bg-[color:var(--ui-danger)] px-4 text-sm font-semibold text-[color:var(--ui-danger-contrast)]" onClick={() => { close(); onSignOut(); }}>
              {t('navigation.logout.confirm')}
            </button>
          </div>
        )}
      />
    </>
  );
}

export default SignOutListAction;
