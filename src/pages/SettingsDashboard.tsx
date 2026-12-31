import { useDomusUpdateDriver } from '../components/updates/useDomusUpdateDriver';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { selectHouseholdPeople } from '../services/houseMembers';
import {
  History,
  LayoutDashboard,
  LayoutGrid,
  Layers3,
  LockKeyhole,
  MonitorSmartphone,
  Ruler,
} from 'lucide-react';
import type { HaArea, HaConnectionStatus } from '../hooks/useHaLiveConnection';
import type {
  HaDeviceRegistryEntry,
  HaEntityRegistryEntry,
} from '../services/haRegistryPresentation';
import {
  resolveHouseAccessView,
  type ProfileHouseMember,
} from '../components/settings/settingsHouseAccessModel';
import { buildDeviceHealthSnapshots } from '../components/settings/deviceHealthModel';
import { useSettingsHouseContext } from '../hooks/useSettingsHouseContext';
import { demoSettingsHouseContext, projectSettingsDeviceRooms } from '../services/settingsHouseContext';
import { haStatusLabel } from '../components/settings/haStatusLabel';
import { PageHeader } from '../components/ui/PageHeader';
import { PageFrame } from '../components/ui/PageFrame';
import { SubPage } from '../components/ui/SubPage';
import { GlassList } from '../components/ui/GlassList';
import { GlassListRow } from '../components/ui/GlassListRow';
import { SettingsLanding } from '../components/settings/SettingsLanding';
import type { DashboardSection, Widget } from '../types/dashboardModels';
import type { MockEntityState, MockEntityStateMap } from '../types/ha';
import { useDashboardSecurity } from '../security/dashboardAccess';
import {
  useHomeAttentionPreferences,
} from '../components/homeAttention/homeAttentionPreferences';
import { useHomeAttentionSuppressions } from '../components/homeAttention/homeAttentionSuppressions';
import {
  buildSupportDiagnostics,
  createSupportDiagnosticsFilename,
  serializeSupportDiagnostics,
} from '../services/supportDiagnostics';
import SettingsHouseAttentionPage from '../components/settings/SettingsHouseAttentionPage';
import { useAvvisiPhones } from '../components/settings/useAvvisiPhones';
import type { ProfileCallApi } from '../services/profileClient';
import SettingsDevicesPage from '../components/settings/SettingsDevicesPage';
import SettingsSystemPage from '../components/settings/SettingsSystemPage';
import { domusUpdateView, isDomusUpdateEntity, runningVersionOf } from '../services/domusUpdate';
import { readHaCoreFacts } from '../services/haCoreConfig';
import { SettingsDataSlotProvider } from '../components/settings/settingsDataSlot';
import { GlassLoader } from '../components/ui/GlassLoader';
import SettingsLayoutVersionsSection from '../components/settings/SettingsLayoutVersionsSection';
import { SETTINGS_PAGE_PROPS } from '../components/settings/useSettingsPageTransition';
import type {
  DashboardRevisionHistoryStatus,
  DashboardRevisionRecord,
} from '../services/dashboardRevisionHistory';
import type { DashboardLayoutSaveResult } from '../services/dashboardStorage';
import { useI18n } from '../i18n/I18nProvider';
import type { TranslationKey } from '../i18n/translations';
import type { CardSizingEngine } from '../services/cardSizingEngine';
import type { WasteCollectionCallApi } from '../services/wasteCollectionClient';
import type { HaStateTranslations } from '../services/haStateTranslations';

import {
  DEVICE_APPEARANCE_ROUTE,
  DEVICE_LANGUAGE_ROUTE,
  DEVICE_PANEL_ROUTE,
  DEVICE_NAVIGATION_ROUTE,
  DEVICE_SETTINGS_ROUTE,
  isProfileSettingsRoute,
  PROFILE_ROUTE,
  resolveLegacySettingsRoute,
} from '../navigation/settingsRoutes';
import type { DashboardAppearanceMode, DashboardBackgroundPreset } from '../theme/dashboardTheme';
import LazyLoadBoundary, { LazyLoadErrorBoundary } from '../components/common/LazyLoadBoundary';
import DeferredGlassLoader from '../components/ui/DeferredGlassLoader';
import { useAccessControl } from '../security/AccessControlProvider';
import { canOpenRoute } from '../navigation/routeAccess';
import { GlassInvite } from '../components/ui/GlassInvite';
import { GlassStatusBadge } from '../components/ui/GlassStatusBadge';
import { functionLookOf } from '../navigation/functionIcons';
import { isComingSoon } from '../navigation/comingSoon';
import { useHouseFunctions } from './casa/useHouseFunctions';

// Only the pages of This device need their controls; the overview needs none.
const SettingsFunctionsPage = React.lazy(() => import('../components/settings/SettingsFunctionsPage'));
const SettingsAppearancePage = React.lazy(() => import('../components/settings/SettingsAppearancePage'));
const SettingsLanguagePage = React.lazy(() => import('../components/settings/SettingsLanguagePage'));
const SettingsPanelPage = React.lazy(() => import('../components/settings/SettingsPanelPage'));
const SettingsSupportPage = React.lazy(() => import('../components/settings/SettingsSupportPage'));
const SettingsAboutPage = React.lazy(() => import('../components/settings/SettingsAboutPage'));
const ClimatePage = React.lazy(() => import('./climate/ClimatePage'));
// Built with the pieces of the new pages; it loads only when opened.
const NavigationBarSettingsPage = React.lazy(() => import('../components/settings/NavigationBarSettingsPage'));
// The chart library loads only with the CPU trend of Settings › System, never with Settings itself.
const MiniSparkline = React.lazy(() => import('../components/settings/SettingsMiniSparkline'));

type SettingsDashboardProps = {
  developerMode: boolean;
  cardSizingEngine?: CardSizingEngine;
  haStatus: HaConnectionStatus;
  haError: string | null;
  haStates: MockEntityStateMap;
  haAreas: HaArea[];
  haEntityRegistry?: HaEntityRegistryEntry[];
  haDeviceRegistry?: HaDeviceRegistryEntry[];
  sections: DashboardSection[];
  widgets: Widget[];
  houseMembers: ProfileHouseMember[];
  currentLayoutId?: string;
  sensorHistoryByEntity?: Record<string, number[]>;
  onDeveloperModeChange: (value: boolean) => void;
  onCardSizingEngineChange?: (value: CardSizingEngine) => void;
  layoutRevisions?: DashboardRevisionRecord[];
  layoutRevisionHistoryStatus?: DashboardRevisionHistoryStatus;
  onRefreshLayoutRevisions?: () => Promise<boolean>;
  onRestoreLayoutRevision?: (revision: number) => Promise<DashboardLayoutSaveResult>;
  onCallService: (domain: string, service: string, serviceData: Record<string, unknown>) => Promise<boolean>;
  onCallApi?: WasteCollectionCallApi;
  /** The integration manages this device's charger (`device_power_v1`). */
  devicePowerSupported?: boolean;
  /** The main pages a Kiosk panel can open on, as the navigation names them. */
  kioskStartRoutes?: readonly { path: string; label: string }[];
  /** Home Assistant's own words for entity states, when they can be asked for. */
  loadStateTranslations?: (language: string) => Promise<HaStateTranslations>;
  /** The rooms after a change made here, for the rest of the app. */
  /** The signed-in person, shown at the top of Settings; the card opens the Profile. */
  account?: { name?: string; email?: string; roleLabel?: string; avatarUrl?: string };
  /** Light or dark theme of this device (Settings › This device). */
  appearanceMode: DashboardAppearanceMode;
  onAppearanceModeChange: (mode: DashboardAppearanceMode) => void;
  /** Background of this device (Settings › This device). */
  background: DashboardBackgroundPreset;
  onBackgroundChange: (background: DashboardBackgroundPreset) => void;
  navigationRoute?: string;
  /** `replace` keeps an old address out of the history (MainBoard navigateWithinDashboard). */
  onNavigate?: (path: string, options?: { replace?: boolean }) => void;
  managedSectionContent?: React.ReactNode;
  /** The Profile (ModernProfilePage), drawn by MainBoard: it opens in the column of this list. */
  profilePage?: React.ReactElement;
  /** Piani e stanze (RoomsPage), drawn by MainBoard: it opens in the column of this list. */
  floorsPage?: React.ReactElement;
  /**
   * The new arrangement and the new sizes of the cards (dashboard-modifica, commit 6): no more pills on the
   * Dashboard; here, for who manages the system. `onStart` opens the Dashboard in editing with the dialog.
   */
  layoutUpgrade?: {
    arrangement: 'available' | 'on';
    sizes: 'available' | 'on' | 'unavailable';
    onStart: (step: 'arrangement' | 'sizes') => void;
  };
  /**
   * Signs this browser out of Home Assistant: for every signed-in account,
   * whatever its role (Q12). Absent inside the Home Assistant panel, where
   * Home Assistant signs out itself.
   */
  onSignOut?: () => void;
};

type SystemSensorKind =
  | 'diskUsage'
  | 'diskFree'
  | 'diskUse'
  | 'memoryUsage'
  | 'memoryUse'
  | 'memoryFree'
  | 'processorUse'
  | 'processorTemperature'
  | 'uptime'
  | 'ipAddress'
  | 'latency'
  | 'backupTimestamp'
  | 'backupSize'
  | 'networkIn'
  | 'networkOut';

type SystemSensorMatch = {
  entityId: string;
  entity: MockEntityState;
  kind: SystemSensorKind;
};

type UpdateEntityMatch = {
  entityId: string;
  entity: MockEntityState;
  title: string;
  installed: string;
  latest: string;
  available: boolean;
  /** true while HA is installing this update (official `update` entity attribute). */
  inProgress: boolean;
  /** install progress 0–100, or null when the entity does not report a percentage. */
  percentage: number | null;
  releaseSummary: string | null;
  releaseUrl: string | null;
  picture: string | null;
  /** `update.install` accepts `backup: true` (UpdateEntityFeature.BACKUP). */
  supportsBackup: boolean;
  /** The latest version was skipped with `update.skip`. */
  skipped: boolean;
  skippedVersion: string | null;
};

/** UpdateEntityFeature.BACKUP in Home Assistant. */
const UPDATE_FEATURE_BACKUP = 8;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeText(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeLower(value: unknown) {
  return normalizeText(value).toLowerCase();
}

function entityName(entityId: string, entity: MockEntityState) {
  const friendlyName = normalizeText(entity.rawAttributes?.friendly_name);
  if (friendlyName) {
    return friendlyName;
  }
  return entityId
    .replace(/^[^.]+\./, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function parseNumericState(entity: MockEntityState) {
  if (typeof entity.numericValue === 'number' && Number.isFinite(entity.numericValue)) {
    return entity.numericValue;
  }
  const parsed = Number(String(entity.state).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function formatEntityValue(entity: MockEntityState) {
  const value = parseNumericState(entity);
  if (value === null) {
    return entity.state || 'n/d';
  }
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded}${entity.unit ? ` ${entity.unit}` : ''}`;
}

function formatDateTime(value: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value);
}

function formatEntityTimestamp(entity: MockEntityState, locale: string): string | null {
  const rawState = normalizeText(entity.state);
  const rawDeviceClass = normalizeLower(entity.rawAttributes?.device_class);
  const parsedDate = Date.parse(rawState);
  if ((rawDeviceClass === 'timestamp' || rawState.includes('T')) && Number.isFinite(parsedDate)) {
    return formatDateTime(new Date(parsedDate), locale);
  }
  return null;
}

function formatDurationFromMs(deltaMs: number, t: ReturnType<typeof useI18n>['t']) {
  const totalMinutes = Math.max(0, Math.floor(deltaMs / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return t('settings.system.durationDays', { days, hours });
  }
  if (hours > 0) {
    return t('settings.system.durationHours', { hours, minutes });
  }
  return t('settings.system.durationMinutes', { minutes });
}

// Uptime can be exposed either as a boot timestamp (device_class timestamp)
// or as a numeric duration. Normalize both to a boot-time in ms.
function resolveBootTimeMs(entity: SystemSensorMatch | null): number | null {
  if (!entity) {
    return null;
  }
  const raw = normalizeText(entity.entity.state);
  const deviceClass = normalizeLower(entity.entity.rawAttributes?.device_class);
  const parsedDate = Date.parse(raw);
  if ((deviceClass === 'timestamp' || raw.includes('T')) && Number.isFinite(parsedDate)) {
    return parsedDate;
  }
  const numeric = parseNumericState(entity.entity);
  if (numeric === null) {
    return null;
  }
  const unit = normalizeLower(entity.entity.unit);
  const seconds = unit.startsWith('h')
    ? numeric * 3600
    : unit.startsWith('min') || unit === 'm'
      ? numeric * 60
      : unit.startsWith('d')
        ? numeric * 86400
        : numeric;
  return Date.now() - seconds * 1000;
}

function resolveHistoryForEntity(historyMap: Record<string, number[]> | undefined, entityId: string | undefined) {
  const normalizedEntityId = entityId?.trim();
  if (!normalizedEntityId) {
    return [];
  }
  const direct = historyMap?.[normalizedEntityId];
  const lower = historyMap?.[normalizedEntityId.toLowerCase()];
  return (direct ?? lower ?? []).filter((value) => Number.isFinite(value));
}

function classifySystemSensor(entityId: string, entity: MockEntityState): SystemSensorKind | null {
  const id = entityId.toLowerCase();
  const unit = normalizeLower(entity.unit);
  const name = `${id} ${normalizeLower(entity.rawAttributes?.friendly_name)} ${normalizeLower(entity.rawAttributes?.device_class)}`;
  if (!entityId.startsWith('sensor.')) {
    return null;
  }
  if (name.includes('ip address') || name.includes('indirizzo ip') || id.endsWith('_ip') || name.includes('ip_address')) {
    return 'ipAddress';
  }
  if (name.includes('latency') || name.includes('latenza') || name.includes('ping') || name.includes('round trip')) {
    return 'latency';
  }
  if (name.includes('backup') || name.includes('snapshot')) {
    if (name.includes('size') || name.includes('dimension') || ['gb', 'mb', 'gib', 'mib', 'tb'].includes(unit)) {
      return 'backupSize';
    }
    return 'backupTimestamp';
  }
  if (name.includes('disk') || name.includes('disco')) {
    if (name.includes('usage') || name.includes('percent') || name.includes('percentuale') || unit === '%') {
      return 'diskUsage';
    }
    if (name.includes('free') || name.includes('liber')) {
      return 'diskFree';
    }
    if (name.includes('use') || name.includes('used') || name.includes('usato')) {
      return 'diskUse';
    }
  }
  if (name.includes('memory') || name.includes('memoria')) {
    if (name.includes('free') || name.includes('liber')) {
      return 'memoryFree';
    }
    if (name.includes('percent') || unit === '%') {
      return 'memoryUsage';
    }
    if (name.includes('use') || name.includes('used') || name.includes('usata') || name.includes('usato')) {
      return 'memoryUse';
    }
    return 'memoryUsage';
  }
  if (name.includes('processor temperature') || name.includes('cpu temperature') || name.includes('temperatura processore')) {
    return 'processorTemperature';
  }
  if (name.includes('processor') || name.includes('cpu')) {
    return 'processorUse';
  }
  if (name.includes('uptime') || name.includes('ultimo avvio') || name.includes('last boot')) {
    return 'uptime';
  }
  if (name.includes('throughput in') || name.includes('network in') || name.includes('rete in')) {
    return 'networkIn';
  }
  if (name.includes('throughput out') || name.includes('network out') || name.includes('rete out')) {
    return 'networkOut';
  }
  return null;
}

function pickSystemSensors(haStates: MockEntityStateMap) {
  const matches: SystemSensorMatch[] = [];
  Object.entries(haStates).forEach(([entityId, entity]) => {
    const kind = classifySystemSensor(entityId, entity);
    if (kind) {
      matches.push({ entityId, entity, kind });
    }
  });
  return matches;
}

function pickPreferredSensor(matches: SystemSensorMatch[], kind: SystemSensorKind) {
  return matches.find((match) => match.kind === kind) ?? null;
}

function collectUpdateEntities(haStates: MockEntityStateMap): UpdateEntityMatch[] {
  return Object.entries(haStates)
    .filter(([entityId]) => entityId.startsWith('update.'))
    .map(([entityId, entity]) => {
      const state = normalizeLower(entity.state);
      const available = state === 'on' || state === 'update_available' || state === 'available';
      // Official `update` entity progress attributes. `update_percentage` was
      // introduced in 2024.11; before that (and until 2025.12 for back-compat) a
      // numeric `in_progress` carried the percentage, so we fall back to it.
      const rawInProgress = entity.rawAttributes?.in_progress;
      const rawPercentage = entity.rawAttributes?.update_percentage;
      const percentage =
        typeof rawPercentage === 'number' && Number.isFinite(rawPercentage)
          ? clamp(rawPercentage, 0, 100)
          : typeof rawInProgress === 'number' && Number.isFinite(rawInProgress)
            ? clamp(rawInProgress, 0, 100)
            : null;
      const inProgress = rawInProgress === true || percentage !== null;
      const latest = normalizeText(entity.rawAttributes?.latest_version);
      const skippedVersion = normalizeText(entity.rawAttributes?.skipped_version) || null;
      const features = entity.supportedFeatures ?? Number(entity.rawAttributes?.supported_features ?? 0);
      return {
        entityId,
        entity,
        title: entityName(entityId, entity),
        installed: normalizeText(entity.rawAttributes?.installed_version),
        latest,
        available,
        inProgress,
        percentage,
        releaseSummary: normalizeText(entity.rawAttributes?.release_summary) || null,
        releaseUrl: normalizeText(entity.rawAttributes?.release_url) || null,
        picture: normalizeText(entity.rawAttributes?.entity_picture) || null,
        supportsBackup: Number.isFinite(features) && (features & UPDATE_FEATURE_BACKUP) !== 0,
        skipped: !available && skippedVersion !== null && skippedVersion === latest,
        skippedVersion,
      };
    })
    .sort((first, second) => Number(second.available) - Number(first.available) || first.title.localeCompare(second.title));
}

/** The layout in use, in words: phone, tablet or desktop rather than a breakpoint id. */
function layoutFormatLabel(layoutId: string | undefined, t: ReturnType<typeof useI18n>['t']) {
  if (layoutId === 'xs' || layoutId === 'sm') return t('settings.dashboard.layout.phone');
  if (layoutId === 'md') return t('settings.dashboard.layout.tablet');
  if (layoutId === 'lg' || layoutId === 'xl' || layoutId === '2xl') return t('settings.dashboard.layout.desktop');
  return t('settings.dashboard.layout.auto');
}

/**
 * A page of the list of Settings: over the list on a phone, in the column at the right on a wide
 * page, with the list still in view (impostazioni.html, Desktop). Put it in the PageFrame of the list.
 */
function SettingsDetailShell({
  title,
  subtitle,
  onBack,
  children,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  return (
    <SubPage title={title} detail={subtitle} onClose={onBack} className="settings-subpage">
      <div>{children}</div>
    </SubPage>
  );
}

/** A Settings page that is not in the list (the settings of Clima, from its gear): the whole page. */
function SettingsFullPage({
  title,
  subtitle,
  onBack,
  children,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The focus goes to the title of the page that opens, as before.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <div {...SETTINGS_PAGE_PROPS} className="dashboard-page-scroll !p-0 text-[color:var(--ui-text-primary)]">
      <main className="dashboard-page-content-wide px-4 pb-[calc(env(safe-area-inset-bottom)+6.25rem)] pt-[14px] sm:px-6 sm:pb-6 sm:pt-[26px] lg:px-10">
        <div className="flex flex-col gap-[22px]">
          <PageHeader subpage title={title} detail={subtitle} onBack={onBack} titleRef={titleRef} />
          <div>{children}</div>
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function SettingsDashboard({
  developerMode,
  cardSizingEngine = 'adaptive',
  haStatus,
  haError,
  haStates,
  haAreas,
  haEntityRegistry = [],
  haDeviceRegistry = [],
  sections,
  widgets,
  houseMembers,
  currentLayoutId,
  sensorHistoryByEntity,
  onDeveloperModeChange,
  onCardSizingEngineChange,
  layoutRevisions = [],
  layoutRevisionHistoryStatus = 'idle',
  onRefreshLayoutRevisions,
  onRestoreLayoutRevision,
  onCallService,
  onCallApi,
  devicePowerSupported = false,
  kioskStartRoutes = [],
  loadStateTranslations,
  account,
  appearanceMode,
  onAppearanceModeChange,
  background,
  onBackgroundChange,
  navigationRoute,
  onNavigate,
  managedSectionContent,
  profilePage,
  floorsPage,
  onSignOut,
  layoutUpgrade,
}: SettingsDashboardProps) {
  const { locale, t } = useI18n();
  const security = useDashboardSecurity();
  const {
    preferences: attentionPreferences,
    setPreferences: setAttentionPreferences,
    resetPreferences: resetAttentionPreferences,
    status: attentionStatus,
    error: attentionError,
    reload: reloadAttentionPreferences,
    legacyAvailable: attentionLegacyAvailable,
    importLegacy: importAttentionLegacy,
  } = useHomeAttentionPreferences(security.runtimeMode);
  const {
    suppressions: attentionSuppressions,
    clearSuppressions: clearAttentionSuppressions,
  } = useHomeAttentionSuppressions(security.runtimeMode);
  const [actionFeedback, setActionFeedback] = useState<string>('');
  const [isActionBusy, setIsActionBusy] = useState(false);
  // Re-render once a minute so uptime/duration labels stay fresh.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const isConnected = haStatus === 'connected';
  // The rows only follow Home Assistant; every device power command is checked there again.
  const access = useAccessControl();
  const houseFunctions = useHouseFunctions(onCallApi, isConnected, haStates, access.can);
  const systemSensors = useMemo(() => pickSystemSensors(haStates), [haStates]);
  const updateEntities = useMemo(() => collectUpdateEntities(haStates), [haStates]);
  // Domus among the updates (installed from HACS), and where it stands (domusUpdate.ts).
  const domusEntry = updateEntities.find((update) => isDomusUpdateEntity(
    update.entityId,
    update.entity.rawAttributes,
    haEntityRegistry.find((entry) => entry.entityId === update.entityId)?.platform,
  )) ?? null;
  const domusView = domusUpdateView({
    frontend: __APP_VERSION__,
    running: runningVersionOf(typeof window === 'undefined' ? undefined : window.location.search),
    entity: domusEntry ? { entityId: domusEntry.entityId, installed: domusEntry.installed, latest: domusEntry.latest } : null,
  });
  // The update of Domus that runs by itself (docs/design/sezioni/aggiornamento.html): download, restart, new app.
  useDomusUpdateDriver({
    entityId: domusEntry?.entityId ?? null,
    installed: domusEntry?.installed ?? null,
    inProgress: domusEntry?.inProgress ?? false,
    percentage: domusEntry?.percentage ?? null,
    connected: isConnected,
    callService: onCallService,
    callApi: onCallApi,
  });
  // Whether the Supervisor runs (get_config components); null until Home Assistant answers, or if it cannot.
  const [haSupervisor, setHaSupervisor] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isConnected) return undefined;
    let active = true;
    void readHaCoreFacts(onCallApi).then((facts) => {
      if (active) setHaSupervisor(facts ? facts.supervisor : null);
    });
    return () => {
      active = false;
    };
  }, [isConnected, onCallApi]);
  const availableUpdates = updateEntities.filter((entry) => entry.available);

  const diskUsage = pickPreferredSensor(systemSensors, 'diskUsage');
  const diskFree = pickPreferredSensor(systemSensors, 'diskFree');
  const diskUse = pickPreferredSensor(systemSensors, 'diskUse');
  const memoryUsage = pickPreferredSensor(systemSensors, 'memoryUsage');
  const memoryUse = pickPreferredSensor(systemSensors, 'memoryUse');
  const memoryFree = pickPreferredSensor(systemSensors, 'memoryFree');
  const processorUse = pickPreferredSensor(systemSensors, 'processorUse');
  const processorTemperature = pickPreferredSensor(systemSensors, 'processorTemperature');
  const uptime = pickPreferredSensor(systemSensors, 'uptime');
  const ipAddress = pickPreferredSensor(systemSensors, 'ipAddress');
  const latency = pickPreferredSensor(systemSensors, 'latency');
  const backupTimestamp = pickPreferredSensor(systemSensors, 'backupTimestamp');
  const backupSize = pickPreferredSensor(systemSensors, 'backupSize');

  const systemEntityIds = systemSensors.map((entry) => entry.entityId);
  const processorUseHistory = resolveHistoryForEntity(sensorHistoryByEntity, processorUse?.entityId);

  // --- Telemetry values + conditional tones ---
  const cpuValue = processorUse ? parseNumericState(processorUse.entity) : null;
  const tempValue = processorTemperature ? parseNumericState(processorTemperature.entity) : null;
  const diskPercent = diskUsage ? parseNumericState(diskUsage.entity) : null;

  const memoryUseValue = memoryUse ? parseNumericState(memoryUse.entity) : null;
  const memoryFreeValue = memoryFree ? parseNumericState(memoryFree.entity) : null;
  const memoryTotalValue =
    memoryUseValue !== null && memoryFreeValue !== null ? memoryUseValue + memoryFreeValue : null;
  const ramPercent =
    memoryUsage !== null && memoryUsage
      ? parseNumericState(memoryUsage.entity)
      : memoryTotalValue && memoryTotalValue > 0 && memoryUseValue !== null
        ? (memoryUseValue / memoryTotalValue) * 100
        : null;

  const ramMemHint =
    memoryUseValue !== null && memoryTotalValue !== null
      ? `${Math.round(memoryUseValue)} / ${Math.round(memoryTotalValue)} ${memoryUse?.entity.unit ?? 'MB'}`
      : undefined;
  const diskHint = diskUse
    ? t('settings.system.diskUsed', { used: formatEntityValue(diskUse.entity), free: diskFree ? formatEntityValue(diskFree.entity) : '—' })
    : diskFree
      ? t('settings.system.diskFree', { free: formatEntityValue(diskFree.entity) })
      : undefined;

  // --- Network & uptime ---
  const bootTimeMs = resolveBootTimeMs(uptime);
  const uptimeLabel = bootTimeMs === null ? '—' : formatDurationFromMs(nowTick - bootTimeMs, t);
  const uptimeSince = bootTimeMs === null ? t('settings.common.unavailable') : t('settings.system.since', { date: formatDateTime(new Date(bootTimeMs), locale) });
  const ipLabel = ipAddress ? normalizeText(ipAddress.entity.state) || '—' : '—';
  const latencyValue = latency ? parseNumericState(latency.entity) : null;

  // --- Backup ---
  const lastBackupLabel = backupTimestamp
    ? formatEntityTimestamp(backupTimestamp.entity, locale) ?? formatEntityValue(backupTimestamp.entity)
    : null;
  const backupSizeLabel = backupSize ? formatEntityValue(backupSize.entity) : null;

  const runQuickAction = async (action: () => Promise<void>, successText: string) => {
    setActionFeedback('');
    setIsActionBusy(true);
    try {
      await action();
      setActionFeedback(successText);
    } catch (error) {
      setActionFeedback(error instanceof Error ? error.message : t('settings.system.actionFailed'));
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleForceBackup = () => {
    void runQuickAction(async () => {
      const success = await onCallService('backup', 'create', {});
      if (!success) {
        throw new Error(t('settings.system.backupNotStarted'));
      }
    }, t('settings.system.backupStarted'));
  };

  const routePath = navigationRoute?.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/settings';
  // An old address shows its new page until MainBoard replaces it (resolveLegacySettingsRoute).
  const settingsPath = resolveLegacySettingsRoute(routePath) ?? routePath;
  // Avvisi e notifiche: the user's phones, the test notification and whether the Allarme reaches the phone.
  const avvisiPhones = useAvvisiPhones({
    callApi: onCallApi as ProfileCallApi | undefined,
    enabled: settingsPath === '/settings/attention' && isConnected && security.runtimeMode === 'real',
    isAdmin: Boolean(security.user?.isAdmin),
  });
  const settingsRegistryRevision = useMemo(() => JSON.stringify([
    haAreas.map((area) => [area.area_id, area.name]),
    haDeviceRegistry.map((device) => [device.id, device.areaId]),
    haEntityRegistry.map((entity) => [entity.registryId, entity.entityId, entity.areaId, entity.deviceId]),
  ]), [haAreas, haDeviceRegistry, haEntityRegistry]);
  const realSettingsHouseContext = useSettingsHouseContext(
    onCallApi, isConnected && security.runtimeMode === 'real',
    settingsPath.startsWith('/settings/entities') || settingsPath.startsWith('/settings/devices'),
    settingsRegistryRevision,
  );
  const demoRoomContext = useMemo(
    () => security.runtimeMode === 'demo'
      ? demoSettingsHouseContext(haAreas, haDeviceRegistry, haEntityRegistry)
      : null,
    [security.runtimeMode, haAreas, haDeviceRegistry, haEntityRegistry],
  );
  const settingsRoomContext = demoRoomContext ?? realSettingsHouseContext;
  const navigateTo = (path: string) => onNavigate?.(path);
  // The old address of "Condividi dashboard" opens Dati e backup with its sheet (phase 3).
  useEffect(() => {
    if (settingsPath === '/settings/access/sharing') onNavigate?.('/settings/data?share=1', { replace: true });
  }, [onNavigate, settingsPath]);
  const isOverviewPath =
    settingsPath === '/settings' || settingsPath === '/settings/home' || settingsPath === DEVICE_SETTINGS_ROUTE;
  const deviceHealthSnapshots = useMemo(
    () =>
      projectSettingsDeviceRooms(buildDeviceHealthSnapshots({
        locale,
        connected: isConnected,
        states: haStates,
        entityRegistry: haEntityRegistry,
        deviceRegistry: haDeviceRegistry,
        areas: haAreas,
        widgets,
        batteryWarningThreshold: attentionPreferences.batteryWarningThreshold,
      }), settingsRoomContext),
    [
      attentionPreferences.batteryWarningThreshold,
      locale,
      haAreas,
      haDeviceRegistry,
      haEntityRegistry,
      haStates,
      settingsRoomContext,
      isConnected,
      widgets,
    ],
  );
  const handleDownloadSupportDiagnostics = () => {
    let embedded = false;
    try {
      embedded = window.self !== window.top;
    } catch {
      embedded = true;
    }
    const report = buildSupportDiagnostics({
      appVersion: __APP_VERSION__,
      runtimeMode: security.runtimeMode,
      haStatus,
      connectionErrorPresent: Boolean(haError),
      identityAuthenticated: security.identityStatus === 'authenticated',
      isOwner: security.user?.isOwner,
      isAdmin: security.user?.isAdmin,
      embedded,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        pixelRatio: window.devicePixelRatio,
      },
      states: haStates,
      entityRegistry: haEntityRegistry,
      deviceRegistry: haDeviceRegistry,
      areaCount: haAreas.length,
      sections,
      widgets,
      deviceHealth: deviceHealthSnapshots,
    });
    const blob = new Blob([serializeSupportDiagnostics(report)], {
      type: 'application/json',
    });
    const objectUrl = URL.createObjectURL(blob);
    const revokeObjectUrl = URL.revokeObjectURL.bind(URL);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = createSupportDiagnosticsFilename(report.generatedAt);
    anchor.click();
    window.setTimeout(() => revokeObjectUrl(objectUrl), 0);
  };
  const canConfigureDashboard = security.can('edit_dashboard');

  const isProfilePath = isProfileSettingsRoute(settingsPath);

  const appearanceLabel =
    appearanceMode === 'light'
      ? t('settings.device.themeLight')
      : appearanceMode === 'dark'
        ? t('settings.device.themeDark')
        : t('settings.here.look.auto');
  // Which page is open, by its address: the same page keeps its place when its title changes (another language).
  const subPageKey = isProfilePath
    ? '/settings/profile'
    : settingsPath.startsWith('/settings/devices') || settingsPath === '/settings/entities'
    ? '/settings/devices'
    : settingsPath === '/settings/data/history'
      ? '/settings/dashboard'
      : settingsPath.startsWith('/settings/access')
        ? '/settings/access'
        : settingsPath;
  const functionsLabel = (() => {
    const ready = houseFunctions.ready.length;
    const missing = houseFunctions.toSetUp.length;
    if (!ready && !missing) return undefined;
    if (!missing) return t(ready === 1 ? 'settings.functions.readyOne' : 'settings.functions.readyMany', { count: ready });
    const toSetUp = t('settings.functions.missing', { count: missing });
    return ready ? `${t(ready === 1 ? 'settings.functions.readyOne' : 'settings.functions.readyMany', { count: ready })}, ${toSetUp}` : toSetUp;
  })();
  // The list of Settings stays under every page of it: covered on a phone, beside the page on a wide screen.
  const withSub = (page: React.ReactElement | null) => (
    <PageFrame className="settings-page text-[color:var(--ui-text-primary)]" subPage={page ? React.cloneElement(page, { key: subPageKey }) : null}>
      <SettingsLanding
        account={account}
        connectionLabel={haStatusLabel(haStatus, t)}
        floorCount={new Set(haAreas.map((area) => area.floor_id).filter(Boolean)).size}
        roomCount={haAreas.length}
        personCount={selectHouseholdPeople(houseMembers).length}
        deviceCount={haDeviceRegistry.length}
        updateCount={availableUpdates.length}
        version={__APP_VERSION__}
        appearanceLabel={appearanceLabel}
        languageLabel={t(`language.name.${locale}` as TranslationKey)}
        domusAlert={access.can('system.manage') && (domusView.available || domusView.needsRestart || domusView.needsReload)
          ? t('settings.ha.sys.domusAlert')
          : undefined}
        attentionLabel={attentionPreferences.enabled
          ? t('settings.attention.activeCategories', { count: Object.values(attentionPreferences.categories).filter(Boolean).length })
          : t('settings.attention.disabled')}
        functionsLabel={functionsLabel}
        canOpen={(route) => canOpenRoute(route, access.can)}
        onNavigate={navigateTo}
        onSignOut={onSignOut}
      />
    </PageFrame>
  );

  if (settingsPath === '/support') {
    return withSub(
      <SettingsDetailShell
        title={t('settings.support.title')}
        subtitle={t('settings.here.support.detail')}
        onBack={() => navigateTo('/settings')}
      >
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader />}>
          <SettingsSupportPage onDownloadDiagnostics={handleDownloadSupportDiagnostics} />
        </LazyLoadBoundary>
      </SettingsDetailShell>
    );
  }

  // `/settings/home` is the old address of this page; `/settings/device` leads to its last group.
  if (isOverviewPath) {
    return withSub(null);
  }

  // The Profile and Piani e stanze come from MainBoard; the Profile never falls back to another page.
  if (isProfilePath) {
    return profilePage ? withSub(profilePage) : null;
  }
  if (settingsPath === '/settings/floors' && floorsPage) {
    return withSub(floorsPage);
  }

  if (settingsPath === '/settings/functions') {
    return withSub(
      <SettingsDetailShell title={t('casa.all.title')} subtitle={t('settings.functions.detail')} onBack={() => navigateTo('/settings')}>
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader />}>
          <SettingsFunctionsPage functions={houseFunctions} connected={isConnected} onNavigate={navigateTo} />
        </LazyLoadBoundary>
      </SettingsDetailShell>
    );
  }

  // Usare come pannello: one page for Kiosk, Screensaver and Alimentazione e ricarica.
  if (settingsPath === DEVICE_PANEL_ROUTE) {
    return withSub(
      <SettingsDetailShell
        title={t('settings.overview.panel')}
        subtitle={t('settings.overview.panelDetail')}
        onBack={() => navigateTo('/settings')}
      >
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader />}>
          <SettingsPanelPage
            startRoutes={kioskStartRoutes}
            showPower={access.can('device_power.manage')}
            callApi={onCallApi}
            connected={isConnected}
            powerSupported={devicePowerSupported}
            canManagePower={access.can('device_power.manage')}
            haStates={haStates}
          />
        </LazyLoadBoundary>
      </SettingsDetailShell>
    );
  }

  // Informazioni holds what was /settings/advanced.
  if (settingsPath === '/settings/about') {
    return withSub(
      <SettingsDetailShell
        title={t('settings.overview.about')}
        subtitle={t('settings.here.about.detail')}
        onBack={() => navigateTo('/settings')}
      >
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader />}>
          <SettingsAboutPage
            domus={domusView}
            running={runningVersionOf(typeof window === 'undefined' ? undefined : window.location.search)}
            canOpenUpdates={canOpenRoute('/settings/system', access.can)}
            entityCount={Object.keys(haStates).length}
            showAdvanced={access.can('developer.use')}
            developerMode={developerMode}
            onDeveloperModeChange={onDeveloperModeChange}
            showCardSizing={developerMode && security.can('developer_mode')}
            cardSizingEngine={cardSizingEngine}
            onCardSizingEngineChange={onCardSizingEngineChange}
            debugSummary={t('settings.system.debugSummary', { entities: Object.keys(haStates).length, sensors: systemSensors.length })}
            onNavigate={navigateTo}
          />
        </LazyLoadBoundary>
      </SettingsDetailShell>
    );
  }
  if (settingsPath === DEVICE_APPEARANCE_ROUTE) {
    return withSub(
      <SettingsDetailShell
        title={t('settings.device.appearance')}
        subtitle={t('settings.here.onlyHere')}
        onBack={() => navigateTo('/settings')}
      >
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader />}>
          <SettingsAppearancePage
            appearanceMode={appearanceMode}
            onAppearanceModeChange={onAppearanceModeChange}
            background={background}
            onBackgroundChange={onBackgroundChange}
          />
        </LazyLoadBoundary>
      </SettingsDetailShell>
    );
  }

  if (settingsPath === DEVICE_NAVIGATION_ROUTE) {
    return withSub(
      <SettingsDetailShell
        title={t('settings.device.navigation')}
        subtitle={t('navbar.detail')}
        onBack={() => navigateTo('/settings')}
      >
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader />}>
          <NavigationBarSettingsPage />
        </LazyLoadBoundary>
      </SettingsDetailShell>
    );
  }

  if (settingsPath === DEVICE_LANGUAGE_ROUTE) {
    return withSub(
      <SettingsDetailShell
        title={t('language.page.title')}
        subtitle={t('settings.here.onlyHere')}
        onBack={() => navigateTo('/settings')}
      >
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader />}>
          <SettingsLanguagePage />
        </LazyLoadBoundary>
      </SettingsDetailShell>
    );
  }

  if (settingsPath === '/settings/climate' && isComingSoon('climate')) {
    // Clima is "In arrivo" (navigation/comingSoon.ts): its configuration stays in the code, never shown.
    const ClimateIcon = functionLookOf('climate').icon;
    return (
      <SettingsFullPage
        title={t('settings.climate.title')}
        subtitle={t('settings.climate.soon.state')}
        onBack={() => navigateTo('/settings')}
      >
        <GlassInvite
          title={t('settings.climate.soon.inviteTitle')}
          text={t('settings.climate.soon.inviteText')}
          marks={[{ key: 'climate', icon: <ClimateIcon size={24} strokeWidth={2.2} />, tone: 'climate' }]}
          trailing={<GlassStatusBadge label={t('settings.climate.soon.badge')} meaning="off" />}
        />
      </SettingsFullPage>
    );
  }

  if (settingsPath === '/settings/climate') {
    // The page of the function (docs/design/app/clima.html): its settings open from its gear.
    return (
      <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader fn="climate" />}>
        <ClimatePage
          callApi={onCallApi}
          connected={isConnected}
          states={haStates}
          registry={haEntityRegistry}
          devices={haDeviceRegistry}
          areas={haAreas}
          canManage={access.can('climate.manage')}
          canControl={access.can('climate.control')}
          onNavigate={(path, options) => onNavigate?.(path, options)}
        />
      </LazyLoadBoundary>
    );
  }

  // Dispositivi ed entità: one page; /settings/entities is its second list, /settings/devices/:id opens a device.
  if (settingsPath === '/settings/devices' || settingsPath === '/settings/entities' || settingsPath.startsWith('/settings/devices/')) {
    let openDeviceId: string | null = null;
    if (settingsPath.startsWith('/settings/devices/')) {
      const encoded = settingsPath.slice('/settings/devices/'.length);
      try {
        openDeviceId = decodeURIComponent(encoded);
      } catch {
        openDeviceId = encoded;
      }
    }
    return withSub(
      <SettingsDetailShell
        title={t('settings.overview.devices')}
        subtitle={t('settings.ha.dev.detail')}
        onBack={() => navigateTo('/settings')}
      >
        <SettingsDevicesPage
          view={settingsPath === '/settings/entities' ? 'entities' : 'devices'}
          deviceId={openDeviceId}
          onNavigate={navigateTo}
          connected={isConnected}
          haStates={haStates}
          entityRegistry={haEntityRegistry}
          deviceRegistry={haDeviceRegistry}
          areas={haAreas}
          houseContext={settingsRoomContext}
          widgets={widgets}
          batteryWarningThreshold={attentionPreferences.batteryWarningThreshold}
          loadStateTranslations={loadStateTranslations}
          developerMode={developerMode && security.can('developer_mode')}
        />
      </SettingsDetailShell>
    );
  }

  // The old address of the saved versions (Dati e backup › Versioni) opens the page Dashboard, where they are now.
  if (settingsPath === '/settings/dashboard' || settingsPath === '/settings/data/history') {
    const canSeeVersions =
      security.can('edit_dashboard') && Boolean(onRefreshLayoutRevisions) && Boolean(onRestoreLayoutRevision);
    return withSub(
      <SettingsDetailShell
        title={t('settings.dashboard.title')}
        subtitle={t('settings.house.dashboard.detail')}
        onBack={() => navigateTo('/settings')}
      >
        {/* impostazioni.html "dashboard": the layout to read, the way to the Dashboard, the saved versions. */}
        <div className="flex flex-col gap-[22px]">
          <GlassList caption={t('settings.dashboard.group.layout')} ariaLabel={t('settings.dashboard.group.layout')}>
            <GlassListRow title={t('settings.dashboard.sections')} icon={<Layers3 size={17} />} iconShape="square" tone="accent" value={String(sections.length)} />
            <GlassListRow title={t('settings.dashboard.cards')} icon={<LayoutDashboard size={17} />} iconShape="square" tone="accent" value={String(widgets.length)} />
            <GlassListRow
              title={t('settings.house.dashboard.format')}
              note={t('settings.house.dashboard.formatNote')}
              icon={<MonitorSmartphone size={17} />}
              iconShape="square"
              value={layoutFormatLabel(currentLayoutId, t)}
            />
          </GlassList>
          <GlassList ariaLabel={t('settings.house.dashboard.open')} footer={t('settings.dashboard.customizeHint')}>
            <GlassListRow command title={t('settings.house.dashboard.open')} onPress={() => navigateTo('/home')} />
          </GlassList>
          {layoutUpgrade && access.can('system.manage') ? (
            <GlassList
              caption={t('settings.dashboard.group.advanced')}
              ariaLabel={t('settings.dashboard.group.advanced')}
              footer={t('settings.dashboard.advancedHint')}
            >
              <GlassListRow
                title={t('settings.dashboard.arrangement')}
                note={t('settings.dashboard.arrangementNote')}
                icon={<LayoutGrid size={17} />}
                iconShape="square"
                tone="accent"
                {...(layoutUpgrade.arrangement === 'on'
                  ? { value: t('settings.dashboard.inUse') }
                  : { action: { label: t('settings.dashboard.turnOn'), ariaLabel: t('home.ge2.activationTitle'), onPress: () => layoutUpgrade.onStart('arrangement') } })}
              />
              {layoutUpgrade.sizes !== 'unavailable' ? (
                <GlassListRow
                  title={t('settings.dashboard.sizes')}
                  note={t('settings.dashboard.sizesNote')}
                  icon={<Ruler size={17} />}
                  iconShape="square"
                  tone="accent"
                  {...(layoutUpgrade.sizes === 'on'
                    ? { value: t('settings.dashboard.inUse') }
                    : { action: { label: t('settings.dashboard.tryIt'), ariaLabel: t('home.ge2.conversionTitle'), onPress: () => layoutUpgrade.onStart('sizes') } })}
                />
              ) : null}
            </GlassList>
          ) : null}
          {canSeeVersions ? (
            <SettingsLayoutVersionsSection
              revisions={layoutRevisions}
              status={layoutRevisionHistoryStatus}
              houseMembers={houseMembers}
              onRefresh={onRefreshLayoutRevisions!}
              onRestore={onRestoreLayoutRevision!}
            />
          ) : null}
        </div>
        {/* Ripristino e condivisione moved to Dati e backup in phase 3. */}
      </SettingsDetailShell>
    );
  }

  if (settingsPath === '/settings/attention') {
    return withSub(
      <SettingsDetailShell
        title={t('settings.overview.alerts')}
        subtitle={t('settings.house.attention.detail')}
        onBack={() => navigateTo('/settings')}
      >
        {!access.can('profile.manage') ? (
          <GlassList ariaLabel={t('settings.attention.title')}>
            <GlassListRow title={t('settings.accessUnavailable')} note={t('settings.attention.denied')} icon={<LockKeyhole size={17} />} iconShape="square" muted />
          </GlassList>
        ) : (
          <SettingsHouseAttentionPage
            preferences={attentionPreferences}
            runtimeMode={security.runtimeMode}
            status={attentionStatus}
            error={attentionError}
            onRetry={reloadAttentionPreferences}
            legacyAvailable={attentionLegacyAvailable}
            onImportLegacy={importAttentionLegacy}
            onChange={setAttentionPreferences}
            onReset={resetAttentionPreferences}
            suppressedCount={attentionSuppressions.length}
            onClearSuppressions={clearAttentionSuppressions}
            phones={avvisiPhones.phones}
            onOpenPhones={() => navigateTo(`${PROFILE_ROUTE}/devices`)}
            test={avvisiPhones.test}
            onTest={() => void avvisiPhones.sendTest()}
            alarmPhone={avvisiPhones.alarmPhone}
            onOpenAlarmPhone={security.user?.isAdmin ? () => navigateTo('/security/settings') : undefined}
          />
        )}
      </SettingsDetailShell>
    );
  }

  const houseAccessView = resolveHouseAccessView(settingsPath);
  if (
    houseAccessView ||
    settingsPath === '/settings/connections' ||
    settingsPath === '/settings/data'
  ) {
    // People and access: its route already asked for people.view, and Roles and permissions for access.manage.
    const canOpenManagedPage =
      settingsPath === '/settings/connections' ||
      houseAccessView !== null ||
      (settingsPath === '/settings/data' &&
        (security.can('download_backup') ||
          security.can('restore_backup') ||
          security.can('reset_dashboard')));
    const managedPage =
      // Persone e accessi: one page; Members, Roles and Guests were its old addresses.
      houseAccessView && houseAccessView !== 'share'
        ? {
            title: t('settings.access.title'),
            subtitle: t('settings.house.access.detail'),
          }
        : houseAccessView === 'share'
        ? {
            title: t('settings.access.sharingTitle'),
            subtitle: t('settings.access.sharingDescription'),
          }
        : settingsPath === '/settings/connections'
          ? {
              title: t('settings.overview.connection'),
              subtitle: t('settings.ha.conn.detail'),
            }
          : {
              title: t('settings.data.title'),
              subtitle: t('settings.ha.data.detail'),
            };
    return withSub(
      <SettingsDetailShell
        title={managedPage.title}
        subtitle={managedPage.subtitle}
        {...(houseAccessView === 'share'
          ? { onBack: () => navigateTo('/settings/dashboard') }
          : { onBack: () => navigateTo('/settings') })}
      >
        {!canOpenManagedPage ? (
          <section className="dashboard-content-surface rounded-[1.5rem] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <LockKeyhole size={20} className="mt-0.5 shrink-0 text-[color:var(--ui-text-secondary)]" />
              <div>
                <h2 className="font-semibold">{t('settings.accessUnavailable')}</h2>
                <p className="mt-1 text-sm leading-6 text-[color:var(--ui-text-secondary)]">
                  {t('settings.managed.denied')}
                </p>
              </div>
            </div>
          </section>
        ) : managedSectionContent ? (
          settingsPath === '/settings/data' ? (
            // Dati e backup: the backup of Home Assistant stands between the groups of the section (settingsDataSlot).
            <SettingsDataSlotProvider
              value={{
                openShare: new URLSearchParams(navigationRoute?.split('?')[1] ?? '').get('share') === '1',
                haBackup: (
                  <GlassList caption={t('settings.ha.data.haBackup')} ariaLabel={t('settings.ha.data.haBackup')} footer={actionFeedback ? <span role="status">{actionFeedback}</span> : t('settings.ha.data.lastBackupNote')}>
                    <GlassListRow
                      title={t('settings.ha.data.lastBackup')}
                      note={[lastBackupLabel ?? t('settings.system.noBackupDetected'), backupSizeLabel].filter(Boolean).join(' · ')}
                      icon={<History size={17} />}
                      iconShape="square"
                    />
                    <GlassListRow
                      command
                      title={t('settings.ha.data.backupNow')}
                      value={isActionBusy ? <GlassLoader size="sm" /> : undefined}
                      disabled={!isConnected || isActionBusy}
                      onPress={handleForceBackup}
                    />
                  </GlassList>
                ),
              }}
            >
              {managedSectionContent}
            </SettingsDataSlotProvider>
          ) : managedSectionContent
        ) : (
          <section className="dashboard-content-surface rounded-[1.5rem] p-5 text-sm text-[color:var(--ui-text-secondary)] sm:p-6">
            {t('settings.managed.unavailable')}
          </section>
        )}
      </SettingsDetailShell>
    );
  }

  // The Supervisor: from get_config (components), or, when it does not answer, from its update entity.
  const supervisorRuns = haSupervisor ?? Boolean(haStates['update.home_assistant_supervisor_update']);

  return withSub(
    <SettingsDetailShell
      title={t('settings.overview.updates')}
      subtitle={t('settings.ha.sys.detail')}
      onBack={() => navigateTo('/settings')}
    >
      <SettingsSystemPage
        connected={isConnected}
        updates={updateEntities}
        domus={domusView}
        health={{
          processor: cpuValue !== null ? {
            value: `${Math.round(cpuValue)}%`,
            trend: processorUseHistory.length >= 2 ? (
              <LazyLoadErrorBoundary failure={null}>
                <React.Suspense fallback={null}>
                  <MiniSparkline id="settings-cpu-trend" data={processorUseHistory} />
                </React.Suspense>
              </LazyLoadErrorBoundary>
            ) : undefined,
          } : undefined,
          memory: ramPercent !== null ? { value: `${Math.round(ramPercent)}%`, note: ramMemHint } : undefined,
          disk: diskPercent !== null ? { value: `${Math.round(diskPercent)}%`, note: diskHint } : undefined,
          temperature: tempValue !== null ? `${Math.round(tempValue)}°` : undefined,
          ip: ipAddress && ipLabel !== '—' ? ipLabel : undefined,
          uptime: bootTimeMs !== null ? { value: uptimeLabel, note: uptimeSince } : undefined,
          latency: latencyValue !== null ? `${Math.round(latencyValue)} ${latency?.entity.unit || 'ms'}` : undefined,
        }}
        canInstall={access.can('system.manage')}
        canRestart={security.can('restart_home_assistant')}
        supervisor={supervisorRuns}
        onInstall={(entityId, backup) => onCallService('update', 'install', { entity_id: entityId, ...(backup ? { backup: true } : {}) })}
        onSkip={(entityId) => onCallService('update', 'skip', { entity_id: entityId })}
        onClearSkipped={(entityId) => onCallService('update', 'clear_skipped', { entity_id: entityId })}
        onRefreshSensors={systemEntityIds.length ? () => onCallService('homeassistant', 'update_entity', { entity_id: systemEntityIds }) : undefined}
        onPower={(action) => (action === 'restartHa'
          ? onCallService('homeassistant', 'restart', {})
          : onCallService('hassio', action === 'restartHost' ? 'host_reboot' : 'host_shutdown', {}))}
        onReload={() => window.location.reload()}
        selfUpdate={Boolean(onCallApi) && domusView.viaHacs && !domusView.needsRestart && !domusView.needsReload}
      />
    </SettingsDetailShell>
  );
}
