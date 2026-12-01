import React from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassCodeSheet } from '../ui/GlassCodeSheet';
import type { AlarmAuthorizationState } from './useAlarmAuthorization';

export type AlarmCodeSheetProps = {
  /** What useAlarmAuthorization is asking. */
  auth: AlarmAuthorizationState['auth'];
  /** "Disinserisci", "Inserisci · Fuori casa": the command the sheet confirms. */
  title: string;
};

/**
 * The one code sheet of the alarm, for every place that commands it (/security, the Alarm panel and
 * the Alarm card of the Dashboard): the keypad or the field of the code, or the passkey alone. When the
 * Alarm card asks for the device the passkey goes first, once per sheet; refused, the code stays to
 * type when one is needed. Who checks the code says so under it.
 */
export function AlarmCodeSheet({ auth, title }: AlarmCodeSheetProps) {
  const { t } = useI18n();
  const mode = auth.requiresCode ? (auth.isCodeNumeric ? 'number' : 'text') : 'confirm';
  const passkey = auth.prefersDeviceAuth ? { label: t('securityPage.sheet.passkey'), onPress: () => void auth.verifyWithDevice() } : undefined;

  const tried = React.useRef<string | null>(null);
  const verifyWithDevice = auth.verifyWithDevice;
  React.useEffect(() => {
    if (!auth.isOpen) {
      tried.current = null;
      return;
    }
    if (!auth.prefersDeviceAuth || tried.current === auth.pendingAlarmState) return;
    tried.current = auth.pendingAlarmState;
    void verifyWithDevice();
    // Once per sheet: not again when the function is made anew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.isOpen, auth.prefersDeviceAuth, auth.pendingAlarmState]);

  return (
    <GlassCodeSheet
      isOpen={auth.isOpen}
      onClose={auth.close}
      title={title}
      mode={mode}
      codeLabel={auth.codeLabel}
      confirmLabel={mode === 'confirm' && auth.prefersDeviceAuth ? t('securityPage.sheet.passkey') : title}
      deleteLabel={t('lockCode.delete')}
      showLabel={t('lockCode.show')}
      hideLabel={t('lockCode.hide')}
      note={auth.securityRequirement?.needsHaCode && !auth.storedCode ? t('securityPage.sheet.codeNote') : undefined}
      error={auth.error || auth.rateLimitMessage || undefined}
      busy={auth.busy}
      onSubmit={(code) => {
        if (auth.requiresCode) void auth.verifyWithPin(code);
        else if (auth.prefersDeviceAuth) void auth.verifyWithDevice();
        else void auth.verifyWithPin();
      }}
      deviceAction={mode === 'confirm' ? undefined : passkey}
    />
  );
}

export default AlarmCodeSheet;
