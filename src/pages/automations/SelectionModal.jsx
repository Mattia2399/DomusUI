import React from 'react';
import { clsx } from 'clsx';
import { IconGlyph } from './IconGlyph';
import { normalizeName } from './utils';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { GlassSearchField } from '../../components/ui/GlassSearchField';
import { GlassSegmented } from '../../components/ui/GlassSegmented';
import { useI18n } from '../../i18n/I18nProvider';

function cn(...values) {
  return clsx(values);
}

export function SelectionModal({
  isOpen,
  kind,
  title,
  options,
  connected,
  onSelect,
  onClose,
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = React.useState('');
  const [sourceFilter, setSourceFilter] = React.useState('all');

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }
    setQuery('');
    if (kind === 'event' || kind === 'action') {
      setSourceFilter(connected ? 'ha' : 'template');
    } else {
      setSourceFilter('all');
    }
  }, [connected, isOpen, kind]);

  const normalizedQuery = normalizeName(query);

  const filteredOptions = React.useMemo(() => {
    const filtered = options.filter((item) => {
      if (sourceFilter === 'template' && item.source !== 'template') {
        return false;
      }
      if (sourceFilter === 'ha' && item.source !== 'ha') {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const haystack = normalizeName(
        `${item.label} ${item.description ?? ''} ${item.keywords ?? ''} ${item.group ?? ''}`,
      );
      return haystack.includes(normalizedQuery);
    });

    return filtered.sort((first, second) => {
      if (sourceFilter === 'all' && first.source !== second.source) {
        return first.source === 'template' ? -1 : 1;
      }
      return first.label.localeCompare(second.label, locale);
    });
  }, [locale, normalizedQuery, options, sourceFilter]);

  const templateOptions = filteredOptions.filter((item) => item.source !== 'ha');
  const haOptions = filteredOptions.filter((item) => item.source === 'ha');

  const optionKindLabel =
    kind === 'event' ? t('automations.selection.event') : kind === 'action' ? t('automations.selection.action') : t('automations.selection.condition');
  const searchPlaceholder =
    kind === 'event'
      ? t('automations.selection.searchEvent')
      : kind === 'action'
        ? t('automations.selection.searchAction')
        : t('automations.selection.searchCondition');

  const renderOption = (item) => (
    <button
      key={item.id}
      type="button"
      onClick={() => onSelect(item)}
      className="flex w-full items-start gap-4 rounded-2xl border border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] p-4 text-left text-[color:var(--ui-text-primary)] transition-colors hover:bg-[color:var(--ui-fill-secondary)]"
    >
      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--ui-border)] bg-[color:var(--ui-fill-secondary)] text-[color:var(--ui-text-secondary)]">
        <IconGlyph name={item.icon} size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-base text-[color:var(--ui-text-primary)]">{item.label}</p>
        {item.description ? (
          <p className="mt-1 text-sm leading-relaxed text-[color:var(--ui-text-secondary)]">{item.description}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.14em]">
          <span
            className={cn(
              'rounded-full border px-2 py-1',
              item.source === 'ha'
                ? 'border-emerald-300/35 bg-emerald-400/16 text-[color:var(--ui-success)]'
                : 'border-sky-300/30 bg-sky-400/16 text-[color:var(--ui-info)]',
            )}
          >
            {item.source === 'ha' ? t('automations.selection.ha') : t('automations.selection.suggested')}
          </span>
          {item.group ? (
            <span className="rounded-full border border-[color:var(--ui-border)] bg-[color:var(--ui-fill-secondary)] px-2 py-1 text-[color:var(--ui-text-secondary)]">
              {item.group}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );

  return (
    <GlassSheet
      layout="auto"
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      detail={connected ? t('automations.selection.liveTemplates') : t('automations.selection.localTemplate')}
      closeLabel={t('automations.selection.close')}
    >
      <div className="space-y-3">
        <GlassSearchField
          value={query}
          onChange={setQuery}
          label={searchPlaceholder}
          placeholder={searchPlaceholder}
          clearLabel={t('common.clearSearch')}
        />
        <GlassSegmented
          ariaLabel={title}
          value={sourceFilter}
          onChange={setSourceFilter}
          options={[
            { value: 'all', label: t('automations.selection.all') },
            { value: 'template', label: t('automations.selection.suggestedPlural') },
            { value: 'ha', label: t('automations.selection.ha'), disabled: !connected },
          ]}
        />
      </div>

      <div className="mt-5 space-y-4">
        {templateOptions.length > 0 ? (
          <section>
            <p className="mb-2 text-xs uppercase tracking-[0.16em] text-[color:var(--ui-info)]">
              {t('automations.selection.suggestedPlural')} ({optionKindLabel})
            </p>
            <div className="space-y-2">{templateOptions.map(renderOption)}</div>
          </section>
        ) : null}

        {haOptions.length > 0 ? (
          <section>
            <p className="mb-2 text-xs uppercase tracking-[0.16em] text-[color:var(--ui-success)]">
              Home Assistant ({optionKindLabel})
            </p>
            <div className="space-y-2">{haOptions.map(renderOption)}</div>
          </section>
        ) : null}

        {filteredOptions.length === 0 ? (
          <div className="rounded-2xl border border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] p-4 text-sm text-[color:var(--ui-text-secondary)]">
            {t('automations.selection.empty')}
          </div>
        ) : null}
      </div>
    </GlassSheet>
  );
}

export default SelectionModal;
