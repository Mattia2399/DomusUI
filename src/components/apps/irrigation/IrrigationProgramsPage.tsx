import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Clock3, Plus, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { GlassButton } from '../../ui/GlassButton';
import { GlassChips } from '../../ui/GlassChips';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { GlassNotice } from '../../ui/GlassNotice';
import { GlassSheet } from '../../ui/GlassSheet';
import { GlassStepper } from '../../ui/GlassStepper';
import { GlassTextInput } from '../../ui/GlassTextInput';
import { GlassTimePicker } from '../../ui/GlassTimePicker';
import { GlassWeekdays } from '../../ui/GlassWeekdays';
import GlassSwitch from '../../ui/GlassSwitch';
import { useI18n } from '../../../i18n/I18nProvider';
import type { IrrigationConfigurationZone, IrrigationProgram } from './irrigationConfigurationModel';
import type { IrrigationCoreState } from '../../../services/irrigationCoreClient';
import { irrigationEffectiveMinutes } from './irrigationTodayModel';
import './irrigationPrograms.css';

/*
 * Programmi: the week, a card for each program and its editor. docs/design/irrigazione/irrigazione-prototipo.html
 * (pProgs, sheetProg). The zones of a program water one after the other; the minutes shown are those of
 * the season, the editor keeps the base minutes. Start and skip live in Oggi (its photo and "Annaffia ora").
 */

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
/** The times the prototype offers; another time is one tap away. */
const TIMES = ['05:30', '06:00', '06:30', '19:30', '20:00'] as const;
const NAME_MAX = 80;
type Run = NonNullable<IrrigationCoreState['nextRuns']>[number];
type Skip = NonNullable<IrrigationCoreState['skips']>[number];
type ZoneIcon = React.ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;

type Props = {
  programs: IrrigationProgram[];
  zones: IrrigationConfigurationZone[];
  maximumMinutes: number;
  seasonalPercent: number;
  nextRuns: Run[];
  skips: Skip[];
  canManage: boolean;
  canControl: boolean;
  legacyPreview?: boolean;
  /** Each change opens the editor of a new program ("Nuovo" in the header of the subpage). */
  newRequest?: number;
  iconOf?: (zoneId: string) => ZoneIcon;
  onSave: (programs: IrrigationProgram[]) => Promise<boolean>;
  onCancelSkip: (skipId: string) => Promise<void>;
};

function newProgram(zones: IrrigationConfigurationZone[], maximumMinutes: number): IrrigationProgram {
  return {
    id: `program-${globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)}`,
    name: '', enabled: true, days: ['tue', 'thu'], startTime: '06:00',
    zones: zones[0] ? [{ zoneId: zones[0].id, minutes: Math.min(10, maximumMinutes) }] : [],
  };
}

const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function IrrigationProgramsPage({
  programs, zones, maximumMinutes, seasonalPercent, nextRuns, skips, canManage, canControl, legacyPreview = false,
  newRequest = 0, iconOf, onSave, onCancelSkip,
}: Props) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<IrrigationProgram | null>(null);
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const selectableZones = zones.filter((zone) => Boolean(zone.entityId));
  const zoneName = (zoneId: string) => zones.find((zone) => zone.id === zoneId)?.name ?? zoneId;
  const minutesOf = (program: IrrigationProgram) =>
    program.zones.reduce((sum, step) => sum + irrigationEffectiveMinutes(step.minutes, seasonalPercent, maximumMinutes), 0);
  const dayLetter = (day: (typeof DAYS)[number]) => t(`irrigation.programs.day.${day}`).slice(0, 1);

  // "Nuovo" stands in the header of the subpage: a new request opens an empty editor.
  const handledRequest = useRef(newRequest);
  useEffect(() => {
    if (newRequest === handledRequest.current) return;
    handledRequest.current = newRequest;
    if (canManage && selectableZones.length) setDraft(newProgram(selectableZones, maximumMinutes));
  }, [newRequest, canManage, selectableZones, maximumMinutes]);

  const [today] = useState(() => new Date());
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const week = DAYS.map((day, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const runs = programs.filter((program) => program.enabled && program.days.includes(day)).map((program) => ({
      id: program.id,
      skipped: skips.some((skip) => skip.programId === program.id && skip.scheduledAt && dateKey(new Date(skip.scheduledAt)) === dateKey(date)),
    }));
    return { day, date, isToday: date.toDateString() === today.toDateString(), runs };
  });

  const toggle = (program: IrrigationProgram, enabled: boolean) => {
    setTogglingId(program.id);
    void onSave(programs.map((item) => (item.id === program.id ? { ...item, enabled } : item))).finally(() => setTogglingId(null));
  };

  return (
    <div className="irr-programs">
      {legacyPreview ? <GlassNotice placement="inline" tone="warning" icon={<TriangleAlert />} title={t('irrigation.programs.updateRequired')} /> : null}

      <ol className="irr-week" aria-label={t('irrigation.programs.week')}>
        {week.map(({ day, date, isToday, runs }) => (
          <li key={day} className={isToday ? 'is-today' : 'page-glass'} aria-label={`${t(`irrigation.programs.day.${day}`)} ${date.getDate()}: ${runs.length} ${t('irrigation.programs.cycles')}`}>
            <small>{t(`irrigation.programs.day.${day}`)}</small>
            <b>{date.getDate()}</b>
            <span className="irr-week-marks" aria-hidden="true">
              {runs.slice(0, 3).map((run) => <i key={run.id} className={run.skipped ? 'is-skipped' : undefined} />)}
            </span>
          </li>
        ))}
      </ol>

      {programs.length ? (
        <div className="irr-program-cards">
          {programs.map((program) => {
            const skipped = skips.find((skip) => skip.programId === program.id);
            const next = nextRuns.find((run) => run.programId === program.id);
            const summary = t('irrigation.programs.at', { time: program.startTime, minutes: minutesOf(program) });
            return (
              <article key={program.id} className={`irr-program page-glass ${program.enabled ? '' : 'is-off'}`} data-next={next?.scheduledAt}>
                <div className="irr-program-head">
                  {/* The whole name and time open the editor: the button stretches over them (irr-program-open). */}
                  <div className="irr-program-name">
                    <h2>
                      {canManage ? (
                        <button type="button" className="irr-program-open" onClick={() => setDraft({ ...program, days: [...program.days], zones: program.zones.map((step) => ({ ...step })) })} aria-label={`${t('irrigation.programs.edit')}: ${program.name}`}>
                          {program.name}
                        </button>
                      ) : program.name}
                    </h2>
                    <span>{summary}</span>
                  </div>
                  {canManage ? (
                    <GlassSwitch checked={program.enabled} onChange={(enabled) => toggle(program, enabled)} busy={togglingId === program.id} label={`${t('irrigation.programs.enabled')}: ${program.name}`} />
                  ) : null}
                </div>
                <div className="irr-program-days" aria-label={program.days.map((day) => t(`irrigation.programs.day.${day as (typeof DAYS)[number]}`)).join(', ')}>
                  {DAYS.map((day) => <i key={day} aria-hidden="true" className={program.days.includes(day) ? 'is-on' : undefined}>{dayLetter(day)}</i>)}
                </div>
                <div className="irr-program-zones">
                  <span className="irr-program-avatars" aria-hidden="true">
                    {program.zones.map((step) => {
                      const Icon = iconOf?.(step.zoneId) ?? Clock3;
                      return <span key={step.zoneId}><Icon size={14} aria-hidden /></span>;
                    })}
                  </span>
                  <span>{program.zones.map((step) => zoneName(step.zoneId)).join(', ')}</span>
                </div>
                {skipped ? (
                  <div className="irr-program-skip">
                    <span>{t('irrigation.programs.skippedNext')}</span>
                    {canControl ? (
                      <button type="button" onClick={() => void onCancelSkip(skipped.id)}>
                        <RotateCcw size={14} aria-hidden="true" />
                        {t('irrigation.programs.cancelSkip')}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="irr-programs-empty page-glass">
          <CalendarDays size={24} aria-hidden="true" />
          <span>{t('irrigation.programs.empty')}</span>
        </div>
      )}

      {!legacyPreview ? <p className="irr-programs-foot">{t('irrigation.programs.seasonFoot', { percent: seasonalPercent })}</p> : null}

      <IrrigationProgramEditor
        draft={draft}
        isNew={draft ? !programs.some((program) => program.id === draft.id) : false}
        zones={selectableZones}
        maximumMinutes={maximumMinutes}
        minutesOf={minutesOf}
        iconOf={iconOf}
        busy={busy}
        onChange={setDraft}
        onClose={() => { if (!busy) setDraft(null); }}
        onSave={async (program, remove) => {
          setBusy(true);
          const next = remove ? programs.filter((item) => item.id !== program.id)
            : programs.some((item) => item.id === program.id)
              ? programs.map((item) => (item.id === program.id ? program : item))
              : [...programs, program];
          const saved = await onSave(next);
          setBusy(false);
          if (saved) setDraft(null);
        }}
      />
    </div>
  );
}

type EditorProps = {
  draft: IrrigationProgram | null;
  isNew: boolean;
  zones: IrrigationConfigurationZone[];
  maximumMinutes: number;
  minutesOf: (program: IrrigationProgram) => number;
  iconOf?: (zoneId: string) => ZoneIcon;
  busy: boolean;
  onChange: (program: IrrigationProgram) => void;
  onClose: () => void;
  onSave: (program: IrrigationProgram, remove: boolean) => Promise<void>;
};

/** The editor of a program, a sheet (prototype sheetProg): name, days, time and the zones in order. */
function IrrigationProgramEditor({ draft, isNew, zones, maximumMinutes, minutesOf, iconOf, busy, onChange, onClose, onSave }: EditorProps) {
  const { t } = useI18n();
  const [invalid, setInvalid] = useState(false);
  const [adding, setAdding] = useState(false);
  const [otherTime, setOtherTime] = useState(false);
  // Each opening starts its fields again, also when the sheet is reopened during its closing animation.
  const [opening, setOpening] = useState(0);
  const isOpen = draft !== null;
  useEffect(() => {
    if (isOpen) setOpening((count) => count + 1);
  }, [isOpen]);
  useEffect(() => {
    setInvalid(false);
    setAdding(false);
    setOtherTime(Boolean(draft && !TIMES.includes(draft.startTime as (typeof TIMES)[number])));
    // A new draft opens clean; the edits of the same draft keep these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id]);
  if (!draft) return <GlassSheet isOpen={false} onClose={onClose} title=""><span /></GlassSheet>;

  const change = (patch: Partial<IrrigationProgram>) => onChange({ ...draft, ...patch });
  const steps = draft.zones;
  const missing = zones.filter((zone) => !steps.some((step) => step.zoneId === zone.id));
  const save = () => {
    const name = draft.name.trim();
    if (!name || !draft.days.length || !steps.length) { setInvalid(true); return; }
    void onSave({ ...draft, name }, false);
  };

  return (
    <GlassSheet
      isOpen
      onClose={onClose}
      title={isNew ? t('irrigation.programs.new') : draft.name || t('irrigation.programs.edit')}
      detail={t('irrigation.programs.totalMinutes', { minutes: minutesOf(draft) })}
      action={{ label: t('irrigation.programs.save'), icon: <Check size={16} strokeWidth={2.6} />, disabled: busy, onPress: save }}
      note={invalid ? <span role="alert">{t('irrigation.programs.invalid')}</span> : undefined}
    >
      <div className="irr-editor" key={opening}>
        <GlassTextInput
          label={t('irrigation.programs.name')}
          value={draft.name}
          placeholder={t('irrigation.programs.namePlaceholder')}
          maxLength={NAME_MAX}
          clearLabel={t('irrigation.programs.clearName')}
          describeProblem={() => t('irrigation.programs.nameTooLong', { count: NAME_MAX })}
          onCommit={(name) => change({ name })}
        />

        <section className="irr-editor-section">
          <span className="glass-list-caption" id="irr-days">{t('irrigation.programs.days')}</span>
          <GlassWeekdays
            ariaLabelledBy="irr-days"
            value={draft.days}
            onChange={(days) => change({ days })}
            dayName={(day) => t(`irrigation.programs.day.${day}`)}
            dayLetter={(day) => t(`irrigation.programs.day.${day}`).slice(0, 1)}
          />
        </section>

        <section className="irr-editor-section">
          <span className="glass-list-caption">{t('irrigation.programs.time')}</span>
          <GlassChips
            ariaLabel={t('irrigation.programs.time')}
            value={otherTime ? '' : draft.startTime}
            onChange={(value) => {
              if (value === '') { setOtherTime(true); return; }
              setOtherTime(false);
              change({ startTime: value });
            }}
            options={[...TIMES.map((time) => ({ value: time, label: time })), { value: '', label: t('irrigation.programs.otherTime') }]}
            className="irr-editor-chips"
          />
          {otherTime ? (
            <GlassTimePicker
              label={t('irrigation.programs.time')}
              value={draft.startTime}
              onChange={(startTime) => change({ startTime })}
              stepMinutes={5}
              hoursLabel={t('irrigation.programs.hours')}
              minutesLabel={t('irrigation.programs.minutes')}
              moreLabel={t('irrigation.programs.later')}
              lessLabel={t('irrigation.programs.earlier')}
            />
          ) : null}
        </section>

        <section className="irr-editor-section">
          <span className="glass-list-caption">{t('irrigation.programs.zones')}</span>
          <GlassList>
            {steps.map((step, index) => {
              const Icon = iconOf?.(step.zoneId) ?? Clock3;
              return (
                <GlassListRow
                  key={step.zoneId}
                  title={zoneName(zones, step.zoneId)}
                  icon={<Icon size={17} aria-hidden />}
                  iconShape="square"
                  tone="irrigation"
                  value={
                    <span className="irr-editor-step">
                      <GlassStepper
                        value={step.minutes}
                        min={1}
                        max={maximumMinutes}
                        size="compact"
                        label={`${zoneName(zones, step.zoneId)}: ${t('irrigation.programs.minutes')}`}
                        decreaseLabel={t('irrigation.programs.less')}
                        increaseLabel={t('irrigation.programs.more')}
                        format={(minutes) => `${minutes} min`}
                        onValueChange={(minutes) => change({ zones: steps.map((item, position) => (position === index ? { ...item, minutes } : item)) })}
                      />
                      {/* Not in the prototype: a zone must be able to leave a program, as in the editor before. */}
                      {steps.length > 1 ? (
                        <button type="button" className="irr-editor-remove" aria-label={`${t('irrigation.programs.removeZone')}: ${zoneName(zones, step.zoneId)}`}
                          onClick={() => change({ zones: steps.filter((_, position) => position !== index) })}>
                          <X size={15} strokeWidth={2.4} aria-hidden="true" />
                        </button>
                      ) : null}
                    </span>
                  }
                />
              );
            })}
            {missing.length && !adding ? (
              <GlassListRow title={<span className="irr-add">{t('irrigation.programs.addZone')}</span>} icon={<Plus size={17} strokeWidth={2.4} aria-hidden />} iconShape="square" onPress={() => setAdding(true)} />
            ) : null}
            {adding ? missing.map((zone) => {
              const Icon = iconOf?.(zone.id) ?? Clock3;
              return (
                <GlassListRow
                  key={zone.id}
                  title={zone.name}
                  note={t('irrigation.programs.addThis')}
                  icon={<Icon size={17} aria-hidden />}
                  iconShape="square"
                  onPress={() => { change({ zones: [...steps, { zoneId: zone.id, minutes: Math.min(10, maximumMinutes) }] }); setAdding(false); }}
                />
              );
            }) : null}
          </GlassList>
        </section>

        {!isNew ? (
          <GlassButton variant="pill" className="page-sheet-action is-quiet irr-editor-delete" disabled={busy} onClick={() => void onSave(draft, true)}>
            {t('irrigation.programs.delete')}
          </GlassButton>
        ) : null}
      </div>
    </GlassSheet>
  );
}

function zoneName(zones: IrrigationConfigurationZone[], zoneId: string) {
  return zones.find((zone) => zone.id === zoneId)?.name ?? zoneId;
}

export default IrrigationProgramsPage;
