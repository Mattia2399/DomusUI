import { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { useDashboardSecurity } from '../../security/dashboardAccess';
import {
  applyDashboardUserDataPayload,
  buildDashboardUserDataPayload,
  parseDashboardUserDataPayload,
} from '../../services/haUserConfigSync';
import {
  createDashboardRoleSharePayload,
  parseDashboardRoleSharePayload,
  resolveDashboardShareRoleKey,
} from './settingsHouseAccessModel';

export type DashboardShareFeedback = { tone: 'idle' | 'success' | 'error'; text: string };

/**
 * "Condividi la Dashboard": a JSON file of this device's Dashboard for the same role, to download or to
 * apply (it reloads the page). The file format is the one of settingsHouseAccessModel, unchanged.
 */
export function useDashboardShare({ currentUserName, currentUserRole }: { currentUserName?: string; currentUserRole?: string }) {
  const { t } = useI18n();
  const dashboardSecurity = useDashboardSecurity();
  const canShare = dashboardSecurity.can('edit_dashboard');
  const roleKey = resolveDashboardShareRoleKey(currentUserRole);
  const roleLabel = t(
    roleKey === 'creator'
      ? 'settings.access.role.creator'
      : roleKey === 'admin'
        ? 'settings.access.role.admin'
        : 'settings.access.role.member',
  );
  const [feedback, setFeedback] = useState<DashboardShareFeedback>({ tone: 'idle', text: '' });

  useEffect(() => {
    if (feedback.tone === 'idle' || !feedback.text) return undefined;
    const timerId = window.setTimeout(() => setFeedback({ tone: 'idle', text: '' }), 2600);
    return () => window.clearTimeout(timerId);
  }, [feedback]);

  const download = () => {
    if (!canShare || typeof window === 'undefined' || typeof document === 'undefined') return;
    try {
      const data = buildDashboardUserDataPayload(window.localStorage);
      const payload = createDashboardRoleSharePayload({
        roleKey,
        roleLabel,
        createdBy: currentUserName?.trim() || undefined,
        data,
      });
      const safeTimestamp = payload.createdAt.replace(/[:.]/g, '-');
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json;charset=utf-8' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `ha-dashboard-share-${roleKey}-${safeTimestamp}.json`;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      setFeedback({ tone: 'success', text: t('settings.access.exported') });
    } catch {
      setFeedback({ tone: 'error', text: t('settings.access.exportFailed') });
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file || !canShare || typeof window === 'undefined') return;
    try {
      const parsedSharePayload = parseDashboardRoleSharePayload(await file.text());
      if (!parsedSharePayload) {
        setFeedback({ tone: 'error', text: t('settings.access.invalidFile') });
        return;
      }
      if (parsedSharePayload.roleKey !== roleKey) {
        setFeedback({ tone: 'error', text: t('settings.access.roleMismatch', { fileRole: parsedSharePayload.roleLabel, currentRole: roleLabel }) });
        return;
      }
      const parsedDashboardPayload = parseDashboardUserDataPayload(parsedSharePayload.data);
      if (!parsedDashboardPayload) {
        setFeedback({ tone: 'error', text: t('settings.access.invalidDashboard') });
        return;
      }
      const applyResult = applyDashboardUserDataPayload(parsedDashboardPayload, window.localStorage);
      if (!applyResult.changed) {
        setFeedback({ tone: 'success', text: t('settings.access.alreadyUpdated') });
        return;
      }
      setFeedback({ tone: 'success', text: t('settings.access.appliedReloading') });
      window.setTimeout(() => window.location.reload(), 320);
    } catch {
      setFeedback({ tone: 'error', text: t('settings.access.readFailed') });
    }
  };

  return { canShare, roleLabel, feedback, download, importFile };
}
