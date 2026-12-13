import type { IrrigationCoreHistoryEntry, IrrigationCoreSession, IrrigationCoreState } from '../../../services/irrigationCoreClient';

/*
 * What the page Oggi says, from what the Core says: the photo box in its four states, the line of
 * every zone tile and the list "Prossimi". Pure: the page gives the Core state, the zones with their
 * valves and the clock; nothing here is shown without a datum or a command of the Core behind it.
 * docs/design/irrigazione/irrigazione-prototipo.html (hero, zoneTiles, pToday).
 */

type Translate = (key: string, values?: Record<string, string | number>) => string;
type ProgramRun = NonNullable<IrrigationCoreState['programRuns']>[number];
export type IrrigationNextRun = NonNullable<IrrigationCoreState['nextRuns']>[number];
export type IrrigationSkip = NonNullable<IrrigationCoreState['skips']>[number];

/** The valve of a zone as Home Assistant shows it now. */
export type TodayValve = 'open' | 'closed' | 'unavailable' | 'unknown';

export type TodayZoneInput = { id: string; name: string; hasValve: boolean; valve: TodayValve };

export type TodayInput = {
  status: 'ready' | 'loading' | 'unavailable' | 'offline' | 'demo';
  mode: 'enabled' | 'paused' | 'stopped' | 'fault';
  sessions: readonly IrrigationCoreSession[];
  programRuns: readonly ProgramRun[];
  nextRuns: readonly IrrigationNextRun[];
  skips: readonly IrrigationSkip[];
  history: readonly IrrigationCoreHistoryEntry[];
  /** The rain sensor says it rains, or it does not answer and blocks: both stop the cycles. */
  rain: { raining: boolean; sensorBlocks: boolean };
  zones: readonly TodayZoneInput[];
  /** Programs a person can start now ("Annaffia ora"). */
  startablePrograms: number;
  now: number;
};

export type TodayHeroState = 'active' | 'ready' | 'stopped' | 'rain' | 'fault' | 'offline' | 'loading' | 'unavailable';
export type TodayHeroIcon = 'drop' | 'check' | 'rain' | 'alert' | 'pause' | 'power' | 'skip';
export type TodayHeroAction = 'pause' | 'resume' | 'stop' | 'enable' | 'skip' | 'cancelSkip' | 'run' | 'whatToDo' | 'repairs';

/** Why the Core asks to look at the garden, from history[].reason and the state of the valve. */
export type TodayFaultReason = 'valveUnavailable' | 'closeNotConfirmed' | 'openNotConfirmed' | 'unknown';
export type TodayFault = { zoneId: string | null; zoneName: string | null; reason: TodayFaultReason; valve: TodayValve };

export type TodayHero = {
  state: TodayHeroState;
  icon: TodayHeroIcon;
  chip: string;
  title: string;
  description: string;
  /** The large number at the top right and the word under it; null without a datum. */
  value: string | null;
  valueLabel: string | null;
  /** How much of the zone running has passed, 0–100; null without a known end. */
  progress: number | null;
  actions: TodayHeroAction[];
  skipLabel: string | null;
  skipProgramId: string | null;
  skipId: string | null;
  fault: TodayFault | null;
};

export type TodayZoneLineKind = 'on' | 'paused' | 'queued' | 'later' | 'next' | 'manual' | 'rain' | 'alert';
export type TodayZoneLine = { kind: TodayZoneLineKind; text: string; progress: number | null };

export type TodayUpcoming = { id: string; programId: string; name: string; when: string; zoneIds: string[] };

export type TodayModel = {
  hero: TodayHero;
  zoneLines: Record<string, TodayZoneLine>;
  upcoming: TodayUpcoming[];
};

const RUNNING = new Set(['running', 'opening', 'closing']);

/** The minutes of a step after the season, as the Core counts them: rounded, between 1 and the maximum. */
export function irrigationEffectiveMinutes(minutes: number, seasonalPercent: number, maximumMinutes: number) {
  return Math.max(1, Math.min(maximumMinutes, Math.floor((minutes * seasonalPercent + 50) / 100)));
}

function startOfDay(time: number) {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** "oggi", "domani", "sabato", or "lunedì 30" two weeks ahead. */
export function irrigationDayWord(at: number, now: number, locale: string) {
  const days = Math.round((startOfDay(at) - startOfDay(now)) / 86_400_000);
  if (days === 0 || days === 1) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day');
  return new Intl.DateTimeFormat(locale, days < 7 ? { weekday: 'long' } : { weekday: 'long', day: 'numeric' }).format(new Date(at));
}

export function irrigationTime(at: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
}

const capitalize = (text: string) => (text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text);

function clock(seconds: number) {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function listOf(names: string[], locale: string) {
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(names);
}

/** The session the page talks about: the one running, else a paused one, else one waiting. */
function currentSession(sessions: readonly IrrigationCoreSession[]) {
  return sessions.find((session) => RUNNING.has(session.state))
    ?? sessions.find((session) => session.state === 'paused')
    ?? sessions.find((session) => session.state === 'queued')
    ?? null;
}

/** Seconds left, only when the Core gives them: a deadline while running, the frozen rest while paused. */
function secondsLeft(session: IrrigationCoreSession, now: number): number | null {
  if (session.state === 'paused') return Math.max(0, Number(session.remainingSeconds) || 0);
  const deadline = session.deadline ? Date.parse(session.deadline) : Number.NaN;
  return Number.isFinite(deadline) ? Math.max(0, (deadline - now) / 1000) : null;
}

export function irrigationFaultOf(input: Pick<TodayInput, 'history' | 'zones'>): TodayFault {
  const failed = [...input.history].reverse().find((entry) => entry.state === 'failed' && entry.zoneId);
  const zone = input.zones.find((item) => item.id === failed?.zoneId)
    ?? input.zones.find((item) => item.valve === 'unavailable' || item.valve === 'open')
    ?? null;
  const reason = String(failed?.reason ?? '');
  const valve = zone?.valve ?? 'unknown';
  const kind: TodayFaultReason = reason === 'actuator_unavailable' || (zone && valve === 'unavailable')
    ? 'valveUnavailable'
    : reason === 'open_not_confirmed_close_failed' || (failed && reason.includes('close'))
      ? 'closeNotConfirmed'
      : reason === 'open_not_confirmed_safely_closed'
        ? 'openNotConfirmed'
        : 'unknown';
  return { zoneId: zone?.id ?? null, zoneName: zone?.name ?? null, reason: kind, valve };
}

/** Shared by Oggi and the Attention Center: never claim water stopped without a closed valve. */
export function irrigationFaultText(fault: TodayFault, t: Translate) {
  const name = fault.zoneName;
  const title = !name ? t('irrigation.today.fault.titleUnknown')
    : fault.reason === 'valveUnavailable' ? t('irrigation.today.fault.titleUnavailable', { name })
      : fault.reason === 'closeNotConfirmed' ? t('irrigation.today.fault.titleClose', { name })
        : t('irrigation.today.fault.titleCheck', { name });
  const description = fault.valve === 'closed' ? t('irrigation.today.fault.valveClosed')
    : fault.valve === 'open' ? t('irrigation.today.fault.valveOpen')
      : fault.valve === 'unavailable' ? t('irrigation.today.fault.valveSilent')
        : t('irrigation.today.fault.checkInHa');
  return { title, description };
}

function emptyHero(state: TodayHeroState, icon: TodayHeroIcon, chip: string, title: string, description: string): TodayHero {
  return { state, icon, chip, title, description, value: null, valueLabel: null, progress: null, actions: [], skipLabel: null, skipProgramId: null, skipId: null, fault: null };
}

export function buildIrrigationToday(input: TodayInput, t: Translate, locale: string): TodayModel {
  const { now } = input;
  const zoneName = (id: string | null | undefined) => input.zones.find((zone) => zone.id === id)?.name ?? '';
  const nextRuns = [...input.nextRuns].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const skips = [...input.skips].filter((skip) => Date.parse(skip.scheduledAt) > now)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const session = input.status === 'ready' || input.status === 'demo' ? currentSession(input.sessions) : null;
  const run = session?.programRunId ? input.programRuns.find((item) => item.id === session.programRunId) ?? null : null;
  const left = session ? secondsLeft(session, now) : null;

  // When each zone of the program running starts and when the program ends, from the minutes of the Core.
  const laterStarts = new Map<string, number>();
  let programEnd: number | null = null;
  if (session && run && left !== null && session.state !== 'paused') {
    let at = now + left * 1000;
    run.zones.slice(run.zoneIndex + 1).forEach((step) => {
      laterStarts.set(step.zoneId, at);
      at += step.minutes * 60_000;
    });
    programEnd = at;
  } else if (session && left !== null && session.state !== 'paused') {
    programEnd = now + left * 1000;
  }

  // A valve that does not answer Home Assistant is a fault of the photo too, even when the Core has
  // not declared one yet: nobody can say whether its water is closed. A session running still wins.
  const silentValve = input.status === 'ready' && input.zones.some((zone) => zone.hasValve && zone.valve === 'unavailable');

  let hero: TodayHero;
  if (input.status === 'offline') {
    hero = emptyHero('offline', 'alert', t('irrigation.today.state.offline'), t('irrigation.today.offlineTitle'), t('irrigation.today.offlineDescription'));
  } else if (input.status === 'loading') {
    hero = emptyHero('loading', 'drop', t('irrigation.today.state.loading'), t('irrigation.today.loadingTitle'), t('irrigation.today.loadingDescription'));
  } else if (input.status === 'unavailable') {
    hero = emptyHero('unavailable', 'alert', t('irrigation.today.state.unavailable'), t('irrigation.core.updateTitle'), t('irrigation.core.updateDescription'));
  } else if (input.mode === 'fault' || (silentValve && !session)) {
    const fault = irrigationFaultOf(input);
    const { title, description } = irrigationFaultText(fault, t);
    hero = { ...emptyHero('fault', 'alert', t('irrigation.today.chip.check'), title, description), fault, actions: fault.zoneId ? ['whatToDo'] : ['repairs'] };
  } else if (session) {
    const paused = session.state === 'paused';
    const name = zoneName(session.zoneId);
    const laterNames = run ? run.zones.slice(run.zoneIndex + 1).map((step) => zoneName(step.zoneId)).filter(Boolean) : [];
    const chip = session.programName && session.programZoneIndex && session.programZoneCount
      ? t('irrigation.today.chip.programZone', { program: session.programName, current: session.programZoneIndex, total: session.programZoneCount })
      : paused ? t('irrigation.today.chip.paused') : t('irrigation.today.state.active');
    const title = paused
      ? t('irrigation.today.pausedTitle', { name })
      : session.state === 'queued'
        ? t('irrigation.today.queuedTitle', { name })
        : t('irrigation.today.zoneIrrigating', { name });
    const ends = programEnd === null ? null : irrigationTime(programEnd, locale);
    const description = paused
      ? t('irrigation.today.pausedDescription')
      : laterNames.length && ends
        ? t('irrigation.today.thenEnds', { names: listOf(laterNames, locale), time: ends })
        : laterNames.length
          ? t('irrigation.today.then', { names: listOf(laterNames, locale) })
          : ends
            ? t('irrigation.today.endsAtTime', { time: ends })
            : '';
    const total = Math.max(1, Number(session.durationMin) || 0) * 60;
    hero = {
      ...emptyHero('active', paused ? 'pause' : 'drop', chip, title, description),
      value: left === null ? null : clock(left),
      valueLabel: left === null ? null : t('irrigation.today.left'),
      progress: left === null || paused ? null : Math.max(0, Math.min(100, ((total - left) / total) * 100)),
      actions: [paused ? 'resume' : 'pause', 'stop'],
    };
  } else if (input.rain.raining || input.rain.sensorBlocks) {
    hero = input.rain.raining
      ? emptyHero('rain', 'rain', t('irrigation.today.chip.raining'), t('irrigation.today.rainTitle'), t('irrigation.today.rainWaits'))
      : emptyHero('rain', 'alert', t('irrigation.today.chip.rainSensor'), t('irrigation.today.rainSensorTitle'), t('irrigation.today.rainSensorDescription'));
  } else if (input.mode === 'stopped' || input.mode === 'paused') {
    const stopped = input.mode === 'stopped';
    hero = {
      ...emptyHero('stopped', stopped ? 'power' : 'pause', t(stopped ? 'irrigation.today.chip.off' : 'irrigation.today.chip.paused'),
        t(stopped ? 'irrigation.today.offTitle' : 'irrigation.today.pausedAllTitle'), t('irrigation.today.offDescription')),
      actions: [stopped ? 'enable' : 'resume'],
    };
  } else {
    const next = nextRuns[0] ?? null;
    const skip = skips[0] ?? null;
    const runAction: TodayHeroAction[] = input.startablePrograms > 0 ? ['run'] : [];
    if (skip && (!next || Date.parse(skip.scheduledAt) <= Date.parse(next.scheduledAt))) {
      const day = irrigationDayWord(Date.parse(skip.scheduledAt), now, locale);
      hero = {
        ...emptyHero('ready', 'skip', t('irrigation.today.chip.ready'), t('irrigation.today.skippedTitle', { day: capitalize(day) }),
          next ? t('irrigation.today.restarts', { day: irrigationDayWord(Date.parse(next.scheduledAt), now, locale), time: irrigationTime(Date.parse(next.scheduledAt), locale) }) : ''),
        actions: ['cancelSkip', ...runAction],
        skipId: skip.id,
      };
    } else if (next) {
      const at = Date.parse(next.scheduledAt);
      const day = irrigationDayWord(at, now, locale);
      hero = {
        ...emptyHero('ready', 'check', t('irrigation.today.chip.ready'), t('irrigation.today.when', { day: capitalize(day), time: irrigationTime(at, locale) }),
          t(next.zones.length === 1 ? 'irrigation.today.programOneZone' : 'irrigation.today.programZones', { program: next.programName, count: next.zones.length })),
        value: String(next.totalMinutes),
        valueLabel: t('irrigation.today.minutes'),
        actions: ['skip', ...runAction],
        skipLabel: t('irrigation.today.skipDay', { day }),
        skipProgramId: next.programId,
      };
    } else {
      hero = { ...emptyHero('ready', 'check', t('irrigation.today.chip.ready'), t('irrigation.today.noProgramTitle'), t('irrigation.today.noProgramDescription')), actions: runAction };
    }
  }

  const zoneLines: Record<string, TodayZoneLine> = {};
  const fault = hero.fault;
  for (const zone of input.zones) {
    const own = input.sessions.find((item) => item.zoneId === zone.id);
    const ownLeft = own ? secondsLeft(own, now) : null;
    const nextOfZone = nextRuns.find((item) => item.zones.some((step) => step.zoneId === zone.id));
    let line: TodayZoneLine;
    if (zone.valve === 'unavailable' && zone.hasValve) {
      line = { kind: 'alert', text: t('irrigation.today.zone.silent'), progress: null };
    } else if (fault?.zoneId === zone.id) {
      line = { kind: 'alert', text: t('irrigation.today.zone.check'), progress: null };
    } else if (own && RUNNING.has(own.state)) {
      const total = Math.max(1, Number(own.durationMin) || 0) * 60;
      line = ownLeft === null
        ? { kind: 'on', text: t('irrigation.summary.running'), progress: null }
        : { kind: 'on', text: t('irrigation.today.zoneRunning', { minutes: Math.max(1, Math.ceil(ownLeft / 60)) }), progress: Math.max(0, Math.min(100, ((total - ownLeft) / total) * 100)) };
    } else if (own?.state === 'paused') {
      line = { kind: 'paused', text: t('irrigation.today.zone.paused'), progress: null };
    } else if (laterStarts.has(zone.id)) {
      line = { kind: 'later', text: t('irrigation.today.zone.later', { time: irrigationTime(laterStarts.get(zone.id)!, locale) }), progress: null };
    } else if (own?.state === 'queued') {
      line = { kind: 'queued', text: t('irrigation.today.zone.queued'), progress: null };
    } else if (input.rain.raining || input.rain.sensorBlocks) {
      line = { kind: 'rain', text: t(input.rain.raining ? 'irrigation.today.zone.rain' : 'irrigation.today.zone.rainSensor'), progress: null };
    } else if (nextOfZone) {
      const at = Date.parse(nextOfZone.scheduledAt);
      line = { kind: 'next', text: t('irrigation.today.zone.next', { day: irrigationDayWord(at, now, locale), time: irrigationTime(at, locale) }), progress: null };
    } else {
      line = { kind: 'manual', text: t('irrigation.today.zone.manual'), progress: null };
    }
    zoneLines[zone.id] = line;
  }

  const upcoming = nextRuns.slice(0, 3).map((item) => {
    const at = Date.parse(item.scheduledAt);
    return {
      id: item.occurrenceId,
      programId: item.programId,
      name: item.programName,
      when: t('irrigation.today.runWhen', { day: irrigationDayWord(at, now, locale), time: irrigationTime(at, locale), minutes: item.totalMinutes }),
      zoneIds: item.zones.map((step) => step.zoneId),
    };
  });

  return { hero, zoneLines, upcoming };
}
