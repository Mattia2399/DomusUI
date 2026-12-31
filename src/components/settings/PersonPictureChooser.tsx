import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { PersonPictureError, preparePersonPicture } from '../../services/personPicturePreparation';

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || '?'
  );
}

/** `undefined` keeps the current picture, `null` removes it, a Blob replaces it. */
export type PictureChoice = Blob | null | undefined;

/**
 * Picks a photo, crops it to a centered square and previews it. The parent
 * only receives the prepared image, ready to upload.
 */
export function PersonPictureChooser({
  name,
  currentUrl,
  value,
  disabled,
  onChange,
}: {
  name: string;
  currentUrl?: string;
  value: PictureChoice;
  disabled?: boolean;
  onChange: (value: PictureChoice) => void;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const previewUrl = useMemo(() => (value instanceof Blob ? URL.createObjectURL(value) : null), [value]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const shownUrl = value instanceof Blob ? previewUrl : value === null ? null : currentUrl ?? null;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setPreparing(true);
    setPictureError(null);
    try {
      onChange(await preparePersonPicture(file));
    } catch (error) {
      setPictureError(
        t(
          error instanceof PersonPictureError && error.reason === 'too_large'
            ? 'settings.access.picture.tooLarge'
            : 'settings.access.picture.invalid',
        ),
      );
    } finally {
      setPreparing(false);
    }
  };

  const actionClass =
    'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[color:var(--ui-border)] bg-[color:var(--ui-surface-glass-strong)] px-3 text-xs font-semibold text-[color:var(--ui-text-primary)] hover:bg-[color:var(--ui-surface-glass)] disabled:opacity-50';

  return (
    <div>
      <div className="flex items-center gap-4">
        {shownUrl ? (
          <img
            src={shownUrl}
            alt=""
            className="h-16 w-16 shrink-0 rounded-full border-2 border-[color:var(--ui-border-strong)] object-cover"
          />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[color:var(--ui-border-strong)] bg-[color:var(--ui-fill-tertiary)] text-base font-semibold text-[color:var(--ui-text-primary)]">
            {initialsOf(name)}
          </span>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={actionClass}
            disabled={disabled || preparing}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus size={14} />
            {t('settings.access.picture.choose')}
          </button>
          {shownUrl ? (
            <button
              type="button"
              className={actionClass}
              disabled={disabled || preparing}
              onClick={() => {
                setPictureError(null);
                onChange(currentUrl ? null : undefined);
              }}
            >
              <Trash2 size={14} />
              {t('settings.access.picture.remove')}
            </button>
          ) : null}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label={t('settings.access.picture.choose')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void handleFile(file);
        }}
      />
      {pictureError ? (
        <p role="alert" className="mt-2 text-xs font-medium text-[color:var(--ui-danger)]">
          {pictureError}
        </p>
      ) : null}
    </div>
  );
}
