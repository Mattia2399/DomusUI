import type { ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nProvider';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassSheet } from '../../../components/ui/GlassSheet';
import { GlassSkeleton } from '../../../components/ui/GlassSkeleton';
import { GlassWeekStrip } from '../../../components/ui/GlassWeekStrip';
import { resolveWasteTypeIcon } from '../../../components/waste/wasteTypeIcons';
import type { WasteCollectionDocument, WasteType } from '../../../services/wasteCollectionClient';
import type { WasteCollectionState } from './useWasteCollection';
import { itemsByDay, nextAfterTomorrow, tonightOf, upcomingDays, weekFrom, type WasteDayItem } from './wasteModel';
import './waste.css';

/** The colour and the icon of a kind; the colour of Rifiuti for a day the Core could not name. */
export function wasteLook(types: readonly WasteType[], typeId: string) {
  const wasteType = types.find((item) => item.id === typeId);
  return { color: wasteType?.color ?? 'var(--fn-waste)', Icon: resolveWasteTypeIcon(wasteType?.icon) };
}

export function WasteChip({ item, types }: { item: WasteDayItem; types: readonly WasteType[] }) {
  const { color, Icon } = wasteLook(types, item.typeId);
  return (
    <span className="waste-chip">
      <i style={{ background: color }} aria-hidden="true">
        <Icon size={13} strokeWidth={2.2} />
      </i>
      {item.name}
    </span>
  );
}

function capitalized(text: string, locale: string) {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

function listOf(names: string[], locale: string) {
  try {
    return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

function reminderLine(document: WasteCollectionDocument, t: ReturnType<typeof useI18n>['t']) {
  const { enabled, time, mode, recipients } = document.notifications;
  if (!enabled) return t('waste.home.reminderOff');
  if (mode === 'legacy') return t('waste.home.reminderLegacy', { time });
  const people = recipients.length === 1 ? t('waste.home.personOne') : t('waste.home.personMany', { count: recipients.length });
  return t('waste.home.reminderPeople', { time, people });
}

export type WasteSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  waste: WasteCollectionState;
  connected: boolean;
  /** "Modifica il calendario", only with the right to manage the collection. */
  onEdit?: () => void;
  now?: Date;
};

/**
 * Rifiuti in Casa: a function with nothing to command, so a sheet and not a page (REGOLE-app.md §6).
 * What to take out tonight, the week with its collections, the next ones, the reminder, and the way to
 * the calendar for who manages it. docs/design/app/casa.html (wasteSheet).
 */
export function WasteSheet({ isOpen, onClose, waste, connected, onEdit, now = new Date() }: WasteSheetProps) {
  const { t, locale } = useI18n();
  const { document, preview, status } = waste;
  const types = document?.wasteTypes ?? [];
  const days = itemsByDay(preview);
  const tonight = tonightOf(days, now);
  const next = nextAfterTomorrow(days, now);
  const upcoming = upcomingDays(days, now);
  const week = weekFrom(now);
  const dayName = (date: Date) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric' }).format(date);
  const dayTitle = (date: Date) => capitalized(new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' }).format(date), locale);
  const names = (items: WasteDayItem[]) => listOf(items.map((item) => item.name), locale);

  let body: ReactNode;
  if (!connected) {
    body = (
      <GlassList>
        <GlassListRow title={t('waste.home.offline')} muted />
      </GlassList>
    );
  } else if (status === 'loading' || (!document && status !== 'error')) {
    body = <GlassSkeleton shape="rows" label={t('waste.home.loading')} />;
  } else if (status === 'error' || !document) {
    body = (
      <GlassList>
        <GlassListRow title={t('waste.home.error')} action={{ label: t('waste.home.retry'), onPress: () => void waste.load() }} />
      </GlassList>
    );
  } else {
    body = (
      <>
        <section className={tonight.items.length ? 'waste-tonight page-glass' : 'waste-tonight is-none page-glass'} aria-label={tonight.items.length ? t('waste.home.tonight') : t('waste.home.tonightLabel')}>
          <span className="waste-tonight-label">{tonight.items.length ? t('waste.home.tonight') : t('waste.home.tonightLabel')}</span>
          <div className="waste-tonight-items">
            {tonight.items.length ? (
              tonight.items.map((item) => {
                const { color, Icon } = wasteLook(types, item.typeId);
                return (
                  <span key={item.key} className="waste-tonight-item">
                    <i style={{ background: color }} aria-hidden="true">
                      <Icon size={24} strokeWidth={2.2} />
                    </i>
                    <b>{item.name}</b>
                  </span>
                );
              })
            ) : (
              <b>{t('waste.home.nothing')}</b>
            )}
          </div>
          <span className="waste-tonight-when">
            {tonight.items.length
              ? t(tonight.items.length === 1 ? 'waste.home.passesOne' : 'waste.home.passes', { day: dayName(tonight.date) })
              : next
                ? t('waste.home.nextLine', { when: dayName(next.date), what: names(next.items) })
                : t('waste.home.noneSoon')}
          </span>
        </section>

        <GlassWeekStrip
          days={week}
          dotsByDay={new Map(week.map((day) => [day.iso, (days.get(day.iso) ?? []).map((item) => ({ key: item.key, color: wasteLook(types, item.typeId).color }))]))}
          locale={locale}
          ariaLabel={t('waste.home.week')}
          dayDescription={(day) => `${dayName(day.date)}: ${(days.get(day.iso) ?? []).length ? names(days.get(day.iso) ?? []) : t('waste.home.dayNone')}`}
        />

        {upcoming.length ? (
          <GlassList caption={t('waste.home.next')} ariaLabel={t('waste.home.next')} footer={reminderLine(document, t)}>
            {upcoming.map((day) => (
              <GlassListRow
                key={day.iso}
                title={dayTitle(day.date)}
                trailing={
                  <span className="waste-chips">
                    {day.items.map((item) => (
                      <WasteChip key={item.key} item={item} types={types} />
                    ))}
                  </span>
                }
              />
            ))}
          </GlassList>
        ) : (
          <p className="waste-note">{reminderLine(document, t)}</p>
        )}

        {onEdit ? (
          <GlassList ariaLabel={t('waste.home.edit')}>
            <GlassListRow title={t('waste.home.edit')} note={t('waste.home.editNote')} icon={<CalendarDays size={17} strokeWidth={2.2} />} iconShape="square" tone="tool" opens onPress={onEdit} />
          </GlassList>
        ) : null}
      </>
    );
  }

  return (
    <GlassSheet isOpen={isOpen} onClose={onClose} fn="waste" title={t('waste.home.title')}>
      <div className="waste-sheet" data-testid="waste-sheet">
        {body}
      </div>
    </GlassSheet>
  );
}

export default WasteSheet;
