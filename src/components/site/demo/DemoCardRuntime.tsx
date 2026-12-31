import { useMemo } from 'react';
import { I18nProvider } from '../../../i18n/I18nProvider';
import { AccessControlProvider } from '../../../security/AccessControlProvider';
import { DEMO_ACCESS } from '../../../security/accessControl';
import GridV2DeviceCard from '../../widgets/GridV2DeviceCard';
import { createVacuumStateMocks, VACUUM_MAX_COMPAT_MOCK_ENTITY_ID } from '../../widgets/vacuumMock';
import { useSiteCopy, useSiteLocale } from '../i18n/SiteLocaleProvider';
import type { DemoCardProps } from './DemoCard';
import { useDemoHome } from './DemoHomeProvider';
import { DEMO_WIDGETS, SENSOR_HISTORY } from './fixtures';
import { demoCardFormat } from './demoCardFormat';
import '../../devices/theme/tokens.css';

const noop = () => undefined;
const vacuum = createVacuumStateMocks()[VACUUM_MAX_COMPAT_MOCK_ENTITY_ID];

export default function DemoCardRuntime(props: DemoCardProps) {
  const { locale } = useSiteLocale();
  return (
    <I18nProvider forcedLocale={locale}>
      {/* The demo house has no account: its cards show every control, as before Access Control. */}
      <AccessControlProvider access={DEMO_ACCESS}>
        <RealDemoCard {...props} />
      </AccessControlProvider>
    </I18nProvider>
  );
}

/**
 * Renders the same card the Dashboard and Rooms draw (GridV2DeviceCard),
 * bound to the shared demo home. `span` and `breakpoint` describe the grid
 * cell, so the card takes the format (U, W, X × rows) of that box.
 */
function RealDemoCard({ id, span, breakpoint = 'xl', interactive = true }: DemoCardProps) {
  const { entities, actions } = useDemoHome();
  const title = useSiteCopy().demo.titles[id];
  const base = DEMO_WIDGETS[id];
  // The public site never talks to a home: only the mock cards of the demo house.
  if (base.dataSource !== 'mock') throw new Error('The presentation accepts mock cards only.');
  const w = span?.w ?? base.layout.w;
  const h = span?.h ?? base.layout.h;
  const format = demoCardFormat({ w, h }, breakpoint);

  // Stable identity per span: the card is memoised on the widget object.
  const widget = useMemo(() => ({ ...base, title, layout: { ...base.layout, w, h } }), [base, title, w, h]);

  return (
    <div className="dashboard-theme-dark h-full w-full">
      <GridV2DeviceCard
        widget={widget}
        format={format}
        isEditMode={false}
        isSelected={false}
        controlsEnabled={interactive}
        liveEntity={id === 'vacuum' ? { ...vacuum, ...entities[id] } : entities[id]}
        sensorHistory={id === 'sensor' ? SENSOR_HISTORY : undefined}
        onClick={noop}
        onToggleOnly={id === 'light' ? actions.toggleLamp : actions.toggleSwitch}
        onLightBrightnessChange={(_, value) => actions.setLampBrightness(value)}
        onLightColorChange={(_, hs) => actions.setLampHs(hs)}
        onClimatePowerToggle={actions.toggleClimate}
        onClimateTargetTempChange={(_, value) => actions.setClimateTarget(value)}
        onClimateModeChange={(_, mode) => actions.setClimateMode(mode)}
        onClimateFanModeChange={(_, mode) => actions.setClimateFanMode(mode)}
        onAlarmDisarm={() => actions.setAlarm('disarmed')}
        onAlarmArm={(_, mode) => actions.setAlarm(mode === 'custom_bypass' ? 'armed_home' : `armed_${mode}`)}
        onLockToggle={() => { actions.toggleLock(); return true; }}
        onLockOpen={noop}
        onMediaToggle={actions.toggleMedia}
        onMediaSeek={(_, position) => actions.seekMedia(position)}
        onMediaNext={noop}
        onMediaPrevious={noop}
        onCoverOpen={() => actions.setCoverPosition(100)}
        onCoverClose={() => actions.setCoverPosition(0)}
        onCoverStop={noop}
        onCoverPositionChange={(_, position) => actions.setCoverPosition(position)}
        onVacuumStartPause={noop}
        onVacuumReturnToBase={noop}
      />
    </div>
  );
}
