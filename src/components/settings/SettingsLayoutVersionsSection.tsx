import { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { useDashboardSecurity } from '../../security/dashboardAccess';
import { GlassLoader } from '../ui/GlassLoader';
import { useSensitiveActionGate } from '../../security/SensitiveActionGate';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import {
  DASHBOARD_ARCHIVED_REVISION_LIMIT,
  summarizeDashboardRevision,
  type DashboardRevisionHistoryStatus,
  type DashboardRevisionRecord,
  type DashboardRevisionSummary,
} from '../../services/dashboardRevisionHistory';
import type { DashboardLayoutSaveResult } from '../../services/dashboardStorage';
import type { ProfileHouseMember } from './settingsHouseAccessModel';

export type SettingsLayoutVersionsSectionProps = {
  revisions: DashboardRevisionRecord[];
  status: DashboardRevisionHistoryStatus;
  houseMembers: ProfileHouseMember[];
  onRefresh: () => Promise<boolean>;
  onRestore: (revision: number) => Promise<DashboardLayoutSaveResult>;
};

type Translate = ReturnType<typeof useI18n>['t'];

function formatRevisionDate(value: string, locale: string, t: Translate) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return t('settings.versions.dateUnavailable');
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  if (isToday) return t('settings.versions.today', { time });
  if (isYesterday) return t('settings.versions.yesterday', { time });
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function hasSummaryChanges(summary: DashboardRevisionSummary) {
  return summary.addedWidgets > 0 ||
    summary.removedWidgets > 0 ||
    summary.changedWidgets > 0 ||
    summary.movedWidgets > 0 ||
    summary.changedSections > 0 ||
    summary.changedBreakpoints.length > 0;
}

function errorMessage(result: DashboardLayoutSaveResult, t: Translate) {
  if (result.ok === true) return '';
  if (result.code === 'server_conflict') return t('settings.versions.errorConflict');
  if (result.code === 'server_unauthorized') return t('settings.versions.errorUnauthorized');
  if (result.code === 'server_unsupported') return t('settings.versions.errorUnsupported');
  return t('settings.versions.errorGeneric');
}

export function SettingsLayoutVersionsSection({
  revisions,
  status,
  houseMembers,
  onRefresh,
  onRestore,
}: SettingsLayoutVersionsSectionProps) {
  const { locale, t } = useI18n();
  const security = useDashboardSecurity();
  const sensitiveGate = useSensitiveActionGate();
  const [busyRevision, setBusyRevision] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; success: boolean } | null>(null);
  const authorNames = useMemo(() => new Map(
    houseMembers.flatMap((member) => {
      const ids = [member.id, member.userId].filter((id): id is string => Boolean(id));
      return ids.map((id) => [id, member.name] as const);
    }),
  ), [houseMembers]);
  const rows = revisions.map((revision) => ({ revision }));
  const currentRow = rows[0] ?? null;
  const restorableRows = rows.slice(1);

  const restore = async (revision: DashboardRevisionRecord) => {
    if (!security.can('restore_backup') || busyRevision !== null) return;
    const authorized = await sensitiveGate.authorize({
      action: 'restore_backup',
      capability: 'restore_backup',
      title: t('settings.versions.restorePrompt', { revision: revision.revision }),
      description: t('settings.versions.restoreDescription'),
    });
    if (!authorized) return;
    setBusyRevision(revision.revision);
    setFeedback(null);
    const result = await onRestore(revision.revision);
    setBusyRevision(null);
    setFeedback({
      message: result.ok
        ? t('settings.versions.restored', { revision: revision.revision })
        : errorMessage(result, t),
      success: result.ok,
    });
  };

  const caption = t('settings.house.dashboard.versions');
  const keeps = t('settings.house.dashboard.keeps', { count: DASHBOARD_ARCHIVED_REVISION_LIMIT + 1 });

  if (status === 'loading' && revisions.length === 0) {
    return (
      <GlassList caption={caption} ariaLabel={caption}>
        <GlassSkeleton shape="rows" label={t('settings.versions.loading')} />
      </GlassList>
    );
  }

  if ((status === 'error' || status === 'offline' || status === 'unsupported') && revisions.length === 0) {
    return (
      <GlassList caption={caption} ariaLabel={caption}>
        <GlassListRow
          title={t('settings.versions.unavailable')}
          note={status === 'offline'
            ? t('settings.versions.offline')
            : status === 'unsupported'
              ? t('settings.versions.unsupported')
              : t('settings.versions.invalidArchive')}
          icon={<History size={17} />}
          iconShape="square"
          action={{ label: t('settings.versions.retry'), onPress: () => void onRefresh() }}
        />
      </GlassList>
    );
  }

  const authorOf = (revision: DashboardRevisionRecord) => authorNames.get(revision.createdByUserId) || t('settings.versions.haUser');
  return (
    <GlassList
      caption={caption}
      ariaLabel={caption}
      footer={
        <>
          {feedback ? (
            <span role="status" className={`block ${feedback.success ? '' : 'text-[color:var(--ui-danger)]'}`}>{feedback.message}</span>
          ) : null}
          {keeps}
        </>
      }
    >
      {currentRow ? (
        <GlassListRow
          title={formatRevisionDate(currentRow.revision.createdAt, locale, t)}
          note={`${t('settings.house.dashboard.inUse')} · ${t('settings.house.dashboard.savedBy', { name: authorOf(currentRow.revision) })}`}
          icon={<History size={17} />}
          iconShape="square"
        />
      ) : null}
      {restorableRows.length === 0 ? (
        <GlassListRow title={t('settings.versions.noPrevious')} note={t('settings.versions.noPreviousDescription')} muted />
      ) : restorableRows.map(({ revision }) => {
        const matchesCurrent = revisions[0]
          ? !hasSummaryChanges(summarizeDashboardRevision(revision.dashboard, revisions[0].dashboard))
          : false;
        const canRestore = security.can('restore_backup') && !matchesCurrent;
        const busy = busyRevision === revision.revision;
        return (
          <GlassListRow
            key={revision.revision}
            title={formatRevisionDate(revision.createdAt, locale, t)}
            note={t('settings.house.dashboard.savedBy', { name: authorOf(revision) })}
            icon={<History size={17} />}
            iconShape="square"
            value={busy ? <GlassLoader size="sm" /> : matchesCurrent ? t('settings.versions.alreadyApplied') : undefined}
            disabled={busyRevision !== null}
            action={canRestore && !busy ? {
              label: t('settings.versions.restore'),
              ariaLabel: `${t('settings.versions.restore')} ${formatRevisionDate(revision.createdAt, locale, t)}`,
              onPress: () => void restore(revision),
            } : undefined}
          />
        );
      })}
    </GlassList>
  );
}

export default SettingsLayoutVersionsSection;
