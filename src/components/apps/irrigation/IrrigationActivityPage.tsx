import {
  Ban,
  Check,
  CircleAlert,
  History,
  Pause,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow, type GlassListTone } from '../../ui/GlassListRow';
import { useI18n } from '../../../i18n/I18nProvider';

export type IrrigationActivityItemModel = {
  id: string;
  zoneName: string;
  state: string;
  reason: string;
  source: string;
  occurredAt: number;
};

type ActivityPresentation = {
  icon: LucideIcon;
  titleKey: 'irrigation.activity.completed' | 'irrigation.activity.interrupted' | 'irrigation.activity.failed' | 'irrigation.activity.skipped';
  descriptionKey: 'irrigation.activity.reason.completed' | 'irrigation.activity.reason.stopped' | 'irrigation.activity.reason.restart' | 'irrigation.activity.reason.rain' | 'irrigation.activity.reason.unavailable' | 'irrigation.activity.reason.permission' | 'irrigation.activity.reason.paused' | 'irrigation.activity.reason.removed' | 'irrigation.activity.reason.generic';
  tone: 'success' | 'warning' | 'danger' | 'neutral';
};

function getPresentation(item: IrrigationActivityItemModel): ActivityPresentation {
  const reason = item.reason.toLowerCase();
  if (item.state === 'failed') {
    return { icon: CircleAlert, titleKey: 'irrigation.activity.failed', descriptionKey: reason.includes('unavailable') || reason.includes('confirm') ? 'irrigation.activity.reason.unavailable' : 'irrigation.activity.reason.generic', tone: 'danger' };
  }
  if (item.state === 'interrupted') {
    return { icon: RefreshCw, titleKey: 'irrigation.activity.interrupted', descriptionKey: reason.includes('restart') || reason.includes('unload') ? 'irrigation.activity.reason.restart' : 'irrigation.activity.reason.generic', tone: 'warning' };
  }
  if (item.state === 'skipped') {
    const descriptionKey = reason.includes('rain')
      ? 'irrigation.activity.reason.rain'
      : reason.includes('permission') || reason.includes('user_missing')
        ? 'irrigation.activity.reason.permission'
        : reason.includes('paused')
          ? 'irrigation.activity.reason.paused'
          : 'irrigation.activity.reason.generic';
    return { icon: Ban, titleKey: 'irrigation.activity.skipped', descriptionKey, tone: 'neutral' };
  }
  const descriptionKey = reason.includes('deadline')
    ? 'irrigation.activity.reason.completed'
    : reason.includes('stop') || reason.includes('closed_externally')
      ? 'irrigation.activity.reason.stopped'
      : reason.includes('rain')
        ? 'irrigation.activity.reason.rain'
        : reason.includes('removed')
          ? 'irrigation.activity.reason.removed'
          : 'irrigation.activity.reason.completed';
  return { icon: reason.includes('stop') ? Pause : Check, titleKey: 'irrigation.activity.completed', descriptionKey, tone: 'success' };
}

/* The colour of the icon tells how it went: the function when it watered, orange or red when it did not. */
const toneOf: Record<ActivityPresentation['tone'], GlassListTone> = {
  success: 'irrigation',
  warning: 'warning',
  danger: 'danger',
  neutral: 'tool',
};

function ActivityRow({ item }: { item: IrrigationActivityItemModel }) {
  const { formatDate, t } = useI18n();
  const presentation = getPresentation(item);
  const Icon = presentation.icon;
  const validDate = Number.isFinite(item.occurredAt);
  const sourceKey = item.source === 'schedule'
    ? 'irrigation.activity.source.schedule'
    : item.source === 'service'
      ? 'irrigation.activity.source.service'
      : 'irrigation.activity.source.manual';
  return (
    <GlassListRow
      title={item.zoneName}
      note={`${t(presentation.titleKey)} · ${t(presentation.descriptionKey)} · ${t(sourceKey)}`}
      icon={<Icon size={17} strokeWidth={2} />}
      iconShape="square"
      tone={toneOf[presentation.tone]}
      value={validDate ? (
        <time dateTime={new Date(item.occurredAt).toISOString()}>
          {formatDate(item.occurredAt, { day: 'numeric', month: 'short' })}, {formatDate(item.occurredAt, { hour: '2-digit', minute: '2-digit' })}
        </time>
      ) : '—'}
    />
  );
}

/*
 * Attività of Irrigazione: what the Core did, newest first, in one grouped list as the Settings and the
 * Programs (no reference of its own in irrigazione-prototipo.html; DESIGN.md §4, the rows of the app).
 */
export default function IrrigationActivityPage({ items }: { items: IrrigationActivityItemModel[] }) {
  const { t } = useI18n();
  if (!items.length) {
    return (
      <GlassList footer={t('irrigation.activity.emptyDescription')}>
        <GlassListRow title={t('irrigation.activity.empty')} icon={<History size={17} />} iconShape="square" tone="tool" />
      </GlassList>
    );
  }
  return (
    <GlassList caption={t('irrigation.activity.log')} footer={t('irrigation.activity.retention')}>
      {items.map((item) => <ActivityRow key={item.id} item={item} />)}
    </GlassList>
  );
}
