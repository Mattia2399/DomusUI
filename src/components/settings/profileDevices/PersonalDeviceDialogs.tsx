import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/I18nProvider';
import { normalizeLabelInput, type PersonalDeviceRow } from '../../../services/profileDevicesModel';
import { Trash2 } from 'lucide-react';
import { GlassConfirmDialog } from '../../ui/GlassConfirmDialog';
import { GlassSheet } from '../../ui/GlassSheet';

/** Rename a device in Domus only; an empty name falls back to Home Assistant's. */
export function RenameDeviceDialog({
  row,
  busy,
  onCancel,
  onSave,
}: {
  row: PersonalDeviceRow | null;
  busy: boolean;
  onCancel: () => void;
  onSave: (label: string | null) => void;
}) {
  const { t } = useI18n();
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');

  useEffect(() => {
    setValue(row?.device.label ?? '');
  }, [row?.device.id, row?.device.label]);

  const { label, tooLong } = normalizeLabelInput(value);
  const unchanged = label === (row?.device.label ?? null);
  const submit = () => {
    if (!busy && !tooLong && !unchanged) onSave(label);
  };

  return (
    <GlassSheet
      layout="auto"
      isOpen={row !== null}
      onClose={busy ? () => undefined : onCancel}
      title={t('profile.devices.renameTitle')}
      detail={t('profile.devices.renameDescription')}
      closeLabel={t('profile.devices.cancel')}
      action={{ label: t('profile.devices.save'), onPress: submit, disabled: busy || tooLong || unchanged }}
    >
      <form
        id={`${inputId}-form`}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor={inputId} className="block text-xs font-semibold text-[color:var(--ui-text-secondary)]">
          {t('profile.devices.renameLabel')}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className="ui-input mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm"
          value={value}
          placeholder={row?.live?.displayName ?? ''}
          autoComplete="off"
          aria-invalid={tooLong || undefined}
          aria-describedby={hintId}
          disabled={busy}
          onChange={(event) => setValue(event.target.value)}
        />
        <p
          id={hintId}
          role={tooLong ? 'alert' : undefined}
          className={`mt-2 text-xs leading-5 ${
            tooLong ? 'font-medium text-[color:var(--ui-danger)]' : 'text-[color:var(--ui-text-secondary)]'
          }`}
        >
          {tooLong ? t('profile.devices.renameTooLong') : t('profile.devices.renameHint')}
        </p>
      </form>
    </GlassSheet>
  );
}

/** Removing only unlinks the device from the profile; Home Assistant is untouched. */
export function RemoveDeviceDialog({
  row,
  busy,
  onCancel,
  onConfirm,
}: {
  row: PersonalDeviceRow | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useI18n();
  const name = row?.title ?? t('profile.devices.unnamed');

  return (
    <GlassConfirmDialog
      isOpen={row !== null}
      onClose={busy ? () => undefined : onCancel}
      onConfirm={onConfirm}
      title={t('profile.devices.removeTitle')}
      description={`${name} · ${t('profile.devices.removeBody')}`}
      icon={<Trash2 size={22} strokeWidth={2.2} />}
      iconTone="danger"
      confirmTone="danger"
      busy={busy}
      cancelLabel={t('profile.devices.cancel')}
      confirmLabel={t('profile.devices.removeConfirm')}
    />
  );
}
