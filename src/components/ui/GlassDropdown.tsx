import { Listbox, Transition } from '@headlessui/react';
import clsx from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import { Fragment, useRef } from 'react';
import { resolveDashboardThemeClass } from './portalTheme';
import { useI18n } from '../../i18n/I18nProvider';

/*
 * The menu of a long choice (galleria-controlli.html, SEL-01): the chosen value in the glass of a
 * control, 48 high (44 compact), and below it the menu of the page header (PageHeader): the same
 * glass, 44-high rows in the colour of the text, the tick in the colour of the app.
 */

export type GlassDropdownOption = {
  id: string;
  name: string;
};

type GlassDropdownProps = {
  options: GlassDropdownOption[];
  selected: GlassDropdownOption | null;
  onChange: (option: GlassDropdownOption) => void;
  label?: string;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: 'default' | 'compact';
  className?: string;
  buttonClassName?: string;
  optionsClassName?: string;
  portalZIndex?: number;
};

export function GlassDropdown({
  options,
  selected,
  onChange,
  label,
  ariaLabel,
  placeholder,
  disabled = false,
  size = 'default',
  className,
  buttonClassName,
  optionsClassName,
  portalZIndex = 400,
}: GlassDropdownProps) {
  const { t } = useI18n();
  const resolvedPlaceholder = placeholder ?? t('common.select');
  const wrapperRef = useRef<HTMLDivElement>(null);
  return (
    <Listbox value={selected} onChange={(option) => option && onChange(option)} by="id" disabled={disabled}>
      {({ open }) => (
        <div ref={wrapperRef} className={clsx('relative w-full min-w-0', className)}>
          {label ? <Listbox.Label className="mb-2 block text-xs font-medium text-[color:var(--ui-text-secondary)]">{label}</Listbox.Label> : null}

          <Listbox.Button
            aria-label={label ? undefined : ariaLabel}
            className={clsx(
              'liquid-glass-control flex w-full items-center justify-between text-left font-semibold text-[color:var(--ui-text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ui-focus-ring)] disabled:cursor-not-allowed disabled:opacity-50',
              size === 'compact'
                ? 'h-11 gap-2 rounded-xl px-3 text-[13px]'
                : 'h-12 gap-3 rounded-2xl px-4 text-[15px]',
              buttonClassName,
            )}
          >
            <span className={clsx('block min-w-0 truncate', !selected && 'text-[color:var(--ui-text-tertiary)]')}>{selected?.name ?? resolvedPlaceholder}</span>
            <ChevronDown
              aria-hidden="true"
              className={clsx('h-4 w-4 shrink-0 text-[color:var(--ui-text-tertiary)] transition-transform duration-200', open && 'rotate-180 text-[color:var(--ui-text-primary)]')}
            />
          </Listbox.Button>

          <Transition
            as={Fragment}
            enter="transition ease-out duration-200"
            enterFrom="opacity-0 -translate-y-1 scale-[0.98]"
            enterTo="opacity-100 translate-y-0 scale-100"
            leave="transition ease-in duration-150"
            leaveFrom="opacity-100 translate-y-0 scale-100"
            leaveTo="opacity-0 -translate-y-1 scale-[0.98]"
          >
            <Listbox.Options
              anchor={{ to: 'bottom start', gap: 8, padding: 12 }}
              portal
              style={{ zIndex: portalZIndex }}
              className={clsx(
                open && resolveDashboardThemeClass(wrapperRef.current),
                'liquid-glass-control glass-scrollbar max-h-64 w-[var(--button-width)] origin-top overflow-auto rounded-2xl p-1.5 text-[15px] font-semibold text-[color:var(--ui-text-primary)] outline-none',
                optionsClassName,
              )}
            >
              {options.map((option) => (
                <Listbox.Option
                  key={option.id}
                  value={option}
                  className={({ focus, selected: isSelected }) =>
                    clsx(
                      'relative flex min-h-11 cursor-pointer select-none items-center rounded-[10px] px-3 pr-9 text-[color:var(--ui-text-primary)] transition-colors duration-150',
                      focus && 'bg-[color:var(--ui-fill-tertiary)]',
                    )
                  }
                >
                  {({ selected: isSelected }) => (
                    <>
                      <span className="block truncate">{option.name}</span>
                      {isSelected ? (
                        <span className="absolute inset-y-0 right-3 flex items-center text-[color:var(--ui-accent)]">
                          <Check aria-hidden="true" className="h-4 w-4" />
                        </span>
                      ) : null}
                    </>
                  )}
                </Listbox.Option>
              ))}
            </Listbox.Options>
          </Transition>
        </div>
      )}
    </Listbox>
  );
}

export default GlassDropdown;
