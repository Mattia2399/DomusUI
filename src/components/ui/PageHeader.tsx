import React, { type ReactNode, type Ref } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, ChevronLeft } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassLoader } from './GlassLoader';
import './pageHeader.css';

export type PageHeaderProps = {
  title: ReactNode;
  /** A small line under the title, only when it says something. */
  detail?: ReactNode;
  /** Shows the round ‹: the only way back. Without it there is no back button. */
  onBack?: () => void;
  /** Spoken name of ‹; "Indietro" when not given. */
  backLabel?: string;
  /** At the right: gear, pin, the main action, a chip. Use PageHeaderButton and PageHeaderChip. */
  tools?: ReactNode;
  /**
   * A subpage (level 2): the smaller title of the Settings pages, 17 px on a phone and 20 on a
   * wide header (REGOLE-app.md §2). A page (level 1) has the title of 30 px.
   */
  subpage?: boolean;
  /** h1 for a page, h2 for a subpage opened beside it. */
  headingLevel?: 1 | 2;
  titleId?: string;
  titleRef?: Ref<HTMLHeadingElement>;
  className?: string;
};

/**
 * The header of every page and subpage: one row with the round glass ‹ (only to go back), the
 * title and the tools at the right; under it, if needed, one line of detail.
 * docs/design/app/REGOLE-app.md §2.
 */
export function PageHeader({ title, detail, onBack, backLabel, tools, subpage = false, headingLevel = 1, titleId, titleRef, className }: PageHeaderProps) {
  const { t } = useI18n();
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const heading = (
    <Heading id={titleId} ref={titleRef} tabIndex={-1} className="page-header-title">
      {title}
    </Heading>
  );
  const detailLine = detail ? <p className="page-header-detail">{detail}</p> : null;
  return (
    <header className={clsx('page-header', onBack && 'has-back', subpage && 'is-subpage', className)} data-testid="page-header">
      <div className="page-header-row">
        {onBack ? <PageHeaderButton label={backLabel ?? t('common.back')} icon={<ChevronLeft />} onClick={onBack} /> : null}
        {/* A subpage keeps its small title and its detail together, between ‹ and the tools. */}
        {subpage ? (
          <div className="page-header-text">
            {heading}
            {detailLine}
          </div>
        ) : heading}
        {tools ? <div className="page-header-tools">{tools}</div> : null}
      </div>
      {subpage ? null : detailLine}
    </header>
  );
}

export type PageHeaderButtonProps = {
  /** Spoken name: the button shows only its icon. */
  label: string;
  /** Drawn at 20 px with a 2.4 stroke, whatever size it is given. */
  icon: ReactNode;
  onClick: () => void;
  /** For a tool that stays on, as the pin of a function kept in the bar. */
  pressed?: boolean;
  /** For a tool that opens a panel or a menu. */
  expanded?: boolean;
  /** Over the icon, as the count of the unread notifications. */
  badge?: ReactNode;
  /** Its action is running (the pencil while the Dashboard opens for editing): the small ring takes the icon's place. */
  busy?: boolean;
  /** The icon in the colour of the app, as the pencil of the Dashboard. */
  tinted?: boolean;
  /** Nothing to do now, as Undo with nothing to undo. */
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
  className?: string;
};

/** A round glass button of 44 px, for ‹ and for the tools of a header (and of the Dashboard). */
export function PageHeaderButton({ label, icon, onClick, pressed, expanded, badge, busy = false, tinted = false, disabled, ref, className }: PageHeaderButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={clsx('page-round-button liquid-glass-control', badge != null && 'relative', tinted && 'is-tinted', className)}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-busy={busy || undefined}
      disabled={disabled}
      onClick={busy ? undefined : onClick}
    >
      <span aria-hidden="true" className="flex">
        {busy ? <GlassLoader size="sm" /> : icon}
      </span>
      {badge}
    </button>
  );
}

export type PageHeaderPairAction = { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean };

export type PageHeaderPairProps = {
  /** Spoken name of the group, as "Cronologia". */
  label: string;
  first: PageHeaderPairAction;
  second: PageHeaderPairAction;
  className?: string;
};

/**
 * Two tools that go together in one glass capsule of 44 px, a thin line between them: Undo and Redo
 * (docs/design/vetro/vetro-comandi.html, 07/12/2026).
 */
export function PageHeaderPair({ label, first, second, className }: PageHeaderPairProps) {
  return (
    <div role="group" aria-label={label} className={clsx('page-header-pair liquid-glass-control', className)}>
      <PairButton action={first} />
      <span aria-hidden="true" className="page-header-pair-line" />
      <PairButton action={second} />
    </div>
  );
}

function PairButton({ action }: { action: PageHeaderPairAction }) {
  return (
    <button type="button" className="page-header-pair-button" aria-label={action.label} disabled={action.disabled} onClick={action.onClick}>
      <span aria-hidden="true" className="flex">{action.icon}</span>
    </button>
  );
}

export type PageHeaderChipProps = {
  /** The words of the chip. */
  children: ReactNode;
  /** At the left of the words; drawn at 16 px. */
  icon?: ReactNode;
  /** At the right of the words, as the ⌄ of a menu; drawn at 16 px. */
  trailingIcon?: ReactNode;
  /** Without it the chip only says something (a label such as "Beta"), it is not a button. */
  onClick?: () => void;
  /** A choice that stays on ("Fine" while editing): the black pill, white in the dark theme. */
  pressed?: boolean;
  /** Spoken name of a chip that is a button, when the words alone do not say it. */
  label?: string;
  /** The main action of a page of a function, in its colour ("Nuovo" in Programmi). */
  accent?: boolean;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
  className?: string;
  /** For a chip that opens a menu. */
  'aria-haspopup'?: 'menu' | 'listbox' | 'dialog' | boolean;
  'aria-expanded'?: boolean;
};

/** A chip of the header: 44 px high, radius 22, words 15/600, icon 16 (REGOLE-app.md §2). */
export function PageHeaderChip({ children, icon, trailingIcon, onClick, pressed, label, accent = false, disabled, ref, className, ...aria }: PageHeaderChipProps) {
  const content = (
    <>
      {icon ? <span aria-hidden="true" className="page-header-chip-icon">{icon}</span> : null}
      <span className="page-header-chip-text">{children}</span>
      {trailingIcon ? <span aria-hidden="true" className="page-header-chip-icon">{trailingIcon}</span> : null}
    </>
  );
  if (!onClick) {
    return (
      <span className={clsx('page-header-chip is-static liquid-glass-control', className)}>
        {content}
      </span>
    );
  }
  return (
    <button
      ref={ref}
      type="button"
      className={clsx('page-header-chip', accent ? 'is-accent' : 'liquid-glass-control', className)}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      {...aria}
    >
      {content}
    </button>
  );
}

export type PageHeaderMenuOption<T extends string> = { value: T; label: string; icon?: ReactNode };

export type PageHeaderMenuProps<T extends string> = {
  /** The name of the menu, spoken and written above nothing: "Anteprima". */
  label: string;
  options: readonly PageHeaderMenuOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

/**
 * A chip of the header that opens a short menu of choices, with a tick on the one in use:
 * "Questo schermo / Tablet / Telefono" in the Dashboard being edited. Closes on a choice,
 * on a press outside it and on Escape.
 */
export function PageHeaderMenu<T extends string>({ label, options, value, onChange, className }: PageHeaderMenuProps<T>) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement | null>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];
  React.useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className={clsx('page-header-menu', className)}>
      <PageHeaderChip
        icon={selected?.icon}
        trailingIcon={<ChevronDown />}
        label={`${label}: ${selected?.label ?? ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {selected?.label}
      </PageHeaderChip>
      {open ? (
        <div role="menu" aria-label={label} className="page-header-menu-list liquid-glass-control">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={option.value === value}
              className="page-header-menu-item"
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              {option.icon ? <span aria-hidden="true" className="page-header-menu-icon">{option.icon}</span> : null}
              <span className="page-header-menu-text">{option.label}</span>
              {option.value === value ? <Check aria-hidden="true" className="page-header-menu-check" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default PageHeader;
