import { useCallback } from 'react';
import { useI18n, type AppLocale } from './I18nProvider';

/*
 * The words of the timer sheet. Apart from devicesTranslations on purpose: they
 * load with the sheet, only when it opens, and Rooms does not carry them.
 */
const it = {
  timerSheetTitle: 'Timer',
  timerWhen: 'Quando parte',
  timerFromNow: 'Da adesso',
  timerHowLongOn: 'Per quanto resta accesa',
  timerHowLongOnMasculine: 'Per quanto resta acceso',
  timerWhenOn: 'Quando si accende',
  timerDialLabel: 'Durata',
  timerDialTurn: 'un giro = 1 ora',
  timerDialDrag: 'trascina il cerchio',
  timerFiveLess: '5 minuti in meno',
  timerFiveMore: '5 minuti in più',
  timerQuick: 'Scelte rapide',
  timerDay: 'Giorno',
  timerTodayTile: 'Oggi',
  timerTomorrowTile: 'Domani',
  timerWillStart: 'Si accende {day} alle {start} e si spegne alle {end}',
  timerWillStartNextDay: 'Si accende {day} alle {start} e si spegne alle {end} del giorno dopo',
  timerPickMoment: 'Scegli un momento nei prossimi 30 giorni',
  timerStartFor: 'Accendi per {duration}',
  timerScheduleFor: 'Programma · {duration}',
  timerCancelTheTimer: 'Annulla il timer',
};

type TimerSheetTranslationKey = keyof typeof it;
type TimerSheetCatalog = Record<TimerSheetTranslationKey, string>;

const en: TimerSheetCatalog = {
  timerSheetTitle: 'Timer',
  timerWhen: 'When it starts',
  timerFromNow: 'From now',
  timerHowLongOn: 'How long it stays on',
  timerHowLongOnMasculine: 'How long it stays on',
  timerWhenOn: 'When it turns on',
  timerDialLabel: 'Duration',
  timerDialTurn: 'one turn = 1 hour',
  timerDialDrag: 'drag the ring',
  timerFiveLess: '5 minutes less',
  timerFiveMore: '5 minutes more',
  timerQuick: 'Quick choices',
  timerDay: 'Day',
  timerTodayTile: 'Today',
  timerTomorrowTile: 'Tomorrow',
  timerWillStart: 'Turns on {day} at {start} and off at {end}',
  timerWillStartNextDay: 'Turns on {day} at {start} and off at {end} the next day',
  timerPickMoment: 'Choose a moment within the next 30 days',
  timerStartFor: 'Turn on for {duration}',
  timerScheduleFor: 'Schedule · {duration}',
  timerCancelTheTimer: 'Cancel the timer',
};

const fr: TimerSheetCatalog = {
  timerSheetTitle: 'Minuteur',
  timerWhen: 'Quand il démarre',
  timerFromNow: 'Dès maintenant',
  timerHowLongOn: 'Combien de temps elle reste allumée',
  timerHowLongOnMasculine: 'Combien de temps il reste allumé',
  timerWhenOn: 'Quand il s’allume',
  timerDialLabel: 'Durée',
  timerDialTurn: 'un tour = 1 heure',
  timerDialDrag: 'faites tourner l’anneau',
  timerFiveLess: '5 minutes de moins',
  timerFiveMore: '5 minutes de plus',
  timerQuick: 'Choix rapides',
  timerDay: 'Jour',
  timerTodayTile: 'Aujourd’hui',
  timerTomorrowTile: 'Demain',
  timerWillStart: 'S’allume {day} à {start} et s’éteint à {end}',
  timerWillStartNextDay: 'S’allume {day} à {start} et s’éteint à {end} le lendemain',
  timerPickMoment: 'Choisissez un moment dans les 30 prochains jours',
  timerStartFor: 'Allumer pendant {duration}',
  timerScheduleFor: 'Programmer · {duration}',
  timerCancelTheTimer: 'Annuler le minuteur',
};

const catalogs: Record<AppLocale, TimerSheetCatalog> = { it, en, fr };

function interpolate(message: string, parameters?: Record<string, string | number>) {
  if (!parameters) return message;
  return message.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(parameters, key) ? String(parameters[key]) : match,
  );
}

export function useTimerSheetTranslations() {
  const { locale } = useI18n();
  return useCallback(
    (key: TimerSheetTranslationKey, parameters?: Record<string, string | number>) => interpolate((catalogs[locale] ?? it)[key], parameters),
    [locale],
  );
}

export type { TimerSheetTranslationKey };
