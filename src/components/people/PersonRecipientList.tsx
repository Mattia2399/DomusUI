import { useMemo, useState } from 'react';
import { AlertTriangle, UserRound, Users } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { personRecipientCopy } from '../../i18n/personRecipientTranslations';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassSearchField } from '../ui/GlassSearchField';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import {
  STATUS_COPY,
  STATUS_HINT,
  buildRecipientRows,
  filterRows,
  toggleRecipient,
  type PersonStates,
  type RecipientRow,
} from './personRecipientModel';
import type { usePersonRecipients } from './usePersonRecipients';

export type PersonRecipientListProps = {
  /** Home Assistant internal person ids: the only thing a feature stores. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  /** Live Home Assistant states, used only to show names and pictures. */
  states: PersonStates;
  /** The list read from Home Assistant (usePersonRecipients): whoever shows the list loads it. */
  recipients: ReturnType<typeof usePersonRecipients>;
  /** Connected to Home Assistant. */
  online: boolean;
  disabled?: boolean;
  maxRecipients?: number;
  /** Turns a Home Assistant picture path into a loadable URL. */
  resolveAssetUrl?: (url: string) => string;
};

const initials = (name: string | null) => {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  return (parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[parts.length - 1][0]}`).toUpperCase();
};

/** The picture of a person in the round icon of the row, or its initials (impostazioni.html, Persone). */
function PersonAvatar({ name, picture }: { name: string | null; picture: string | null }) {
  const [failed, setFailed] = useState(false);
  if (picture && !failed) {
    return <img src={picture} alt="" className="h-full w-full rounded-full object-cover" onError={() => setFailed(true)} />;
  }
  const letters = initials(name);
  return letters ? <span className="text-xs font-semibold">{letters}</span> : <UserRound size={17} strokeWidth={2} />;
}

/**
 * Who receives a shared notification, by Home Assistant person: the body of the sheets that choose people
 * (Sicurezza › Avvisi › Persone da avvisare, Rifiuti › Chi lo riceve). A grouped list as the Persone of
 * impostazioni.html, with the tick of a choice at the right of each chosen person (GlassChoiceRows).
 *
 * Controlled and stateless towards storage: it only reports person ids through `onChange`. It never knows
 * where a person is notified. A person whose status changes, or who disappears from Home Assistant, stays
 * chosen until the administrator removes them.
 */
export function PersonRecipientList({
  value,
  onChange,
  states,
  recipients,
  online,
  disabled = false,
  maxRecipients,
  resolveAssetUrl,
}: PersonRecipientListProps) {
  const { locale } = useI18n();
  const copy = useMemo(() => personRecipientCopy(locale), [locale]);
  const collator = useMemo(() => new Intl.Collator(locale, { sensitivity: 'base', numeric: true }), [locale]);
  const { state, load } = recipients;
  const [query, setQuery] = useState('');
  const picture = (url: string | null) => (url && resolveAssetUrl ? resolveAssetUrl(url) : url);

  const loaded = state.status === 'ready' || (state.status === 'error' && state.recipients.length > 0);
  const rows = useMemo(
    () => (loaded ? buildRecipientRows(state.recipients, value, states, collator) : []),
    [collator, loaded, state.recipients, states, value],
  );
  const visible = useMemo(() => filterRows(rows, query, locale), [locale, query, rows]);
  const canEdit = !disabled && online && loaded;
  const atLimit = maxRecipients !== undefined && value.length >= maxRecipients;

  const toggle = (row: RecipientRow) => {
    if (!canEdit) return;
    const next = toggleRecipient(value, row, maxRecipients);
    if (next !== value) onChange([...next]);
  };

  const errorText = state.status === 'error'
    ? state.error === 'unauthorized' ? copy('unauthorized') : state.error === 'unsupported' ? copy('unsupported') : copy('error')
    : null;
  const canRetry = state.status === 'error' && state.error !== 'unauthorized' && state.error !== 'unsupported';

  return (
    <div className="flex flex-col gap-3">
      {loaded && rows.length > 0 ? (
        <GlassSearchField value={query} onChange={setQuery} label={copy('search')} clearLabel={copy('clearSearch')} />
      ) : null}

      {errorText ? (
        <div role="alert">
          <GlassList ariaLabel={copy('sheetTitle')}>
            <GlassListRow
              title={errorText}
              icon={<AlertTriangle size={16} strokeWidth={2.2} />}
              iconShape="square"
              tone="danger"
              action={canRetry ? { label: copy('retry'), onPress: () => void load() } : undefined}
            />
          </GlassList>
        </div>
      ) : null}

      {state.status === 'loading' && !loaded ? <GlassSkeleton shape="rows" label={copy('loading')} /> : null}

      {loaded && rows.length === 0 ? (
        <GlassList ariaLabel={copy('sheetTitle')}>
          <GlassListRow title={copy('empty')} note={copy('emptyHint')} icon={<Users size={16} strokeWidth={2.2} />} iconShape="square" muted />
        </GlassList>
      ) : null}

      {loaded && rows.length > 0 ? (
        <GlassList ariaLabel={copy('sheetTitle')}>
          {visible.length === 0 ? <GlassListRow title={copy('noMatch')} muted /> : null}
          {visible.map((row) => {
            const flagged = row.status === 'removed' || row.status === 'ambiguous';
            const name = row.status === 'removed' ? copy('removed') : row.name ?? copy('unnamed');
            const hint = STATUS_HINT[row.status];
            // A chosen person can always be removed; a new one needs a choosable person and room.
            const actionable = canEdit && (row.selected || (row.canAdd && !atLimit));
            return (
              <GlassListRow
                key={row.personId}
                role="checkbox"
                ariaLabel={row.selected && row.status === 'removed' ? copy('remove', { name }) : name}
                title={name}
                note={
                  <>
                    {row.status !== 'removed' ? <span className="block">{copy(STATUS_COPY[row.status])}</span> : null}
                    {hint ? <span className="block">{copy(hint)}</span> : null}
                  </>
                }
                icon={flagged ? <AlertTriangle size={16} strokeWidth={2.2} /> : <PersonAvatar name={row.name} picture={picture(row.picture)} />}
                tone={flagged ? 'warning' : undefined}
                selected={row.selected}
                disabled={!actionable}
                onPress={() => toggle(row)}
              />
            );
          })}
        </GlassList>
      ) : null}

      {!online ? (
        <p role="status" className="glass-list-footer">{copy('offline')}</p>
      ) : atLimit && canEdit ? (
        <p role="status" className="glass-list-footer">{copy('limit', { count: maxRecipients ?? 0 })}</p>
      ) : null}
    </div>
  );
}

export default PersonRecipientList;
