import React from 'react';
import {
  Activity,
  Blinds,
  Bot,
  Camera,
  CalendarDays,
  ChevronLeft,
  CloudSun,
  Droplets,
  Fan,
  Lightbulb,
  LockKeyhole,
  Music2,
  Shield,
  Sparkles,
  Thermometer,
  ToggleRight,
  Type,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import type { HaArea } from '../../hooks/useHaLiveConnection';
import type { HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { DashboardHouseContext } from '../../services/dashboardHouseContext';
import type { MockEntityStateMap } from '../../types/ha';
import { SECTION_CATALOG, WIDGET_CATALOG, type SectionKind, type WidgetKind } from '../../types/dashboardModels';
import { isLegacyStackKind, LEGACY_STACKS_READ_ONLY } from '../dashboard/legacyStacks';
import { EntityPicker } from '../editor/EntityPicker';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassSearchField } from '../ui/GlassSearchField';
import { GlassSegmented } from '../ui/GlassSegmented';
import { cardEntityIdsOf, pickerEntitiesOf } from './deviceEntities';
import './panelEditor.css';

/*
 * "Aggiungi" (docs/design/modifica/dashboard-modifica.html, point 9 of 02/12): in the same container as
 * the panel of a card (sheet, window or column). Card or Sezioni and a search; a touch on the type, then
 * "Quale luce?" with the devices of that type, a touch on one: the card lands at the bottom, selected.
 * Without a device of that type the card is added as before, to be set up in Dispositivo.
 */

type Family = 'controls' | 'comfort' | 'security' | 'entertainment' | 'services';
const FAMILIES: Family[] = ['controls', 'comfort', 'security', 'entertainment', 'services'];
const FAMILY_KEYS: Record<Family, TranslationKey> = {
  controls: 'home.catalog.family.controls',
  comfort: 'home.catalog.family.comfort',
  security: 'home.catalog.family.security',
  entertainment: 'home.catalog.family.entertainment',
  services: 'home.catalog.family.services',
};

const WIDGET_META: Record<WidgetKind, { label: TranslationKey; description: TranslationKey; family: Family; icon: LucideIcon }> = {
  light: { label: 'home.catalog.widget.light', description: 'home.catalog.description.light', family: 'controls', icon: Lightbulb },
  switch: { label: 'home.catalog.widget.switch', description: 'home.catalog.description.switch', family: 'controls', icon: ToggleRight },
  fan: { label: 'home.catalog.widget.fan', description: 'home.catalog.description.fan', family: 'controls', icon: Fan },
  cover: { label: 'home.catalog.widget.cover', description: 'home.catalog.description.cover', family: 'controls', icon: Blinds },
  lock: { label: 'home.catalog.widget.lock', description: 'home.catalog.description.lock', family: 'controls', icon: LockKeyhole },
  humidifier: { label: 'home.catalog.widget.humidifier', description: 'home.catalog.description.humidifier', family: 'comfort', icon: Droplets },
  climate: { label: 'home.catalog.widget.climate', description: 'home.catalog.description.climate', family: 'comfort', icon: Thermometer },
  sensor: { label: 'home.catalog.widget.sensor', description: 'home.catalog.description.sensor', family: 'comfort', icon: Activity },
  alarm: { label: 'home.catalog.widget.alarm', description: 'home.catalog.description.alarm', family: 'security', icon: Shield },
  camera: { label: 'home.catalog.widget.camera', description: 'home.catalog.description.camera', family: 'security', icon: Camera },
  media: { label: 'home.catalog.widget.media', description: 'home.catalog.description.media', family: 'entertainment', icon: Music2 },
  vacuum: { label: 'home.catalog.widget.vacuum', description: 'home.catalog.description.vacuum', family: 'services', icon: Bot },
  calendar: { label: 'home.catalog.widget.calendar', description: 'home.catalog.description.calendar', family: 'services', icon: CalendarDays },
  members: { label: 'home.catalog.widget.members', description: 'home.catalog.description.members', family: 'services', icon: Users },
};

const SECTION_META: Partial<Record<SectionKind, { label: TranslationKey; description: TranslationKey; icon: LucideIcon }>> = {
  greeting: { label: 'home.catalog.section.greeting', description: 'home.catalog.description.greeting', icon: Type },
  weather: { label: 'home.catalog.section.weather', description: 'home.catalog.description.weather', icon: CloudSun },
  scenes: { label: 'home.catalog.section.scenes', description: 'home.catalog.description.scenes', icon: Sparkles },
};

export type AddPanelProps = {
  /** A phone or a tablet: in a sheet or a window, not in the column. */
  compact: boolean;
  entityOptions: Readonly<Record<WidgetKind, readonly string[]>>;
  haEntityIds: readonly string[];
  haStates: MockEntityStateMap;
  entityRegistry?: readonly HaEntityRegistryEntry[];
  areas?: readonly HaArea[];
  houseContext?: DashboardHouseContext | null;
  /** The card of this kind, with the device chosen (none when the kind has no device here). */
  onAddCard: (kind: WidgetKind, choice?: { entityId: string; title: string }) => void;
  onAddSection: (kind: SectionKind) => void;
  onClose: () => void;
};

type Tab = 'cards' | 'sections';

export default function AddPanel(props: AddPanelProps) {
  const { t } = useI18n();
  const [tab, setTab] = React.useState<Tab>('cards');
  const [query, setQuery] = React.useState('');
  const [kind, setKind] = React.useState<WidgetKind | null>(null);
  const label = (key: TranslationKey) => t(key);
  const normalized = query.trim().toLocaleLowerCase();
  const matches = (...texts: string[]) => !normalized || texts.join(' ').toLocaleLowerCase().includes(normalized);

  const candidatesOf = (of: WidgetKind) => cardEntityIdsOf(of, props.haEntityIds, props.entityOptions[of] ?? []);
  const chooseKind = (of: WidgetKind) => {
    // Without a device of this kind the card is added as before, to be set up in Dispositivo.
    if (candidatesOf(of).length === 0) props.onAddCard(of);
    else setKind(of);
  };

  const sectionKinds = SECTION_CATALOG.map((item) => item.kind).filter(
    (of) => SECTION_META[of] && !(LEGACY_STACKS_READ_ONLY && isLegacyStackKind(of)),
  );

  const head = (title: string, back?: () => void) => (
    <header className={back ? 'panel-editor-head has-back' : 'panel-editor-head'}>
      {back ? (
        <GlassButton variant="soft" className="panel-editor-back is-round" aria-label={t('common.back')} onClick={back}>
          <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
        </GlassButton>
      ) : null}
      <span>
        {back ? <span>{t('home.add.title')}</span> : null}
        <h3>{title}</h3>
      </span>
      <GlassButton variant="soft" className="panel-editor-back is-round" aria-label={t('home.add.close')} onClick={props.onClose}>
        <X size={18} strokeWidth={2.4} aria-hidden="true" />
      </GlassButton>
    </header>
  );

  if (kind) {
    const entities = pickerEntitiesOf(candidatesOf(kind), props.haStates, props.entityRegistry, props.areas, props.houseContext);
    const kindName = label(WIDGET_META[kind].label).toLocaleLowerCase();
    return (
      <div className={`panel-editor ${props.compact ? 'is-sheet' : 'is-column'}`} data-testid="add-panel">
        {head(t('home.add.which', { kind: kindName }), () => setKind(null))}
        <div className="panel-editor-scroll">
          <div className="panel-editor-tab">
            <EntityPicker
              entities={entities}
              showFilters={false}
              onPick={(entityId) => props.onAddCard(kind, { entityId, title: entities.find((entity) => entity.entityId === entityId)?.name ?? entityId })}
            />
            <p className="panel-editor-note">{t('home.add.landsCard')}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`panel-editor ${props.compact ? 'is-sheet' : 'is-column'}`} data-testid="add-panel">
      {head(t('home.add.title'))}
      <GlassSegmented<Tab>
        ariaLabel={t('home.catalog.componentTypeAria')}
        options={[
          { value: 'cards', label: t('home.catalog.cards') },
          { value: 'sections', label: t('home.catalog.sections') },
        ]}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setQuery('');
        }}
      />
      <div className="panel-editor-scroll">
        <div className="panel-editor-tab">
          <GlassSearchField
            value={query}
            onChange={setQuery}
            label={tab === 'cards' ? t('home.catalog.searchCard') : t('home.catalog.searchSection')}
            placeholder={tab === 'cards' ? t('home.catalog.searchCard') : t('home.catalog.searchSection')}
            clearLabel={t('home.add.close')}
          />
          {tab === 'cards' ? (
            FAMILIES.map((family) => {
              const kinds = WIDGET_CATALOG.map((item) => item.kind).filter(
                (of) => WIDGET_META[of].family === family && matches(label(WIDGET_META[of].label), label(WIDGET_META[of].description), label(FAMILY_KEYS[family])),
              );
              if (!kinds.length) return null;
              return (
                <GlassList key={family} caption={label(FAMILY_KEYS[family])} ariaLabel={label(FAMILY_KEYS[family])}>
                  {kinds.map((of) => {
                    const Icon = WIDGET_META[of].icon;
                    return (
                      <GlassListRow
                        key={of}
                        icon={<Icon size={17} aria-hidden="true" />}
                        iconShape="square"
                        tone="accent"
                        title={label(WIDGET_META[of].label)}
                        note={label(WIDGET_META[of].description)}
                        opens
                        onPress={() => chooseKind(of)}
                      />
                    );
                  })}
                </GlassList>
              );
            })
          ) : (
            <>
              <GlassList ariaLabel={t('home.catalog.sections')}>
                {sectionKinds
                  .filter((of) => matches(label(SECTION_META[of]!.label), label(SECTION_META[of]!.description)))
                  .map((of) => {
                    const meta = SECTION_META[of]!;
                    const Icon = meta.icon;
                    return (
                      <GlassListRow
                        key={of}
                        icon={<Icon size={17} aria-hidden="true" />}
                        iconShape="square"
                        tone="accent"
                        title={label(meta.label)}
                        note={label(meta.description)}
                        onPress={() => props.onAddSection(of)}
                      />
                    );
                  })}
              </GlassList>
              <p className="panel-editor-note">{t('home.add.landsSection')}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
