import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, Check, ChevronRight, Clock3, CloudRain, Droplet, ExternalLink, Pause, Play, Power, SkipForward, Square, Undo2 } from 'lucide-react';
import { GlassButton } from '../../ui/GlassButton';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { useI18n } from '../../../i18n/I18nProvider';
import { useCan } from '../../../security/AccessControlProvider';
import type { IrrigationZoneCardModel } from './IrrigationDashboardCards';
import type { TodayHero, TodayHeroAction, TodayHeroIcon, TodayUpcoming, TodayZoneLine } from './irrigationTodayModel';
import '../../ui/glassSkeleton.css';
import './irrigationToday.css';

/*
 * The page Oggi of Irrigazione: the photo box, the small boxes Meteo/Terreno/Acqua, "Prossimi" and the
 * tiles of the zones. docs/design/irrigazione/irrigazione-prototipo.html (hero, facts, pToday, zoneTiles).
 * What they say comes from irrigationTodayModel; the page gives the commands.
 */

const PHOTOS = {
  active: new URL('../../../assets/irrigation/active.webp', import.meta.url).href,
  ready: new URL('../../../assets/irrigation/ready.webp', import.meta.url).href,
  rain: new URL('../../../assets/irrigation/rain.webp', import.meta.url).href,
  fault: new URL('../../../assets/irrigation/fault.webp', import.meta.url).href,
};

const PHOTO_OF: Record<TodayHero['state'], keyof typeof PHOTOS> = {
  active: 'active', ready: 'ready', stopped: 'ready', rain: 'rain', fault: 'fault', offline: 'fault', loading: 'fault', unavailable: 'fault',
};

const HERO_ICONS: Record<TodayHeroIcon, LucideIcon> = {
  drop: Droplet, check: Check, rain: CloudRain, alert: AlertTriangle, pause: Pause, power: Power, skip: SkipForward,
};

/** The commands that move water: only with irrigation.control and a Core that answers. */
const NEEDS_CONTROL = new Set<TodayHeroAction>(['pause', 'resume', 'stop', 'enable', 'skip', 'cancelSkip', 'run']);

/**
 * The commands of the photo stay on one line (irrigazione-prototipo.html .hero .acts). When their
 * words do not fit at full size (a narrow phone, a wide font, a long day name) the row turns tight:
 * smaller pills, and the second command without its icon. It goes back when there is room again.
 */
function useTightActions(count: number, words: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [tight, setTight] = useState(false);
  const roomNeeded = useRef(0);
  // Other words: measure them again at full size.
  useLayoutEffect(() => setTight(false), [words]);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row || count < 2) return undefined;
    const measure = () => {
      if (!tight) {
        const labels = [...row.querySelectorAll<HTMLElement>('.irr-hero-action-label')];
        const missing = labels.reduce((sum, label) => sum + Math.max(0, label.scrollWidth - label.clientWidth), 0);
        if (missing > 0.5) {
          roomNeeded.current = row.clientWidth + missing;
          setTight(true);
        }
      } else if (row.clientWidth >= roomNeeded.current) {
        setTight(false);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    // The row for a narrower screen, the pills for words that grow (a font that arrives late).
    observer.observe(row);
    row.querySelectorAll('.irr-hero-action').forEach((pill) => observer.observe(pill));
    return () => observer.disconnect();
  }, [count, tight, words]);
  return { ref, tight };
}

type HeroProps = {
  hero: TodayHero;
  commandAvailable: boolean;
  onAction: (action: TodayHeroAction) => void;
};

export function IrrigationTodayHero({ hero, commandAvailable, onAction }: HeroProps) {
  const { t } = useI18n();
  const canControl = useCan('irrigation.control');
  const Icon = HERO_ICONS[hero.icon];
  const actions = hero.actions.filter((action) => !NEEDS_CONTROL.has(action) || (canControl && commandAvailable));
  const actionRow = useTightActions(actions.length, `${actions.join('|')}|${hero.skipLabel ?? ''}`);
  const button = (action: TodayHeroAction): { label: string; icon: ReactNode; strong: boolean } => {
    switch (action) {
      case 'pause': return { label: t('irrigation.today.pause'), icon: <Pause size={16} fill="currentColor" strokeWidth={0} aria-hidden="true" />, strong: true };
      case 'resume': return { label: t('irrigation.today.resume'), icon: <Play size={15} fill="currentColor" aria-hidden="true" />, strong: true };
      case 'enable': return { label: t('irrigation.today.enable'), icon: <Play size={15} fill="currentColor" aria-hidden="true" />, strong: true };
      case 'stop': return { label: t('irrigation.today.stop'), icon: <Square size={14} fill="currentColor" aria-hidden="true" />, strong: false };
      case 'skip': return { label: hero.skipLabel ?? t('irrigation.programs.skip'), icon: <SkipForward size={16} aria-hidden="true" />, strong: false };
      case 'cancelSkip': return { label: t('irrigation.today.cancelSkip'), icon: <Undo2 size={16} aria-hidden="true" />, strong: true };
      case 'run': return { label: t('irrigation.today.run'), icon: <Play size={15} fill="currentColor" aria-hidden="true" />, strong: true };
      case 'whatToDo': return { label: t('irrigation.today.whatToDo'), icon: null, strong: true };
      case 'repairs': return { label: t('irrigation.today.repairs'), icon: <ExternalLink size={16} aria-hidden="true" />, strong: true };
    }
  };
  return (
    <section data-testid="irrigation-today-hero" data-state={hero.state} role={hero.state === 'fault' ? 'alert' : undefined} className="irr-hero">
      <img src={PHOTOS[PHOTO_OF[hero.state]]} alt="" aria-hidden="true" className="irr-hero-photo" data-state={hero.state} />
      {hero.state === 'rain' ? <span className="irr-hero-rain" aria-hidden="true" /> : null}
      <span className="irr-hero-shade" data-state={hero.state} aria-hidden="true" />
      <div className="irr-hero-top">
        <span className="irr-hero-chip">
          <Icon size={13} strokeWidth={2.4} aria-hidden="true" />
          {hero.chip}
        </span>
        {hero.value ? (
          <span className="irr-hero-value">
            <b>{hero.value}</b>
            <span>{hero.valueLabel}</span>
          </span>
        ) : null}
      </div>
      <div className="irr-hero-bottom">
        <h2>{hero.title}</h2>
        {hero.description ? <p>{hero.description}</p> : null}
        {actions.length ? (
          <div ref={actionRow.ref} className="irr-hero-actions" data-tight={actionRow.tight ? 'true' : undefined}>
            {actions.map((action) => {
              const { label, icon, strong } = button(action);
              return (
                <GlassButton key={action} variant="pill" size="compact" className={`irr-hero-action${strong ? ' is-strong' : ''}`} onClick={() => onAction(action)}>
                  {icon}
                  <span className="irr-hero-action-label">{label}</span>
                </GlassButton>
              );
            })}
          </div>
        ) : null}
        {hero.progress !== null ? (
          <div className="irr-hero-progress" role="progressbar" aria-valuenow={Math.round(hero.progress)} aria-valuemin={0} aria-valuemax={100} aria-label={t('irrigation.today.progress')}>
            <i style={{ width: `${hero.progress}%` }} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

export type IrrigationTodayFact = {
  id: string;
  icon: LucideIcon;
  label: string;
  /** Null while it is still arriving: the box keeps its place with a grey line. */
  value: string | null;
  detail: string;
  /** Rain, in the colour of rain. */
  rain?: boolean;
  onOpen?: () => void;
};

/** The small boxes under the photo: only those with a source behind them, in one row. */
export function IrrigationTodayFacts({ facts }: { facts: IrrigationTodayFact[] }) {
  if (!facts.length) return null;
  return (
    <div data-testid="irrigation-today-facts" className="irr-facts irr-narrow-only" data-count={facts.length}>
      {facts.map(({ id, icon: Icon, label, value, detail, rain, onOpen }) => (
        <button key={id} type="button" onClick={onOpen} disabled={!onOpen} className="irr-fact page-glass">
          <span className="irr-fact-label">
            <Icon size={14} strokeWidth={2} aria-hidden="true" />
            {label}
          </span>
          {value === null ? (
            <b className="irr-fact-wait glass-skeleton-bone" aria-hidden="true" />
          ) : (
            <b className={rain ? 'is-rain' : undefined}>{value}</b>
          )}
          <small>{detail}</small>
        </button>
      ))}
    </div>
  );
}

/** Wide screens (variant A): Meteo and Terreno as a list in the column at the right. */
export function IrrigationTodayConditions({ facts }: { facts: IrrigationTodayFact[] }) {
  const { t } = useI18n();
  const rows = facts.filter((fact) => fact.id !== 'water');
  if (!rows.length) return null;
  return (
    <GlassList title={t('irrigation.today.conditions')} className="irr-wide-only irr-conditions">
      {rows.map(({ id, icon: Icon, label, value, detail, rain, onOpen }) => (
        <GlassListRow
          key={id}
          title={label}
          note={detail}
          icon={<Icon size={17} strokeWidth={2} aria-hidden="true" />}
          tone="irrigation"
          value={value === null
            ? <b className="irr-fact-wait glass-skeleton-bone" aria-hidden="true" />
            : <b className={rain ? 'irr-condition-value is-rain' : 'irr-condition-value'}>{value}</b>}
          onPress={onOpen}
        />
      ))}
    </GlassList>
  );
}

/** Wide screens (variant A): the water of the period with its bars, the way to Consumi. */
export function IrrigationTodayWater({ fact, points, comparison, onOpen }: {
  fact: IrrigationTodayFact | undefined;
  points: { key: string; label: string; value: number }[];
  comparison: string | null;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  if (!fact) return null;
  const max = Math.max(1, ...points.map((point) => point.value)) * 1.12;
  return (
    <section className="page-section irr-wide-only" aria-labelledby="irrigation-water-title">
      <div className="glass-list-head">
        <h2 id="irrigation-water-title" className="glass-list-title">{fact.label}</h2>
        <button type="button" className="glass-list-more" onClick={onOpen}>
          {t('navigation.consumption')}
          <ChevronRight size={17} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="irr-water page-glass" onClick={onOpen}>
        <span className="irr-water-head">
          {fact.value === null ? <b className="irr-fact-wait glass-skeleton-bone" aria-hidden="true" /> : <b>{fact.value}</b>}
          <small>{[fact.detail, comparison].filter(Boolean).join(' · ')}</small>
        </span>
        {fact.value !== null && points.length ? (
          <span className="irr-water-chart" aria-hidden="true">
            {points.map((point, index) => (
              <span key={point.key} className="irr-water-bar">
                <span><i className={index === points.length - 1 ? 'is-last' : undefined} style={{ height: `${Math.max(3, (point.value / max) * 100)}%` }} /></span>
                <small>{point.label}</small>
              </span>
            ))}
          </span>
        ) : null}
      </button>
    </section>
  );
}

/** The zones of a program, as small round icons: "Prossimi" and the program cards. */
export function IrrigationZoneIcons({ icons }: { icons: LucideIcon[] }) {
  return (
    <span className="irr-zone-icons" aria-hidden="true">
      {icons.map((Icon, index) => (
        <span key={index}>
          <Icon size={14} strokeWidth={2} />
        </span>
      ))}
    </span>
  );
}

export function IrrigationTodayUpcoming({ items, iconOf, onOpen }: {
  items: TodayUpcoming[];
  iconOf: (zoneId: string) => LucideIcon;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  return (
    <GlassList title={t('irrigation.today.upcoming')} more={{ label: t('irrigation.today.programsLink'), onPress: onOpen }} className="irr-upcoming">
      {items.length ? items.map((item) => (
        <GlassListRow
          key={item.id}
          title={item.name}
          note={item.when}
          icon={<Clock3 size={17} strokeWidth={2} aria-hidden="true" />}
          iconShape="square"
          tone="irrigation"
          value={<IrrigationZoneIcons icons={item.zoneIds.map(iconOf)} />}
          onPress={onOpen}
        />
      )) : (
        <GlassListRow title={t('irrigation.schedule.empty')} />
      )}
    </GlassList>
  );
}

export function IrrigationTodayZones({ zones, lines, onOpenZone, onOpenAll }: {
  zones: IrrigationZoneCardModel[];
  lines: Record<string, TodayZoneLine>;
  onOpenZone: (zone: IrrigationZoneCardModel) => void;
  /** "Tutte ›" to the page of the zones; it stays until "Zone e valvole" is in Impostazioni (phase 4). */
  onOpenAll?: () => void;
}) {
  const { t } = useI18n();
  const canControl = useCan('irrigation.control');
  return (
    <section data-testid="irrigation-today-zones" className="page-section" aria-labelledby="irrigation-zones-title">
      <div className="glass-list-head">
        <h2 id="irrigation-zones-title" className="glass-list-title">{t('irrigation.today.zonesTitle')}</h2>
        <span className="glass-list-detail">{zones.length}</span>
        {onOpenAll ? (
          <button type="button" className="glass-list-more" onClick={onOpenAll}>
            {t('irrigation.today.allZones')}
            <ChevronRight size={17} strokeWidth={2.4} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {zones.length ? (
        <div className="page-tiles">
          {zones.map((zone) => {
            const Icon = zone.icon;
            const line = lines[zone.id] ?? { kind: 'manual', text: zone.detail, progress: null };
            const on = line.kind === 'on';
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => onOpenZone(zone)}
                aria-label={t('irrigation.today.openZone', { name: zone.name })}
                className="irr-tile"
                data-kind={line.kind}
              >
                <span className="irr-tile-icon">
                  <Icon size={21} strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="irr-tile-go" aria-hidden="true">
                  {!canControl ? <ChevronRight size={15} strokeWidth={2.4} /> : on ? <Square size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                </span>
                <span className="irr-tile-name">{zone.name}</span>
                <span className="irr-tile-line">{line.text}</span>
                {line.progress !== null ? <span className="irr-tile-bar" aria-hidden="true"><i style={{ width: `${line.progress}%` }} /></span> : null}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="irr-empty page-glass">{t('irrigation.today.noZones')}</p>
      )}
    </section>
  );
}
