import { useEffect, useState, type CSSProperties } from 'react';
import { Check, Plus } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nProvider';
import { GlassButton } from '../../../components/ui/GlassButton';
import { GlassChips } from '../../../components/ui/GlassChips';
import { GlassConfirmDialog } from '../../../components/ui/GlassConfirmDialog';
import { GlassDatePicker } from '../../../components/ui/GlassDatePicker';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassSheet } from '../../../components/ui/GlassSheet';
import { GlassSwatches } from '../../../components/ui/GlassSwatches';
import { GlassSwitch } from '../../../components/ui/GlassSwitch';
import { GlassTextInput } from '../../../components/ui/GlassTextInput';
import { GlassWeekdays, type WeekdayId } from '../../../components/ui/GlassWeekdays';
import { resolveWasteTypeIcon, WASTE_TYPE_ICONS } from '../../../components/waste/wasteTypeIcons';
import type { WasteFixedRule, WasteType } from '../../../services/wasteCollectionClient';
import { INTERVAL_CHOICES, localIso, newRule, nextDayOf, WASTE_TYPE_COLORS, type TypeRule } from './wasteModel';

const NAME_MAX = 80;

export type WasteTypeDraft = { type: WasteType; rules: TypeRule[]; isNew: boolean };

type Props = {
  draft: WasteTypeDraft | null;
  /** Other names matter only when a calendar of Home Assistant gives days, or when some are saved. */
  showAliases: boolean;
  /** A kind may have no days of its own when a calendar gives them. */
  daysOptional: boolean;
  busy: boolean;
  onChange: (draft: WasteTypeDraft) => void;
  onClose: () => void;
  onSave: (draft: WasteTypeDraft) => void;
  onDelete: (draft: WasteTypeDraft) => void;
};

type OpenDate = { ruleId: string; field: 'anchorDate' | 'startDate' | 'endDate' } | null;

/**
 * The sheet of a kind of waste (casa.html, typeSheet): the name, its icon and colour, the days and how often.
 * Beyond the prototype, what the Core keeps and the page of Impostazioni could change (decided 26/11/2026):
 * the day to count the weeks from, a period, more groups of days and the other names of a calendar.
 */
export function WasteTypeSheet({ draft, showAliases, daysOptional, busy, onChange, onClose, onSave, onDelete }: Props) {
  const { t, locale } = useI18n();
  const [invalid, setInvalid] = useState(false);
  const [openDate, setOpenDate] = useState<OpenDate>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    setInvalid(false);
    setOpenDate(null);
    setConfirmDelete(false);
  }, [draft?.type.id]);
  if (!draft) return <GlassSheet isOpen={false} onClose={onClose} fn="waste" title=""><span /></GlassSheet>;

  const { type, rules } = draft;
  const Icon = resolveWasteTypeIcon(type.icon);
  const weekdayName = (day: WeekdayId, style: 'long' | 'narrow') =>
    new Intl.DateTimeFormat(locale, { weekday: style }).format(new Date(2024, 0, 1 + ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(day)));
  const dateLabel = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));
  const intervalLabel = (weeks: number) => (weeks === 1 ? t('waste.rules.weekly') : t('waste.rules.everyWeeks', { count: weeks }));

  const changeType = (patch: Partial<WasteType>) => onChange({ ...draft, type: { ...type, ...patch } });
  const changeRule = (ruleId: string, patch: Partial<WasteFixedRule>) =>
    onChange({ ...draft, rules: rules.map((item) => (item.rule.id === ruleId ? { ...item, rule: { ...item.rule, ...patch } } : item)) });
  const addRule = () => onChange({ ...draft, rules: [...rules, { sourceId: '', rule: newRule(type.id) }] });
  const removeRule = (ruleId: string) => onChange({ ...draft, rules: rules.filter((item) => item.rule.id !== ruleId) });

  const colors = WASTE_TYPE_COLORS.includes(type.color.toLowerCase() as (typeof WASTE_TYPE_COLORS)[number]) ? [...WASTE_TYPE_COLORS] : [type.color.toLowerCase(), ...WASTE_TYPE_COLORS];

  const save = () => {
    const name = type.name.trim();
    const withDays = rules.filter((item) => item.rule.weekdays.length > 0);
    if (!name || (!withDays.length && !daysOptional)) {
      setInvalid(true);
      return;
    }
    onSave({ ...draft, type: { ...type, name }, rules: withDays });
  };

  const dateRow = (rule: WasteFixedRule, field: 'anchorDate' | 'startDate' | 'endDate', title: string, note?: string) => {
    const open = openDate?.ruleId === rule.id && openDate.field === field;
    return (
      <>
        <GlassListRow
          title={title}
          note={note}
          value={rule[field] ? dateLabel(rule[field]) : undefined}
          opens
          onPress={() => setOpenDate(open ? null : { ruleId: rule.id, field })}
        />
        {open ? (
          <div className="waste-editor-date">
            <GlassDatePicker
              label={title}
              value={rule[field] || undefined}
              today={localIso(new Date())}
              min={field === 'endDate' && rule.startDate ? rule.startDate : undefined}
              max={field === 'startDate' && rule.endDate ? rule.endDate : undefined}
              locale={locale}
              previousLabel={t('waste.edit.previousMonth')}
              nextLabel={t('waste.edit.nextMonth')}
              onChange={(iso) => {
                changeRule(rule.id, { [field]: iso });
                setOpenDate(null);
              }}
            />
          </div>
        ) : null}
      </>
    );
  };

  return (
    <>
      <GlassSheet
        isOpen
        onClose={onClose}
        fn="waste"
        title={draft.isNew ? t('waste.type.new') : type.name || t('waste.type.new')}
        action={{ label: draft.isNew ? t('waste.type.add') : t('waste.edit.done'), icon: draft.isNew ? <Plus size={16} strokeWidth={2.6} /> : <Check size={16} strokeWidth={2.6} />, disabled: busy, onPress: save }}
        note={invalid ? <span role="alert">{t('waste.type.invalid')}</span> : undefined}
      >
        <div className="waste-editor" data-testid="waste-type-sheet">
          <div className="waste-editor-preview" aria-hidden="true">
            <i style={{ background: type.color }}>
              <Icon size={30} strokeWidth={2.2} />
            </i>
          </div>

          <section className="waste-editor-section">
            <span className="waste-cap" aria-hidden="true">{t('waste.type.name')}</span>
            <GlassTextInput
              label={t('waste.type.name')}
              value={type.name}
              placeholder={t('waste.type.namePlaceholder')}
              maxLength={NAME_MAX}
              clearLabel={t('waste.type.nameClear')}
              describeProblem={() => t('waste.type.nameTooLong', { count: NAME_MAX })}
              onCommit={(name) => changeType({ name })}
            />
          </section>

          <section className="waste-editor-section">
            <span className="waste-cap">{t('waste.type.icon')}</span>
            <GlassSwatches
              ariaLabel={t('waste.type.icon')}
              value={type.icon}
              onChange={(icon) => changeType({ icon })}
              swatches={WASTE_TYPE_ICONS.map(({ id, Icon: Glyph, labelKey }) => ({ value: id, color: type.color, label: t(labelKey), icon: <Glyph size={16} strokeWidth={2.2} /> }))}
            />
          </section>

          <section className="waste-editor-section">
            <span className="waste-cap">{t('waste.type.color')}</span>
            <GlassSwatches
              ariaLabel={t('waste.type.color')}
              value={type.color.toLowerCase()}
              onChange={(color) => changeType({ color })}
              swatches={colors.map((color, index) => ({ value: color, color, label: t('waste.type.colorName', { count: index + 1 }) }))}
            />
          </section>

          {rules.map(({ rule }, index) => {
            const choices = (INTERVAL_CHOICES as readonly number[]).includes(rule.intervalWeeks) ? [...INTERVAL_CHOICES] : [...INTERVAL_CHOICES, rule.intervalWeeks];
            const period = Boolean(rule.startDate || rule.endDate);
            const captionId = `waste-days-${rule.id}`;
            return (
              <section key={rule.id} className="waste-editor-section">
                <span className="waste-cap" id={captionId}>{index === 0 ? t('waste.type.days') : t('waste.type.daysMore')}</span>
                {/* The days chosen in the colour of the kind (casa.html, .dayp with --pc). */}
                <GlassWeekdays
                  style={{ '--fn-accent': type.color, '--fn-on-fill': 'var(--ui-accent-contrast)' } as CSSProperties}
                  shape="square"
                  ariaLabelledBy={captionId}
                  value={rule.weekdays}
                  onChange={(weekdays) => changeRule(rule.id, { weekdays })}
                  dayName={(day) => weekdayName(day, 'long')}
                  dayLetter={(day) => weekdayName(day, 'narrow')}
                />
                <span className="waste-cap">{t('waste.type.every')}</span>
                <GlassChips
                  ariaLabel={t('waste.type.every')}
                  value={rule.intervalWeeks}
                  onChange={(intervalWeeks) =>
                    changeRule(rule.id, rule.intervalWeeks === 1 && intervalWeeks > 1 ? { intervalWeeks, anchorDate: nextDayOf(rule.weekdays) } : { intervalWeeks })
                  }
                  options={choices.map((weeks) => ({ value: weeks, label: intervalLabel(weeks) }))}
                />
                <GlassList>
                  {rule.intervalWeeks > 1 ? dateRow(rule, 'anchorDate', t('waste.type.reference'), t('waste.type.referenceNote')) : null}
                  <GlassListRow
                    title={t('waste.type.onlyPeriod')}
                    trailing={
                      <GlassSwitch
                        checked={period}
                        label={t('waste.type.onlyPeriod')}
                        onChange={(on) => {
                          changeRule(rule.id, on ? { startDate: localIso(new Date()), endDate: '' } : { startDate: '', endDate: '' });
                          setOpenDate(on ? { ruleId: rule.id, field: 'endDate' } : null);
                        }}
                      />
                    }
                  />
                  {period ? dateRow(rule, 'startDate', t('waste.type.from')) : null}
                  {period ? dateRow(rule, 'endDate', t('waste.type.to')) : null}
                  {rules.length > 1 || !rule.enabled ? (
                    <GlassListRow
                      title={t('waste.type.active')}
                      trailing={<GlassSwitch checked={rule.enabled} label={t('waste.type.active')} onChange={(enabled) => changeRule(rule.id, { enabled })} />}
                    />
                  ) : null}
                  {rules.length > 1 ? <GlassListRow command title={t('waste.type.removeDays')} onPress={() => removeRule(rule.id)} /> : null}
                </GlassList>
              </section>
            );
          })}

          <GlassList>
            <GlassListRow command title={t('waste.type.addDays')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" onPress={addRule} />
          </GlassList>

          {showAliases || type.aliases.length ? (
            <section className="waste-editor-section">
              <GlassTextInput
                label={t('waste.type.aliases')}
                value={type.aliases.join(', ')}
                clearLabel={t('waste.type.aliasesClear')}
                describeProblem={() => ''}
                onCommit={(text) => changeType({ aliases: text.split(',').map((item) => item.trim()).filter(Boolean) })}
              />
              <span className="waste-note-small">{t('waste.type.aliasesNote')}</span>
            </section>
          ) : null}

          {!draft.isNew ? (
            <GlassButton variant="text" className="waste-editor-delete" disabled={busy} onClick={() => setConfirmDelete(true)}>
              {t('waste.type.delete')}
            </GlassButton>
          ) : null}
        </div>
      </GlassSheet>
      <GlassConfirmDialog
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          onDelete(draft);
        }}
        title={t('waste.type.deleteTitle', { name: type.name })}
        description={t('waste.type.deleteText')}
        confirmLabel={t('waste.type.deleteConfirm')}
        cancelLabel={t('waste.type.cancel')}
        confirmTone="danger"
        iconTone="danger"
        zIndex={280}
      />
    </>
  );
}

export default WasteTypeSheet;
