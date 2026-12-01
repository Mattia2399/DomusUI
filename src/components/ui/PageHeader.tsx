import type { ReactNode, Ref } from 'react';
import clsx from 'clsx';
import { ChevronLeft } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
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
  ref?: Ref<HTMLButtonElement>;
  className?: string;
};

/** A round glass button of 44 px, for ‹ and for the tools of a header (and of the Dashboard). */
export function PageHeaderButton({ label, icon, onClick, pressed, expanded, badge, ref, className }: PageHeaderButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={clsx('page-round-button liquid-glass-control', badge != null && 'relative', className)}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      onClick={onClick}
    >
      <span aria-hidden="true" className="flex">
        {icon}
      </span>
      {badge}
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

export default PageHeader;
