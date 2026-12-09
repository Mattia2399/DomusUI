import React from 'react';
import GlassSheet from '../../components/ui/GlassSheet';
import { GlassChoiceRows } from '../../components/ui/GlassListRow';
import GlassSearchField from '../../components/ui/GlassSearchField';
import { useDevicesTranslations } from '../../i18n/devicesTranslations';
import { useI18n } from '../../i18n/I18nProvider';

export type AccessoryCandidate = { id: string; name: string; roomName: string | null; kind?: string };

/** Choose accessories from other rooms, or from none, to bring into this room. */
export function AddAccessoriesSheet({
  isOpen,
  title,
  candidates,
  emptyLabel,
  busy,
  onClose,
  onAdd,
}: {
  isOpen: boolean;
  title: string;
  candidates: AccessoryCandidate[];
  emptyLabel: string;
  busy: boolean;
  onClose: () => void;
  onAdd: (ids: string[]) => Promise<boolean>;
}) {
  const dt = useDevicesTranslations();
  const { locale, t } = useI18n();
  const [query, setQuery] = React.useState('');
  const [chosen, setChosen] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setChosen({});
  }, [isOpen]);

  const needle = query.trim().toLocaleLowerCase(locale);
  const shown = candidates.filter((candidate) => !needle || candidate.name.toLocaleLowerCase(locale).includes(needle));
  const ids = candidates.filter((candidate) => chosen[candidate.id]).map((candidate) => candidate.id);

  return (
    <GlassSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      layout="auto"
      action={{
        label: dt('addCount', { count: ids.length }),
        disabled: ids.length === 0 || busy,
        onPress: () => void onAdd(ids).then((done) => done && onClose()),
      }}
    >
      <div className="flex flex-col gap-3">
        <GlassSearchField value={query} onChange={setQuery} label={dt('searchDevices')} clearLabel={t('common.clearSearch')} />
        {shown.length === 0 ? (
          <p className="dv-t2 m-0 text-sm">{emptyLabel}</p>
        ) : (
          <GlassChoiceRows
            ariaLabel={title}
            multiple
            options={shown.map((candidate) => ({
              value: candidate.id,
              label: candidate.name,
              note: [candidate.kind, candidate.roomName ? dt('nowIn', { room: candidate.roomName }) : dt('noRoom')].filter(Boolean).join(' · '),
            }))}
            value={ids}
            onChange={(id) => setChosen((current) => ({ ...current, [id]: !current[id] }))}
          />
        )}
      </div>
    </GlassSheet>
  );
}

export default AddAccessoriesSheet;
