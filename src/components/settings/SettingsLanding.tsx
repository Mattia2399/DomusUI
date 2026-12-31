import { useState } from 'react';
import {
  BellRing,
  ChevronRight,
  CircleHelp,
  Database,
  DownloadCloud,
  Info,
  Languages,
  Layers3,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  MonitorSmartphone,
  Palette,
  PanelBottom,
  Router,
  UserRoundCog,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { SETTINGS_ENTRIES, type SettingsEntryId } from './settingsScopes';
import { GlassList } from '../ui/GlassList';
import { GlassListRow, type GlassListTone } from '../ui/GlassListRow';
import { PageHeader } from '../ui/PageHeader';
import { SignOutListAction } from './SignOutListAction';

type LandingRow = {
  id: string;
  route: string;
  title: string;
  note?: string;
  value?: string;
  icon: LucideIcon;
  tone: GlassListTone;
  /** A dot at the right: something to do there (a Domus update). */
  dot?: string;
};

export type SettingsLandingProps = {
  account?: { name?: string; avatarUrl?: string };
  connectionLabel: string;
  floorCount: number;
  roomCount: number;
  personCount: number;
  deviceCount: number;
  updateCount: number;
  version: string;
  appearanceLabel: string;
  languageLabel: string;
  attentionLabel: string;
  /** "2 configurate, 3 da configurare"; without it the functions are still being read. */
  functionsLabel?: string;
  /** Domus has something to do (install, restart, reload): a dot on Aggiornamenti e diagnostica. */
  domusAlert?: string;
  canOpen: (route: string) => boolean;
  onNavigate: (route: string) => void;
  onSignOut?: () => void;
};

/** The destinations of impostazioni.html and Funzioni (impostazioni-funzioni.html); older detail routes remain addressable. */
export function SettingsLanding({ account, connectionLabel, floorCount, roomCount, personCount, deviceCount, updateCount, version, appearanceLabel, languageLabel, attentionLabel, functionsLabel, domusAlert, canOpen, onNavigate, onSignOut }: SettingsLandingProps) {
  const { t } = useI18n();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const accountName = account?.name?.trim() || t('profile.fallback.name');
  const initials = accountName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'U';
  const floorsLabel = t(floorCount === 1 ? 'settings.overview.floorOne' : 'settings.overview.floorMany', { count: floorCount });
  const roomsLabel = t(roomCount === 1 ? 'settings.overview.roomOne' : 'settings.overview.roomMany', { count: roomCount });
  const fromEntry = (id: SettingsEntryId, icon: LucideIcon, tone: GlassListTone, overrides: Partial<Pick<LandingRow, 'title' | 'note' | 'value' | 'dot'>> = {}): LandingRow => {
    const entry = SETTINGS_ENTRIES.find((candidate) => candidate.id === id);
    if (!entry) throw new Error(`Missing Settings entry: ${id}`);
    return { id, route: entry.route, title: t(entry.titleKey), note: t(entry.descriptionKey), icon, tone, ...overrides };
  };
  const groups: { id: string; caption: string; footer?: string; rows: LandingRow[] }[] = [
    {
      id: 'house', caption: t('settings.overview.house'), rows: [
        { id: 'functions', route: '/settings/functions', title: t('casa.all.title'), note: functionsLabel ?? t('settings.functions.detail'), icon: LayoutGrid, tone: 'casa' },
        fromEntry('floors', Layers3, 'app', { note: roomCount > 0 ? floorCount > 0
          ? `${floorsLabel} · ${roomsLabel}`
          : roomsLabel : t('settings.overview.floorsEmpty') }),
        fromEntry('access', UserRoundCog, 'casa', { note: personCount > 0 ? t(personCount === 1 ? 'settings.overview.personOne' : 'settings.overview.personMany', { count: personCount }) : t('settings.overview.peopleEmpty') }),
        fromEntry('dashboard', LayoutDashboard, 'warning', { note: t('settings.overview.dashboardDetail') }),
        fromEntry('attention', BellRing, 'danger', { title: t('settings.overview.alerts'), note: attentionLabel }),
      ],
    },
    {
      id: 'system', caption: t('settings.overview.system'), rows: [
        fromEntry('connection', Link2, 'waste', { title: t('settings.overview.connection'), note: connectionLabel }),
        fromEntry('devices', Router, 'tool', { title: t('settings.overview.devices'), note: t('settings.overview.deviceCount', { count: deviceCount }) }),
        fromEntry('system', DownloadCloud, 'app', { dot: domusAlert, title: t('settings.overview.updates'), note: updateCount > 0 ? t(updateCount === 1 ? 'settings.overview.updateOne' : 'settings.overview.updateMany', { count: updateCount }) : t('settings.overview.updatesEmpty') }),
        fromEntry('data', Database, 'casa', { note: t('settings.overview.dataDetail') }),
      ],
    },
    {
      id: 'device', caption: t('settings.overview.device'), footer: t('settings.overview.deviceNote'), rows: [
        fromEntry('appearance', Palette, 'warning', { note: appearanceLabel }),
        fromEntry('language', Languages, 'app', { note: languageLabel }),
        fromEntry('navigation', PanelBottom, 'casa'),
        { id: 'panel', route: '/settings/device/panel', title: t('settings.overview.panel'), note: t('settings.overview.panelDetail'), icon: MonitorSmartphone, tone: 'waste' },
      ],
    },
    {
      id: 'support', caption: t('settings.overview.support'), rows: [
        { id: 'support', route: '/support', title: t('settings.support.title'), icon: CircleHelp, tone: 'danger' },
        { id: 'about', route: '/settings/about', title: t('settings.overview.about'), note: t('settings.overview.versionDetail', { version }), icon: Info, tone: 'tool' },
      ],
    },
  ];

  return (
    <main className="page-wrap is-narrow">
        <PageHeader title={t('settings.title')} />
        <section aria-label={t('profile.title')}>
          <button
            type="button"
            disabled={!canOpen('/settings/profile')}
            onClick={() => onNavigate('/settings/profile')}
            className="page-glass flex min-h-[5.5rem] w-full items-center gap-4 rounded-3xl px-4 py-3 text-left transition-colors hover:bg-[color:var(--ui-fill-tertiary)] focus-visible:outline-2 focus-visible:outline-[color:var(--ui-focus-ring)] disabled:opacity-60"
          >
            <span className="flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[color:var(--ui-accent)] text-xl font-bold text-[color:var(--ui-accent-contrast)]">
              {account?.avatarUrl && !avatarFailed ? <img src={account.avatarUrl} alt="" className="h-full w-full object-cover" onError={() => setAvatarFailed(true)} /> : initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-lg font-semibold">{accountName}</span>
              <span className="block text-sm text-[color:var(--ui-text-secondary)]">{t('settings.overview.accountDetail')}</span>
            </span>
            {canOpen('/settings/profile') ? <ChevronRight size={18} className="shrink-0 text-[color:var(--ui-text-secondary)]" aria-hidden="true" /> : null}
          </button>
        </section>
        {groups.map((group) => {
          const visible = group.rows.filter((row) => canOpen(row.route));
          if (visible.length === 0) return null;
          return (
            <GlassList key={group.id} caption={group.caption} ariaLabel={group.caption} footer={group.footer}>
              {visible.map((row) => {
                const Icon = row.icon;
                return (
                  <GlassListRow
                    key={row.id}
                    title={row.title}
                    note={row.note}
                    value={row.value}
                    icon={<Icon size={17} />}
                    iconShape="square"
                    tone={row.tone}
                    trailing={row.dot ? <span className="glass-list-row-dot" role="img" aria-label={row.dot} /> : undefined}
                    opens
                    onPress={() => onNavigate(row.route)}
                  />
                );
              })}
            </GlassList>
          );
        })}
        {onSignOut && !canOpen('/settings/profile') ? <SignOutListAction onSignOut={onSignOut} /> : null}
    </main>
  );
}

export default SettingsLanding;
