import React from 'react';
import {
  Activity,
  Blinds,
  Bot,
  CalendarDays,
  Camera,
  ChevronLeft,
  Droplets,
  Fan,
  Lightbulb,
  LockKeyhole,
  Music2,
  Plus,
  Shield,
  Thermometer,
  ToggleRight,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useSectionEditorWords } from '../../i18n/sectionEditorTranslations';
import type { DashboardStateShape } from '../../hooks/useDashboardState';
import type { DashboardSection, SceneIconKey, SceneKey, WeatherSecondaryInfo, Widget, WidgetKind } from '../../types/dashboardModels';
import type { DashboardGroupEditor } from '../dashboard/groups/useDashboardGroups';
import { FoldRow, useOneOpen } from '../editor/FoldRow';
import { IconPicker } from '../editor/IconPicker';
import type { EditorIcons } from '../editor/editorIcons';
import { ReorderList } from '../editor/ReorderList';
import { GlassButton } from '../ui/GlassButton';
import { GlassCombobox } from '../ui/GlassCombobox';
import { GlassConfirm } from '../ui/GlassConfirm';
import { GlassList } from '../ui/GlassList';
import { GlassChoiceRows, GlassListRow } from '../ui/GlassListRow';
import { GlassSegmented } from '../ui/GlassSegmented';
import { GlassSelectMenu } from '../ui/GlassSelectMenu';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import { GlassTextArea } from '../ui/GlassTextArea';
import { GlassTextInput } from '../ui/GlassTextInput';
import { GlassSwitch } from '../ui/GlassSwitch';
import { ScenesCard, getSceneIconNode, SCENE_ICON_OPTIONS, SCENES_CATALOG } from '../widgets/ScenesCard';
import {
  SCENE_ACTION_SERVICE_SUGGESTIONS,
  reorderScenes,
  resolveSceneAction,
  resolveSceneActionStatus,
  resolveSceneIconKey,
  resolveSceneLabel,
  resolveWeatherSecondaryInfoOptions,
  scenesInView,
  toggleSceneInView,
  upsertSceneAction,
  upsertSceneIcon,
  upsertSceneLabel,
  type SceneActionStatus,
} from './sectionModel';
import './panelEditor.css';

const GridV2ScenesCard = React.lazy(() => import('../widgets/GridV2ScenesCard'));

export type SectionEditorProps = {
  section: DashboardSection;
  /** A phone or a tablet: the panel is in a sheet or a window, not in the column. */
  compact: boolean;
  /** The Home uses the v2 measures: the scenes are a strip on the page. */
  gridMetricsV2: boolean;
  userName: string;
  onUpdateUserName: (name: string) => void;
  /** The title and subtitle the greeting writes by itself. */
  greetingDefaults: { title: string; subtitle: string } | null;
  weather: DashboardStateShape['weather'];
  haConnected: boolean;
  haEntityIds: readonly string[];
  onUpdateSection: (id: string, updater: (section: DashboardSection) => DashboardSection) => void;
  /** On a v2 Home, the Meteo card has three sizes on each screen (saluto-scene-meteo.html, B). */
  weatherSize?: { active: WeatherSize | null; pick: (size: WeatherSize) => void };
  /** A group: its cards, those of the Dashboard it could take, and the moves (roadmap 44). */
  group?: DashboardGroupEditor;
  onRemove: () => void;
  onDone: () => void;
};

type Words = ReturnType<typeof useSectionEditorWords>;
type WeatherSize = 'mini' | 'standard' | 'large';
type Tab = 'appearance' | 'content';

/*
 * The panel of a section of the Dashboard (docs/design/modifica/dashboard-modifica.html, decisions of
 * 02/12 and the table of 03/12): the same head and tabs as the panel of a card. Scenari and Meteo have
 * Aspetto and Contenuto, the greeting Aspetto and Meteo; at the bottom "Togli la sezione dalla Dashboard".
 * Every choice writes the same fields of the section as before.
 */
export default function SectionEditor(props: SectionEditorProps) {
  const words = useSectionEditorWords();
  const { section } = props;
  const [tab, setTab] = React.useState<Tab>('appearance');
  const [scene, setScene] = React.useState<SceneKey | null>(null);
  const [adding, setAdding] = React.useState(false);
  React.useEffect(() => {
    setTab('appearance');
    setScene(null);
    setAdding(false);
  }, [section.id]);
  const update = (updater: (current: DashboardSection) => DashboardSection) => props.onUpdateSection(section.id, updater);
  const kindName = section.kind === 'scenes'
    ? words('kindScenes')
    : section.kind === 'group' ? words('kindGroup') : section.kind === 'greeting' ? words('kindGreeting') : words('kindWeather');
  const title = section.kind === 'scenes' || section.kind === 'group' ? section.title?.trim() || kindName : kindName;
  const detail = Boolean(scene) || adding;

  return (
    <div className={`panel-editor ${props.compact ? 'is-sheet' : 'is-column'}`} data-testid="section-editor">
      {/* In the detail of a scene the round ‹ stands in the head, on the row of the title and of Fine. */}
      <header className={detail ? 'panel-editor-head has-back' : 'panel-editor-head'}>
        {detail ? (
          <GlassButton variant="soft" className="panel-editor-back is-round" aria-label={words('back')} onClick={() => { setScene(null); setAdding(false); }}>
            <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
          </GlassButton>
        ) : null}
        <span>
          <span>{adding ? title : words('edit')}</span>
          <h3>{adding ? words('groupAddTitle') : title}</h3>
        </span>
        <GlassButton variant="filled" onClick={props.onDone}>
          {words('done')}
        </GlassButton>
      </header>
      {detail || section.kind === 'group' ? null : (
        <GlassSegmented<Tab>
          ariaLabel={words('tabs')}
          options={[
            { value: 'appearance', label: words('tabAppearance') },
            { value: 'content', label: section.kind === 'greeting' ? words('tabWeather') : words('tabContent') },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}
      <div className="panel-editor-scroll">
        {section.kind === 'group' ? (
          adding && props.group ? (
            <GroupAdd group={props.group} words={words} onDone={() => setAdding(false)} />
          ) : (
            <GroupContent {...props} words={words} update={update} onAdd={() => setAdding(true)} />
          )
        ) : section.kind === 'scenes' ? (
          scene ? (
            <SceneDetail {...props} words={words} sceneId={scene} update={update} />
          ) : tab === 'appearance' ? (
            <ScenesAppearance {...props} words={words} update={update} />
          ) : (
            <ScenesContent {...props} words={words} update={update} onOpen={setScene} />
          )
        ) : section.kind === 'greeting' ? (
          tab === 'appearance' ? (
            <GreetingAppearance {...props} words={words} update={update} />
          ) : (
            <WeatherFields {...props} words={words} update={update} withToggle />
          )
        ) : tab === 'appearance' ? (
          <WeatherShape {...props} words={words} update={update} />
        ) : (
          <WeatherFields {...props} words={words} update={update} />
        )}
      </div>
    </div>
  );
}

type PartProps = SectionEditorProps & { words: Words; update: (updater: (current: DashboardSection) => DashboardSection) => void };

function RemoveSection({ words, onRemove }: Pick<PartProps, 'words' | 'onRemove'>) {
  return (
    <div className="panel-editor-danger">
      <GlassConfirm danger label={words('remove')} question={words('removeConfirm')} confirmLabel={words('remove')} cancelLabel={words('cancel')} onConfirm={onRemove} />
    </div>
  );
}

function ToggleRow({ title, note, checked, onChange }: { title: string; note?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <GlassListRow title={title} note={note} trailing={<GlassSwitch checked={checked} onChange={onChange} label={title} tone="green" />} />;
}

/* ---------- Gruppo (gruppi-card.html, roadmap 44) ---------- */

const KIND_ICONS: Record<WidgetKind, LucideIcon> = {
  light: Lightbulb,
  switch: ToggleRight,
  fan: Fan,
  humidifier: Droplets,
  climate: Thermometer,
  camera: Camera,
  sensor: Activity,
  media: Music2,
  alarm: Shield,
  vacuum: Bot,
  lock: LockKeyhole,
  cover: Blinds,
  calendar: CalendarDays,
  members: Users,
};

function cardRow(card: Widget) {
  const Icon = KIND_ICONS[card.kind] ?? Activity;
  return { id: card.id, name: card.title?.trim() || card.entityId || card.id, icon: <Icon size={17} aria-hidden="true" /> };
}

function GroupContent({ section, group, words, update, onAdd }: PartProps & { onAdd: () => void }) {
  const fold = useOneOpen<'name' | 'action'>();
  const members = group?.members ?? [];
  const rows = members.map(cardRow);
  const { t } = useI18n();
  const choices = groupActionChoices(group, words, (id) => t(`card.scene.${id}`));
  const chosen = section.groupAction === 'scene' && section.groupScene
    ? `scene:${section.groupScene.sectionId}:${section.groupScene.sceneId}`
    : section.groupAction && section.groupAction !== 'scene' ? section.groupAction : 'none';
  const shown = choices.some((choice) => choice.value === chosen) ? chosen : 'none';
  const choose = (value: string) => update((current) => {
    if (value.startsWith('scene:')) {
      const [, sectionId, sceneId] = value.split(':');
      return { ...current, groupAction: 'scene', groupScene: { sectionId, sceneId: sceneId as SceneKey } };
    }
    return { ...current, groupAction: value as 'none' | 'brightness' | 'allOff', groupScene: undefined };
  });
  return (
    <div className="panel-editor-tab">
      <FoldRow label={words('name')} value={section.title?.trim() || words('kindGroup')} open={fold.isOpen('name')} onToggle={() => fold.toggle('name')}>
        <GlassTextInput
          label={words('name')}
          value={section.title ?? ''}
          placeholder={words('kindGroup')}
          clearLabel={words('clear')}
          maxLength={60}
          describeProblem={() => words('nameTooLong')}
          onCommit={(next) => update((current) => ({ ...current, title: next }))}
        />
      </FoldRow>
      {group ? (
        <FoldRow
          label={words('groupAction')}
          value={choices.find((choice) => choice.value === shown)?.label ?? words('groupActionNone')}
          open={fold.isOpen('action')}
          onToggle={() => fold.toggle('action')}
        >
          <GlassChoiceRows
            ariaLabel={words('groupAction')}
            options={choices}
            value={shown}
            onChange={choose}
            footer={<p className="panel-editor-note">{words('groupActionNote')}</p>}
          />
        </FoldRow>
      ) : null}
      <section>
        <h4 className="panel-editor-heading">{words('groupCards', { n: members.length })}</h4>
        {rows.length ? (
          <ReorderList
            label={words('groupCards', { n: members.length })}
            items={rows}
            onReorder={(ids) => group?.onOrder(ids)}
            renderItem={(item) => (
              <GlassListRow
                icon={item.icon}
                iconShape="square"
                title={item.name}
                action={{ label: words('groupTakeOut'), ariaLabel: words('groupTakeOutAria', { name: item.name }), onPress: () => group?.onTakeOut(item.id) }}
              />
            )}
          />
        ) : (
          <p className="panel-editor-note">{words('groupNone')}</p>
        )}
        {rows.length > 1 ? <p className="panel-editor-note">{words('groupOrderNote')}</p> : null}
        <GlassList ariaLabel={words('groupAdd')}>
          <GlassListRow icon={<Plus size={17} aria-hidden="true" />} iconShape="square" tone="accent" title={words('groupAdd')} opens onPress={onAdd} />
        </GlassList>
      </section>
      {group ? (
        <div className="panel-editor-danger">
          <GlassConfirm danger label={words('groupDissolve')} question={words('groupDissolveConfirm')} confirmLabel={words('groupDissolve')} cancelLabel={words('cancel')} onConfirm={group.onDissolve} />
        </div>
      ) : null}
    </div>
  );
}

/** The actions a group can have beside its X, the suggested one marked (gruppi-funzioni.html). */
function groupActionChoices(group: DashboardGroupEditor | undefined, words: Words, sceneName: (id: SceneKey) => string) {
  const suggested = (kind: string) => (group?.suggested === kind ? words('groupActionSuggested') : undefined);
  const choices: { value: string; label: string; note?: string }[] = [];
  if (group?.actions.includes('brightness')) choices.push({ value: 'brightness', label: words('groupActionBrightness'), note: suggested('brightness') });
  if (group?.actions.includes('allOff')) choices.push({ value: 'allOff', label: words('groupActionAllOff'), note: suggested('allOff') });
  for (const scene of group?.actions.includes('scene') ? group.scenes : []) {
    const name = scene.label ?? sceneName(scene.sceneId);
    choices.push({ value: `scene:${scene.sectionId}:${scene.sceneId}`, label: words('groupActionScene', { name }) });
  }
  choices.push({ value: 'none', label: words('groupActionNone') });
  return choices;
}

function GroupAdd({ group, words, onDone }: { group: DashboardGroupEditor; words: Words; onDone: () => void }) {
  const [picked, setPicked] = React.useState<readonly string[]>([]);
  const rows = group.candidates.map(cardRow);
  const toggle = (id: string) => setPicked((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  return (
    <div className="panel-editor-tab panel-editor-detail">
      {rows.length ? (
        <section>
          <GlassList ariaLabel={words('groupAddTitle')}>
            {rows.map((row) => (
              <GlassListRow
                key={row.id}
                icon={row.icon}
                iconShape="square"
                title={row.name}
                selected={picked.includes(row.id)}
                role="checkbox"
                onPress={() => toggle(row.id)}
              />
            ))}
          </GlassList>
          <p className="panel-editor-note">{words('groupAddNote')}</p>
        </section>
      ) : (
        <p className="panel-editor-note">{words('groupAddNone')}</p>
      )}
      <GlassButton
        variant="filled"
        disabled={picked.length === 0}
        onClick={() => {
          group.onAdd(picked);
          onDone();
        }}
      >
        {words('groupAddConfirm', { n: picked.length })}
      </GlassButton>
    </div>
  );
}

/* ---------- Scenari ---------- */

function ScenesAppearance({ section, gridMetricsV2, words, update, onRemove }: PartProps) {
  const fold = useOneOpen<'name'>();
  const scenes = scenesInView(section);
  const showBackground = section.scenesShowBackground ?? !gridMetricsV2;
  const showBorder = section.scenesShowBorder ?? !gridMetricsV2;
  const shownTitle = section.title ?? words('kindScenes');
  const showTitle = section.scenesShowTitle !== false;
  return (
    <div className="panel-editor-tab">
      <div className="panel-editor-card-preview" aria-label={words('preview')}>
        <div className="h-[7rem] w-full">
          {gridMetricsV2 ? (
            <React.Suspense fallback={<GlassSkeleton shape="card" />}>
              <GridV2ScenesCard title={shownTitle} showTitle={showTitle} scenes={scenes} sceneLabels={section.sceneLabels} sceneIcons={section.sceneIcons} framed />
            </React.Suspense>
          ) : (
            <ScenesCard title={shownTitle} scenes={scenes} sceneLabels={section.sceneLabels} sceneIcons={section.sceneIcons} compact />
          )}
        </div>
      </div>
      <FoldRow label={words('name')} value={shownTitle} open={fold.isOpen('name')} onToggle={() => fold.toggle('name')}>
        <GlassTextInput
          label={words('name')}
          value={section.title ?? ''}
          placeholder={words('kindScenes')}
          clearLabel={words('clear')}
          maxLength={60}
          describeProblem={() => words('nameTooLong')}
          onCommit={(next) => update((current) => ({ ...current, title: next }))}
        />
      </FoldRow>
      <GlassList ariaLabel={words('tabAppearance')}>
        <ToggleRow title={words('showTitle')} checked={showTitle} onChange={(next) => update((current) => ({ ...current, scenesShowTitle: next }))} />
        <ToggleRow title={words('background')} checked={showBackground} onChange={(next) => update((current) => ({ ...current, scenesShowBackground: next }))} />
        <ToggleRow title={words('border')} checked={showBorder} onChange={(next) => update((current) => ({ ...current, scenesShowBorder: next }))} />
      </GlassList>
      <RemoveSection words={words} onRemove={onRemove} />
    </div>
  );
}

const SCENE_STATUS_WORD: Record<SceneActionStatus, 'sceneHiddenNote' | 'sceneMissingScript' | 'sceneMissingService' | 'sceneInvalidJson' | 'sceneScript' | 'sceneService'> = {
  hidden: 'sceneHiddenNote',
  missingScript: 'sceneMissingScript',
  missingService: 'sceneMissingService',
  invalidJson: 'sceneInvalidJson',
  script: 'sceneScript',
  service: 'sceneService',
};

function sceneRowOf(section: DashboardSection, sceneId: SceneKey) {
  const item = SCENES_CATALOG.find((entry) => entry.id === sceneId)!;
  return {
    id: sceneId,
    name: resolveSceneLabel(section, sceneId, item.label),
    icon: getSceneIconNode(resolveSceneIconKey(section, sceneId, item.defaultIcon), 17),
    color: `rgb(${item.accentRgb})`,
  };
}

function ScenesContent({ section, words, update, onRemove, onOpen }: PartProps & { onOpen: (id: SceneKey) => void }) {
  const shown = scenesInView(section);
  const hidden = SCENES_CATALOG.map((item) => item.id).filter((id) => !shown.includes(id));
  const row = (sceneId: SceneKey) => {
    const scene = sceneRowOf(section, sceneId);
    const status = resolveSceneActionStatus(section, sceneId, shown.includes(sceneId));
    // Under a shown scene what it does, or what it misses; a hidden one already sits under "Nascoste".
    const note = status === 'hidden' ? undefined : words(SCENE_STATUS_WORD[status]);
    return <GlassListRow icon={scene.icon} iconShape="square" iconColor={scene.color} title={scene.name} note={note} opens onPress={() => onOpen(sceneId)} />;
  };
  return (
    <div className="panel-editor-tab">
      <section>
        <h4 className="panel-editor-heading">{words('scenesInView', { n: shown.length, of: SCENES_CATALOG.length })}</h4>
        {shown.length ? (
          <ReorderList
            label={words('scenesInView', { n: shown.length, of: SCENES_CATALOG.length })}
            items={shown.map((id) => sceneRowOf(section, id))}
            onReorder={(ids) => update((current) => reorderScenes(current, ids))}
            renderItem={(item) => row(item.id)}
          />
        ) : (
          <p className="panel-editor-note">{words('scenesNone')}</p>
        )}
        {shown.length > 1 ? <p className="panel-editor-note">{words('scenesOrderNote')}</p> : null}
      </section>
      {hidden.length ? (
        <section>
          <h4 className="panel-editor-heading">{words('scenesHidden')}</h4>
          <GlassList ariaLabel={words('scenesHidden')}>{hidden.map((id) => <React.Fragment key={id}>{row(id)}</React.Fragment>)}</GlassList>
        </section>
      ) : null}
      <RemoveSection words={words} onRemove={onRemove} />
    </div>
  );
}

/* The icons of the scenes, for the same picker as the icons of the controls of a card. */
const SCENE_PICKER_ICONS: EditorIcons = Object.fromEntries(
  SCENE_ICON_OPTIONS.map((option) => [
    option.id,
    { icon: (({ size }: { size?: number }) => getSceneIconNode(option.id, size)) as unknown as LucideIcon, name: option.label },
  ]),
);

/*
 * The detail of one scene, in the same surface (REGOLE-app.md §4, 26/11): the round ‹ is in the head of the
 * panel; here the icon beside the name, where the scene is, what it does.
 */
function SceneDetail({ section, words, update, sceneId, haConnected, haEntityIds }: PartProps & { sceneId: SceneKey }) {
  const [choosingIcon, setChoosingIcon] = React.useState(false);
  const item = SCENES_CATALOG.find((entry) => entry.id === sceneId)!;
  const shown = scenesInView(section).includes(sceneId);
  const iconKey = resolveSceneIconKey(section, sceneId, item.defaultIcon);
  const iconName = SCENE_ICON_OPTIONS.find((option) => option.id === iconKey)?.label ?? iconKey;
  const action = resolveSceneAction(section, sceneId);
  const actionType = action.type === 'service' ? 'service' : 'script';
  const status = resolveSceneActionStatus(section, sceneId, shown);
  const problem = status === 'missingScript' || status === 'missingService' || status === 'invalidJson' ? words(SCENE_STATUS_WORD[status]) : null;
  const scripts = haConnected ? haEntityIds.filter((id) => id.startsWith('script.')) : [];
  const setAction = (patch: Parameters<typeof upsertSceneAction>[2]) => update((current) => upsertSceneAction(current, sceneId, patch));
  return (
    <div className="panel-editor-tab panel-editor-detail">
      <section>
        {/* The icon and the name of the scene, as the icon and the name of a control of a card. */}
        <div className="panel-editor-name-row">
          <GlassButton
            variant="soft"
            className="panel-editor-icon-button"
            aria-label={words('chooseIcon', { name: iconName })}
            aria-expanded={choosingIcon}
            onClick={() => setChoosingIcon((open) => !open)}
          >
            {getSceneIconNode(iconKey, 20)}
          </GlassButton>
          <GlassTextInput
            label={words('name')}
            value={section.sceneLabels?.[sceneId] ?? ''}
            placeholder={item.label}
            clearLabel={words('clear')}
            maxLength={60}
            describeProblem={() => words('nameTooLong')}
            onCommit={(next) => update((current) => upsertSceneLabel(current, sceneId, next))}
          />
        </div>
        {choosingIcon ? (
          <IconPicker
            icons={SCENE_PICKER_ICONS}
            label={words('sceneIcon')}
            value={section.sceneIcons?.[sceneId]}
            onChange={(next) => {
              update((current) => upsertSceneIcon(current, sceneId, (next ?? '') as SceneIconKey | ''));
              setChoosingIcon(false);
            }}
          />
        ) : null}
      </section>
      <section>
        <h4 className="panel-editor-heading">{words('inDashboard')}</h4>
        <GlassSegmented<'shown' | 'hidden'>
          ariaLabel={words('inDashboard')}
          options={[
            { value: 'shown', label: words('sceneShownOption') },
            { value: 'hidden', label: words('sceneHiddenNote') },
          ]}
          value={shown ? 'shown' : 'hidden'}
          onChange={(next) => {
            if ((next === 'shown') !== shown) update((current) => toggleSceneInView(current, sceneId));
          }}
        />
      </section>
      <section>
        <h4 className="panel-editor-heading">{words('sceneWhat')}</h4>
        <GlassSegmented<'script' | 'service'>
          ariaLabel={words('sceneWhat')}
          options={[
            { value: 'script', label: words('sceneScript') },
            { value: 'service', label: words('sceneService') },
          ]}
          value={actionType}
          onChange={(next) => setAction((current) => ({ ...current, type: next }))}
        />
      </section>
      {actionType === 'script' ? (
        <section>
          <GlassCombobox
            label={words('sceneScriptField')}
            value={action.scriptEntityId ?? ''}
            options={scripts}
            emptyLabel={words('sceneNoSuggestions')}
            placeholder={`script.${sceneId.replace(/-/g, '_')}`}
            onChange={(next) => setAction((current) => ({ ...current, type: 'script', scriptEntityId: next }))}
          />
        </section>
      ) : (
        <>
          <section>
            <GlassCombobox
              label={words('sceneServiceField')}
              value={action.service ?? ''}
              options={SCENE_ACTION_SERVICE_SUGGESTIONS}
              emptyLabel={words('sceneNoSuggestions')}
              placeholder="light.turn_on"
              onChange={(next) => setAction((current) => ({ ...current, type: 'service', service: next }))}
            />
          </section>
          <section>
            <GlassCombobox
              label={words('sceneDevice')}
              value={action.entityId ?? ''}
              options={[...haEntityIds]}
              emptyLabel={words('sceneNoSuggestions')}
              placeholder="light.salone"
              onChange={(next) => setAction((current) => ({ ...current, type: 'service', entityId: next }))}
            />
          </section>
          <section>
            <GlassTextArea
              label={words('scenePayload')}
              value={action.payloadJson ?? ''}
              placeholder='{"brightness_pct": 35}'
              onCommit={(next) => setAction((current) => ({ ...current, type: 'service', payloadJson: next }))}
            />
          </section>
        </>
      )}
      {problem ? <p className="panel-editor-note is-problem">{problem}</p> : null}
    </div>
  );
}

/* ---------- Saluto ---------- */

function GreetingAppearance({ section, words, update, onRemove, userName, onUpdateUserName, greetingDefaults, haConnected }: PartProps) {
  const fold = useOneOpen<'name' | 'title' | 'subtitle'>();
  const titleAuto = section.titleAuto ?? true;
  const subtitleAuto = section.subtitleAuto ?? true;
  const titleValue = titleAuto ? greetingDefaults?.title ?? '' : section.title ?? '';
  const subtitleValue = subtitleAuto ? greetingDefaults?.subtitle ?? '' : section.subtitle ?? '';
  return (
    <div className="panel-editor-tab">
      {haConnected ? (
        <GlassList ariaLabel={words('greetingName')}>
          <GlassListRow title={words('greetingName')} value={userName} note={words('greetingNameFromHa')} />
        </GlassList>
      ) : (
        <FoldRow label={words('greetingName')} value={userName} open={fold.isOpen('name')} onToggle={() => fold.toggle('name')}>
          <GlassTextInput
            label={words('greetingName')}
            value={userName}
            clearLabel={words('clear')}
            maxLength={60}
            describeProblem={() => words('nameTooLong')}
            onCommit={onUpdateUserName}
          />
        </FoldRow>
      )}
      <FoldRow label={words('greetingTitle')} value={titleAuto ? words('automatic') : titleValue} open={fold.isOpen('title')} onToggle={() => fold.toggle('title')}>
        <GlassList ariaLabel={words('greetingTitle')}>
          <ToggleRow
            title={words('automatic')}
            note={words('automaticNote')}
            checked={titleAuto}
            onChange={(nextAuto) => update((current) => ({
              ...current,
              titleAuto: nextAuto,
              title: !nextAuto && (!current.title || current.title.trim().length === 0) ? greetingDefaults?.title ?? '' : current.title,
            }))}
          />
        </GlassList>
        <GlassTextArea
          label={words('greetingTitle')}
          value={titleValue}
          disabled={titleAuto}
          onCommit={(next) => update((current) => ({ ...current, title: next }))}
        />
      </FoldRow>
      <FoldRow label={words('greetingSubtitle')} value={subtitleAuto ? words('automatic') : subtitleValue} open={fold.isOpen('subtitle')} onToggle={() => fold.toggle('subtitle')}>
        <GlassList ariaLabel={words('greetingSubtitle')}>
          <ToggleRow
            title={words('automatic')}
            note={words('automaticNote')}
            checked={subtitleAuto}
            onChange={(nextAuto) => update((current) => ({
              ...current,
              subtitleAuto: nextAuto,
              subtitle: !nextAuto && (!current.subtitle || current.subtitle.trim().length === 0) ? greetingDefaults?.subtitle ?? '' : current.subtitle,
            }))}
          />
        </GlassList>
        <GlassTextArea
          label={words('greetingSubtitle')}
          value={subtitleValue}
          disabled={subtitleAuto}
          onCommit={(next) => update((current) => ({ ...current, subtitle: next }))}
        />
      </FoldRow>
      <GlassList ariaLabel={words('showDate')}>
        <ToggleRow title={words('showDate')} checked={section.greetingShowDate ?? false} onChange={(next) => update((current) => ({ ...current, greetingShowDate: next }))} />
      </GlassList>
      <RemoveSection words={words} onRemove={onRemove} />
    </div>
  );
}

/* ---------- Meteo ---------- */

function WeatherShape(props: PartProps) {
  const { words, weatherSize, onRemove } = props;
  if (!weatherSize) return <WeatherLegacyShape {...props} />;
  const note = weatherSize.active === 'mini' ? words('sizeMiniNote') : weatherSize.active === 'standard' ? words('sizeStandardNote') : words('sizeLargeNote');
  return (
    <div className="panel-editor-tab">
      <section>
        <h4 className="panel-editor-heading">{words('size')}</h4>
        <GlassSegmented<WeatherSize | ''>
          ariaLabel={words('size')}
          options={[
            { value: 'mini', label: words('sizeMini') },
            { value: 'standard', label: words('sizeStandard') },
            { value: 'large', label: words('sizeLarge') },
          ]}
          value={weatherSize.active ?? ''}
          onChange={(next) => { if (next) weatherSize.pick(next); }}
        />
        <p className="panel-editor-note">{note}</p>
      </section>
      <RemoveSection words={words} onRemove={onRemove} />
    </div>
  );
}

function WeatherLegacyShape({ section, words, update, onRemove }: PartProps) {
  const shape = section.weatherLayout ?? 'auto';
  const note = shape === 'card' ? words('shapeCardNote') : shape === 'chip' ? words('shapeChipNote') : words('shapeAutoNote');
  return (
    <div className="panel-editor-tab">
      <section>
        <h4 className="panel-editor-heading">{words('shape')}</h4>
        <GlassSegmented<'auto' | 'card' | 'chip'>
          ariaLabel={words('shape')}
          options={[
            { value: 'auto', label: words('shapeAuto') },
            { value: 'card', label: words('shapeCard') },
            { value: 'chip', label: words('shapeChip') },
          ]}
          value={shape}
          onChange={(next) => update((current) => ({ ...current, weatherLayout: next }))}
        />
        <p className="panel-editor-note">{note}</p>
      </section>
      <RemoveSection words={words} onRemove={onRemove} />
    </div>
  );
}

/* The weather of the greeting (with its switch) and of the weather section: the same fields. */
function WeatherFields({ section, words, update, onRemove, weather, haConnected, haEntityIds, withToggle = false }: PartProps & { withToggle?: boolean }) {
  const showWeather = withToggle ? section.showWeather ?? true : true;
  const forecastType = section.weatherForecastType === 'hourly' ? 'hourly' : 'daily';
  const forecastCount = section.weatherForecastDays ?? 4;
  const infos = resolveWeatherSecondaryInfoOptions(weather);
  const info = infos.includes(section.weatherSecondaryInfo ?? 'auto') ? section.weatherSecondaryInfo ?? 'auto' : 'auto';
  const sources = haConnected ? haEntityIds.filter((id) => id.startsWith('weather.')) : [];
  const counts = forecastType === 'hourly' ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5, 6, 7];
  return (
    <div className="panel-editor-tab">
      {withToggle ? (
        <GlassList ariaLabel={words('showWeather')}>
          <ToggleRow title={words('showWeather')} checked={showWeather} onChange={(next) => update((current) => ({ ...current, showWeather: next }))} />
        </GlassList>
      ) : null}
      {showWeather ? (
        <>
          {withToggle ? <p className="panel-editor-note">{words('weatherResponsiveNote')}</p> : null}
          <section>
            <h4 className="panel-editor-heading">{words('unit')}</h4>
            <GlassSegmented<'C' | 'F'>
              ariaLabel={words('unit')}
              options={[
                { value: 'C', label: '°C' },
                { value: 'F', label: '°F' },
              ]}
              value={section.weatherUnit ?? 'C'}
              onChange={(next) => update((current) => ({ ...current, weatherUnit: next }))}
            />
          </section>
          <section>
            <GlassCombobox
              label={words('source')}
              value={section.weatherEntityId ?? ''}
              options={sources}
              emptyLabel={words('sceneNoSuggestions')}
              placeholder="weather.casa"
              onChange={(next) => update((current) => ({ ...current, weatherEntityId: next }))}
            />
            <p className="panel-editor-note">
              {words('sourceNote')}{' '}
              <a href="https://www.home-assistant.io/integrations/openweathermap/" target="_blank" rel="noreferrer">
                {words('sourceDocs')}
              </a>
            </p>
          </section>
          <section>
            <h4 className="panel-editor-heading">{words('secondInfo')}</h4>
            <GlassSelectMenu<WeatherSecondaryInfo>
              ariaLabel={words('secondInfo')}
              options={infos.map((value) => ({ value, label: words(`info_${value}` as 'info_auto') }))}
              value={info}
              onChange={(next) => update((current) => ({ ...current, weatherSecondaryInfo: next }))}
            />
          </section>
          <section>
            <h4 className="panel-editor-heading">{words('forecast')}</h4>
            <GlassSegmented<'daily' | 'hourly'>
              ariaLabel={words('forecast')}
              options={[
                { value: 'daily', label: words('forecastDaily') },
                { value: 'hourly', label: words('forecastHourly') },
              ]}
              value={forecastType}
              onChange={(next) => update((current) => ({
                ...current,
                weatherForecastType: next,
                weatherForecastDays: Math.max(1, Math.min(next === 'hourly' ? 8 : 7, current.weatherForecastDays ?? 4)),
              }))}
            />
          </section>
          <section>
            <h4 className="panel-editor-heading">{words('forecastHowMany')}</h4>
            <GlassSelectMenu<string>
              ariaLabel={words('forecastHowMany')}
              options={counts.map((count) => ({ value: String(count), label: words(forecastType === 'hourly' ? 'hours' : 'days', { n: count }) }))}
              value={String(forecastCount)}
              onChange={(next) => update((current) => ({ ...current, weatherForecastDays: Number(next) }))}
            />
            <p className="panel-editor-note">{words('forecastNote')}</p>
          </section>
        </>
      ) : null}
      {withToggle ? null : <RemoveSection words={words} onRemove={onRemove} />}
    </div>
  );
}
