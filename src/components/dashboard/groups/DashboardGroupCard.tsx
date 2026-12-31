import React from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Blinds,
  Bot,
  CalendarDays,
  Camera,
  Droplets,
  Fan,
  Lightbulb,
  LockKeyhole,
  Music2,
  Shield,
  Thermometer,
  ToggleRight,
  Power,
  Sparkles,
  Sun,
  TriangleAlert,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { DashboardSection, SceneKey, Widget, WidgetKind } from '../../../types/dashboardModels';
import { useI18n } from '../../../i18n/I18nProvider';
import { useDashboardGroupWords } from '../../../i18n/dashboardGroupTranslations';
import { GlassButton } from '../../ui/GlassButton';
import { GlassSlider } from '../../ui/GlassSlider';
import { resolveDashboardThemeClass } from '../../ui/portalTheme';
import { groupActive, groupAlert, groupBrightness, groupTemperature, shownGroupAction, type GroupAlert, type GroupMemberSpan } from './dashboardGroups';
import './dashboardGroup.css';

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

/** What lights up a dot of the little folder: a light, a plug, a fan or a player that is on. */
const SWITCHED: ReadonlySet<WidgetKind> = new Set(['light', 'switch', 'fan', 'media', 'humidifier']);

export type DashboardGroupMetrics = Readonly<{ columnWidth: number; gapX: number; gapY: number; rowHeight: number }>;

export type DashboardGroupCardProps = {
  section: DashboardSection;
  members: readonly Widget[];
  /** In Modifica the tile only shows: the editor chooses it. */
  isEditMode: boolean;
  metrics: DashboardGroupMetrics;
  spanOf: (widget: Widget) => GroupMemberSpan;
  /** A card of the group as the Dashboard draws it, with its commands; `span` is its size inside. */
  renderMember: (widget: Widget, span: GroupMemberSpan) => React.ReactNode;
  /** What Home Assistant says of a card: its brightness, temperature, an opening, a battery. */
  stateOf: (widget: Widget) => import('../../../types/ha').MockEntityState | undefined;
  /** Turns off every card of the group that is on. */
  onAllOff: (on: readonly Widget[]) => void;
  /** Sets every light of the group to this brightness (1–100). */
  onBrightness: (lights: readonly Widget[], value: number) => void;
  /** The scene chosen for the group, found among the Scenes sections of the Dashboard. */
  scene?: Readonly<{ sceneId: SceneKey; label?: string; run: () => void }>;
};

/** The canvas selects what takes the focus: a group opened or closed must not empty the device panel that is open. */
const keepSelection = (event: React.FocusEvent) => event.stopPropagation();

type Box = Readonly<{ left: number; top: number; width: number; height: number }>;

/** Around the cards inside the opened group, and from the edges of the screen. */
const PAD = 8;
const EDGE = 16;
const MOTION_MS = 340;

function shownForVeil(phase: string) {
  return phase !== 'closed';
}

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/*
 * A group of cards on the Dashboard (docs/design/gruppi/gruppi-card.html, choice of 16/12): a U×2
 * tile with a little folder, its name and what is on. Tapped, it grows from where it is to two
 * columns, as tall as its cards (then it scrolls), and the rest of the screen goes out of focus.
 */
export default function DashboardGroupCard(props: DashboardGroupCardProps) {
  const words = useDashboardGroupWords();
  const { t } = useI18n();
  const { section, members, metrics } = props;
  const name = section.title?.trim() || '';
  const action = shownGroupAction(section, members, Boolean(props.scene));
  const alert = groupAlert(members, props.stateOf);
  const temperature = groupTemperature(members, props.stateOf);
  const active = groupActive(members);
  const lights = members.filter((member) => member.kind === 'light');
  const brightness = groupBrightness(members, props.stateOf);
  const [sliderOpen, setSliderOpen] = React.useState(false);
  const [level, setLevel] = React.useState<number | null>(null);
  const anyLit = lights.some((light) => light.isOn) || level !== null;
  const tileRef = React.useRef<HTMLButtonElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const veilRef = React.useRef<HTMLDivElement>(null);
  const [phase, setPhase] = React.useState<'closed' | 'opening' | 'open' | 'closing'>('closed');
  const [box, setBox] = React.useState<Box | null>(null);
  const [themeClass, setThemeClass] = React.useState<string | undefined>(undefined);
  const width = 2 * metrics.columnWidth + metrics.gapX + 2 * PAD;

  const tileBox = React.useCallback((): Box | null => {
    const rect = tileRef.current?.getBoundingClientRect();
    return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
  }, []);

  /** Where the opened group stands: from its place, inside the grid, as tall as the cards. */
  const openBox = React.useCallback((): Box | null => {
    const tile = tileBox();
    if (!tile) return null;
    const grid = tileRef.current?.closest('[data-grid-engine-root-renderer]')?.getBoundingClientRect();
    const minLeft = (grid?.left ?? EDGE) - PAD;
    const maxLeft = (grid ? grid.right : window.innerWidth - EDGE) + PAD - width;
    const left = Math.max(Math.min(tile.left - PAD, maxLeft), Math.min(minLeft, maxLeft));
    const natural = contentRef.current?.scrollHeight ?? tile.height;
    const room = window.innerHeight - 2 * EDGE;
    const height = Math.min(natural, room);
    const top = Math.min(Math.max(tile.top, EDGE), EDGE + room - height);
    return { left, top, width, height };
  }, [tileBox, width]);

  const open = () => {
    if (props.isEditMode) return;
    setThemeClass(resolveDashboardThemeClass(tileRef.current));
    setBox(tileBox());
    setPhase('opening');
  };

  const close = React.useCallback(() => {
    if (reducedMotion()) {
      setPhase('closed');
      tileRef.current?.focus();
      return;
    }
    setBox(tileBox());
    setPhase('closing');
  }, [tileBox]);

  // Opening: the sheet is laid out at the tile, then grows to its place once its cards are measured.
  React.useLayoutEffect(() => {
    if (phase !== 'opening') return undefined;
    const frame = window.requestAnimationFrame(() => {
      setBox(openBox());
      setPhase('open');
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openBox, phase]);

  React.useEffect(() => {
    if (phase === 'open') closeRef.current?.focus({ preventScroll: true });
    if (phase !== 'closing') return undefined;
    const timer = window.setTimeout(() => {
      setPhase('closed');
      tileRef.current?.focus({ preventScroll: true });
    }, MOTION_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Esc closes; the screen changing size puts the group back in its place.
  React.useEffect(() => {
    if (phase !== 'open') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    const onResize = () => setBox(openBox());
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
    };
  }, [close, openBox, phase]);

  // The page under the veil does not scroll while the group is open.
  React.useEffect(() => {
    const veil = veilRef.current;
    if (!veil) return undefined;
    const stop = (event: Event) => event.preventDefault();
    veil.addEventListener('wheel', stop, { passive: false });
    veil.addEventListener('touchmove', stop, { passive: false });
    return () => {
      veil.removeEventListener('wheel', stop);
      veil.removeEventListener('touchmove', stop);
    };
  }, [shownForVeil(phase)]);

  // A group emptied or changed while open keeps its height right, the brightness bar included.
  React.useEffect(() => {
    if (phase === 'open') setBox(openBox());
  }, [members.length, openBox, phase, sliderOpen, Boolean(alert)]);

  // Closed, the bar goes away and the brightness follows the lights again.
  React.useEffect(() => {
    if (phase !== 'closed') return;
    setSliderOpen(false);
    setLevel(null);
  }, [phase]);

  React.useEffect(() => {
    if (props.isEditMode && phase !== 'closed') setPhase('closed');
  }, [phase, props.isEditMode]);

  const count = members.length === 1 ? words('cardsOne') : words('cardsMany', { n: members.length });
  const facts = [
    active.switchable > 0 ? (active.on === 0 ? words('allQuiet') : active.on === 1 ? words('activeOne') : words('activeMany', { n: active.on })) : null,
    temperature !== null ? `${formatTemperature(temperature)}°` : null,
  ].filter((fact): fact is string => Boolean(fact));
  const status = facts.length ? facts.join(' · ') : null;
  const alertText = alert ? alertWords(alert, words) : null;
  const shownLevel = level ?? brightness ?? 100;
  const sceneName = props.scene ? props.scene.label ?? t(`card.scene.${props.scene.sceneId}`) : '';
  const shown = phase !== 'closed';
  const expanded = phase === 'open';

  const sheet = shown && box ? createPortal(
    <div className={`dashboard-group-layer ${themeClass ?? ''}`} onFocus={keepSelection}>
      <div
        className={`dashboard-group-veil${expanded ? ' is-on' : ''}`}
        ref={veilRef}
        onClick={close}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={name}
        className={`dashboard-group-sheet${expanded ? ' is-open' : ''}`}
        style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
      >
        <div ref={contentRef} className="dashboard-group-content" style={{ width }}>
          <header className="dashboard-group-head">
            <span>
              <h2>{name}</h2>
              <span>{alertText ?? status ?? count}</span>
            </span>
            {action === 'brightness' ? (
              <GlassButton
                variant="soft"
                className={`dashboard-group-action${sliderOpen ? ' is-open' : ''}`}
                aria-expanded={sliderOpen}
                aria-controls={`${section.id}-brightness`}
                onClick={() => setSliderOpen((open) => !open)}
              >
                <Sun size={16} strokeWidth={2.4} aria-hidden="true" />
                {brightness !== null || level !== null ? `${shownLevel}%` : words('brightness')}
              </GlassButton>
            ) : action === 'allOff' ? (
              <GlassButton
                variant="soft"
                className="dashboard-group-action"
                disabled={active.on === 0}
                onClick={() => props.onAllOff(members.filter((member) => member.isOn))}
              >
                <Power size={16} strokeWidth={2.4} aria-hidden="true" />
                {words('allOff')}
              </GlassButton>
            ) : action === 'scene' && props.scene ? (
              <GlassButton variant="soft" className="dashboard-group-action is-scene" aria-label={words('sceneRun', { name: sceneName })} onClick={props.scene.run}>
                <Sparkles size={16} strokeWidth={2.4} aria-hidden="true" />
                {sceneName}
              </GlassButton>
            ) : null}
            <GlassButton ref={closeRef} variant="soft" size="icon-40" aria-label={words('close')} onClick={close}>
              <X size={18} strokeWidth={2.4} aria-hidden="true" />
            </GlassButton>
          </header>
          {action === 'brightness' && sliderOpen ? (
            <div className="dashboard-group-brightness" id={`${section.id}-brightness`}>
              {/* The bar of the light card (LevelBar): the same shared slider and classes, sent once on release. */}
              <GlassSlider
                variant="bar"
                className={`dv-slider${anyLit ? '' : ' is-off'}`}
                fillClassName="dv-slider-fill"
                min={1}
                max={100}
                value={shownLevel}
                off={!anyLit}
                commit="release"
                label={words('brightnessAll')}
                valueText={anyLit ? `${shownLevel}%` : words('lightsOffShort')}
                onValueChange={(value) => {
                  setLevel(value);
                  props.onBrightness(lights, value);
                }}
              />
            </div>
          ) : null}
          {alertText && expanded ? (
            <p className="dashboard-group-alert" role="status">
              <TriangleAlert size={15} strokeWidth={2.4} aria-hidden="true" />
              {alertText}
            </p>
          ) : null}
          {members.length === 0 ? (
            <p className="dashboard-group-empty">{words('emptyNote')}</p>
          ) : (
            <div
              className="dashboard-group-cards"
              style={{
                gridTemplateColumns: `repeat(2, ${metrics.columnWidth}px)`,
                gridAutoRows: `${metrics.rowHeight}px`,
                columnGap: metrics.gapX,
                rowGap: metrics.gapY,
              }}
            >
              {members.map((member) => {
                const span = props.spanOf(member);
                return (
                  <div key={member.id} className="dashboard-group-card" style={{ gridColumn: `span ${span.w}`, gridRow: `span ${span.h}` }}>
                    {props.renderMember(member, span)}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button
        ref={tileRef}
        type="button"
        className={`dv-tile dashboard-group-tile${shown ? ' is-lifted' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-label={words('open', { name })}
        tabIndex={props.isEditMode ? -1 : undefined}
        onFocus={props.isEditMode ? undefined : keepSelection}
        onClick={open}
      >
        <span className={`dashboard-group-folder${alert ? ' has-alert' : ''}`} aria-hidden="true">
          {members.slice(0, 4).map((member) => {
            const Icon = KIND_ICONS[member.kind] ?? Activity;
            const on = SWITCHED.has(member.kind) ? member.isOn : member.kind === 'climate';
            return (
              <i key={member.id} className={on ? `is-on is-${member.kind}` : ''}>
                <Icon size={11} strokeWidth={2.6} />
              </i>
            );
          })}
        </span>
        <span className="dashboard-group-name">
          <b>{name}</b>
          {members.length === 0 ? <span>{words('empty')}</span>
            : alertText ? <span className="is-alert">{alertText}</span>
            : <span>{status ?? count}</span>}
          {members.length > 0 && (status || alertText) ? <span>{count}</span> : null}
        </span>
      </button>
      {sheet}
    </>
  );
}

function formatTemperature(value: number) {
  return (Math.round(value * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function alertWords(alert: GroupAlert, words: ReturnType<typeof useDashboardGroupWords>) {
  if (alert.kind === 'unavailable') return words('alertUnavailable', { name: alert.name });
  if (alert.kind === 'battery') return words('alertBattery');
  return alert.opening === 'window' ? words('alertWindow') : alert.opening === 'door' ? words('alertDoor') : words('alertOpen', { name: alert.name });
}
