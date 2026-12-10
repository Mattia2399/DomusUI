import { useState } from 'react';
import { FunctionResetSection } from '../../components/functionReset/FunctionResetSection';
import { Camera, CircleDot, KeyRound, PersonStanding, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { MockEntityStateMap } from '../../types/ha';
import {
  readSecurityCenterAlarm,
  readSecurityCenterSelection,
  SECURITY_CENTER_STORAGE_KEYS,
  securityAlarmCandidates,
  securityCameraCandidates,
  securitySensorCandidates,
  writeSecurityCenterAlarm,
  writeSecurityCenterSelection,
} from '../../services/securityCenterSelection';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow } from '../../components/ui/GlassListRow';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassSegmented } from '../../components/ui/GlassSegmented';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { WindowIcon } from '../../components/ui/glassIcons';
import { SecurityNotificationSettings } from './SecurityNotificationSettings';
import { sensorsOf, sensorStateKey } from './securityPageModel';
import type { SecurityNotificationCallApi } from '../../services/securityNotificationsClient';

const nameOf = (states: MockEntityStateMap, entityId: string) => {
  const name = states[entityId]?.rawAttributes?.friendly_name;
  return typeof name === 'string' && name.trim() ? name.trim() : entityId.split('.')[1] ?? entityId;
};

/** A choice saved as "every one" (null) becomes the list of all of them, to take one out. */
function toggled(picked: string[] | null, all: readonly string[], entityId: string): string[] {
  const current = picked ?? [...all];
  return current.includes(entityId) ? current.filter((id) => id !== entityId) : [...current, entityId];
}

type SensorGroup = 'openings' | 'motion' | 'hazards' | 'other';
const SENSOR_GROUPS: readonly SensorGroup[] = ['openings', 'motion', 'hazards', 'other'];
const SENSOR_PAGE_SIZE = 25;

function sensorGroupOf(states: MockEntityStateMap, entityId: string): SensorGroup {
  const deviceClass = `${states[entityId]?.rawAttributes?.device_class ?? ''}`.toLowerCase();
  if (['door', 'window', 'opening', 'garage_door', 'lock'].includes(deviceClass)) return 'openings';
  if (['motion', 'presence', 'occupancy', 'vibration'].includes(deviceClass)) return 'motion';
  if (['smoke', 'gas', 'co', 'co2', 'heat', 'moisture', 'safety', 'problem', 'tamper'].includes(deviceClass)) return 'hazards';
  return 'other';
}

function sensorIconFor(group: SensorGroup) {
  if (group === 'openings') return <WindowIcon size={18} />;
  if (group === 'motion') return <PersonStanding size={18} />;
  if (group === 'hazards') return <ShieldAlert size={18} />;
  return <CircleDot size={18} />;
}

/**
 * The settings of Sicurezza, from the gear (only with security.manage): local visibility choices,
 * the shared Security notification preferences, and the way to codes and confirmations in Sicurezza.
 * None of these choices changes Home Assistant's alarm configuration.
 */
export function SecuritySettings({
  haStates,
  alarmId,
  onChange,
  onNavigate,
  onCallApi,
  online = false,
}: {
  haStates: MockEntityStateMap;
  /** The central in use (the chosen one, or the first). */
  alarmId: string | null;
  /** After a choice: the page reads it again. */
  onChange: () => void;
  onNavigate: (path: string) => void;
  onCallApi?: SecurityNotificationCallApi;
  online?: boolean;
}) {
  const { t, locale } = useI18n();
  const [sensorSheetOpen, setSensorSheetOpen] = useState(false);
  // After «Ricomincia da zero» or «Ripristina» the alert settings read the shared configuration again.
  const [alertsRevision, setAlertsRevision] = useState(0);
  const [sensorSearch, setSensorSearch] = useState('');
  const [sensorFilter, setSensorFilter] = useState<'selected' | 'all'>('selected');
  const [sensorLimit, setSensorLimit] = useState(SENSOR_PAGE_SIZE);
  const alarms = securityAlarmCandidates(haStates, locale);
  const sensors = securitySensorCandidates(haStates, locale);
  const cameras = securityCameraCandidates(haStates, locale);
  const pickedSensors = readSecurityCenterSelection(SECURITY_CENTER_STORAGE_KEYS.visibleSensorEntityIds);
  const pickedCameras = readSecurityCenterSelection(SECURITY_CENTER_STORAGE_KEYS.visibleCameraEntityIds);
  const shown = (picked: string[] | null, entityId: string) => picked === null || picked.includes(entityId);
  const selectedSensorCount = sensors.filter((entityId) => shown(pickedSensors, entityId)).length;
  const normalizedSearch = sensorSearch.trim().toLocaleLowerCase(locale);
  const filteredSensors = sensors.filter((entityId) =>
    (sensorFilter === 'all' || shown(pickedSensors, entityId)) &&
    (!normalizedSearch || `${nameOf(haStates, entityId)} ${entityId}`.toLocaleLowerCase(locale).includes(normalizedSearch)),
  );
  const groupedSensors = SENSOR_GROUPS.flatMap((group) => {
    const matches = filteredSensors
      .filter((entityId) => sensorGroupOf(haStates, entityId) === group)
      .sort((left, right) => Number(shown(pickedSensors, right)) - Number(shown(pickedSensors, left)) || nameOf(haStates, left).localeCompare(nameOf(haStates, right), locale));
    return matches.map((entityId) => ({ entityId, group }));
  });
  const visibleSensors = groupedSensors.slice(0, sensorLimit);
  // Under the name, what the sensor says now ("Aperta"); its entity id only when Home Assistant has no state for it.
  const sensorNotes = new Map(sensorsOf(haStates, visibleSensors.map((item) => item.entityId), locale).map((item) => [item.entityId, t(sensorStateKey(item))]));
  const sensorNote = (entityId: string) => (haStates[entityId] ? sensorNotes.get(entityId) ?? entityId : entityId);
  const chosenAlarm = alarmId ?? readSecurityCenterAlarm();

  const openSensorSheet = () => {
    setSensorSearch('');
    setSensorFilter('selected');
    setSensorLimit(SENSOR_PAGE_SIZE);
    setSensorSheetOpen(true);
  };
  const chooseSensorFilter = (filter: 'selected' | 'all') => {
    setSensorFilter(filter);
    setSensorLimit(SENSOR_PAGE_SIZE);
  };

  return (
    <>
      <GlassList caption={t('securityPage.settings.central')} ariaLabel={t('securityPage.settings.central')}>
        {alarms.length ? (
          alarms.map((entityId) => (
            <GlassListRow
              key={entityId}
              role="radio"
              title={nameOf(haStates, entityId)}
              icon={<ShieldCheck size={18} />}
              iconShape="square"
              tone="security"
              selected={entityId === chosenAlarm}
              onPress={() => {
                writeSecurityCenterAlarm(entityId);
                onChange();
              }}
            />
          ))
        ) : (
          <GlassListRow title={t('securityPage.settings.noCentral')} />
        )}
      </GlassList>

      <GlassList caption={t('securityPage.settings.sensors')} ariaLabel={t('securityPage.settings.sensors')}>
        <GlassListRow
          title={t('securityPage.settings.sensorsVisible')}
          note={t('securityPage.settings.sensorsRowHint')}
          value={t('securityPage.settings.sensorsCount', { selected: selectedSensorCount, total: sensors.length })}
          icon={<WindowIcon size={18} />}
          iconShape="square"
          tone="security"
          opens
          onPress={openSensorSheet}
        />
      </GlassList>

      <GlassSheet
        isOpen={sensorSheetOpen}
        onClose={() => setSensorSheetOpen(false)}
        title={t('securityPage.settings.sensorsVisible')}
        detail={t('securityPage.settings.sensorsCount', { selected: selectedSensorCount, total: sensors.length })}
      >
        <div className="space-y-4">
          <p className="text-sm text-[color:var(--ui-text-secondary)]">{t('securityPage.settings.sensorsVisibleHint')}</p>
          <label className="relative block">
            <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ui-text-secondary)]" />
            <span className="sr-only">{t('securityPage.settings.sensorsSearch')}</span>
            <input
              type="search"
              className="ui-input min-h-11 w-full rounded-xl py-2 pl-10 pr-3 text-sm"
              placeholder={t('securityPage.settings.sensorsSearch')}
              value={sensorSearch}
              onChange={(event) => {
                setSensorSearch(event.target.value);
                setSensorLimit(SENSOR_PAGE_SIZE);
              }}
            />
          </label>
          <GlassSegmented
            ariaLabel={t('securityPage.settings.sensorsFilter')}
            options={[
              { value: 'selected', label: t('securityPage.settings.sensorsSelected') },
              { value: 'all', label: t('securityPage.settings.sensorsAll') },
            ]}
            value={sensorFilter}
            onChange={chooseSensorFilter}
          />
          {visibleSensors.length ? SENSOR_GROUPS.map((group) => {
            const members = visibleSensors.filter((item) => item.group === group);
            return members.length ? (
              <GlassList key={group} caption={t(`securityPage.settings.sensorsGroup.${group}`)}>
                {members.map(({ entityId }) => (
                  <GlassListRow
                    key={entityId}
                    role="checkbox"
                    title={nameOf(haStates, entityId)}
                    note={sensorNote(entityId)}
                    icon={sensorIconFor(group)}
                    iconShape="square"
                    tone="security"
                    selected={shown(pickedSensors, entityId)}
                    onPress={() => {
                      writeSecurityCenterSelection(SECURITY_CENTER_STORAGE_KEYS.visibleSensorEntityIds, toggled(pickedSensors, sensors, entityId));
                      onChange();
                    }}
                  />
                ))}
              </GlassList>
            ) : null;
          }) : (
            <p className="py-4 text-center text-sm text-[color:var(--ui-text-secondary)]">
              {sensors.length === 0 ? t('securityPage.settings.none') : normalizedSearch ? t('securityPage.settings.sensorsNoMatch') : t('securityPage.settings.sensorsNoneSelected')}
            </p>
          )}
          {groupedSensors.length > sensorLimit ? (
            <GlassButton variant="text" className="w-full" onClick={() => setSensorLimit((limit) => limit + SENSOR_PAGE_SIZE)}>
              {t('securityPage.settings.sensorsMore')}
            </GlassButton>
          ) : null}
          {pickedSensors !== null && sensors.length > 0 ? (
            <GlassButton variant="text" className="w-full" onClick={() => {
              writeSecurityCenterSelection(SECURITY_CENTER_STORAGE_KEYS.visibleSensorEntityIds, null);
              onChange();
            }}>
              {t('securityPage.settings.sensorsShowAll')}
            </GlassButton>
          ) : null}
          <p className="glass-list-footer">{t('securityPage.settings.localFoot')}</p>
        </div>
      </GlassSheet>

      <GlassList caption={t('securityPage.settings.cameras')} ariaLabel={t('securityPage.settings.cameras')} footer={t('securityPage.settings.localFoot')}>
        {cameras.length ? (
          cameras.map((entityId) => (
            <GlassListRow
              key={entityId}
              role="checkbox"
              title={nameOf(haStates, entityId)}
              icon={<Camera size={18} />}
              iconShape="square"
              selected={shown(pickedCameras, entityId)}
              onPress={() => {
                writeSecurityCenterSelection(SECURITY_CENTER_STORAGE_KEYS.visibleCameraEntityIds, toggled(pickedCameras, cameras, entityId));
                onChange();
              }}
            />
          ))
        ) : (
          <GlassListRow title={t('securityPage.settings.noCameras')} icon={<Camera size={18} />} iconShape="square" muted />
        )}
      </GlassList>

      <GlassList ariaLabel={t('securityPage.settings.codes')}>
        <GlassListRow
          title={t('securityPage.settings.codes')}
          note={t('securityPage.settings.codesDetail')}
          icon={<KeyRound size={18} />}
          iconShape="square"
          tone="security"
          opens
          onPress={() => onNavigate('/security/codes')}
        />
      </GlassList>
      <SecurityNotificationSettings key={alertsRevision} callApi={onCallApi} online={online} haStates={haStates} />
      {online ? <FunctionResetSection fn="security" callApi={onCallApi} onReset={() => setAlertsRevision((value) => value + 1)} /> : null}
    </>
  );
}

export default SecuritySettings;
