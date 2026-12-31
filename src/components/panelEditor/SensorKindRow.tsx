import React from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { sensorKindWord, useSensorKindWords, type SensorKindWordKey } from '../../i18n/sensorKindTranslations';
import { saveSensorKind, useChosenSensorKind } from '../devices/cards/sensorKindStore';
import { SENSOR_ALERT_THRESHOLDS as T } from '../devices/model/sensorFamily';
import { automaticSensorKind, sensorKindsOf, type SensorKind, type SensorKindInput } from '../devices/model/sensorKind';
import { TEMPERATURE_KIND_SPECS, type TemperatureKind } from '../devices/model/temperatureKind';
import { usePanelServices } from '../devices/panels/panelServicesContext';
import { FoldRow } from '../editor/FoldRow';
import { GlassChoiceRows } from '../ui/GlassListRow';

type Note = [SensorKindWordKey, (number | null)?, (number | null)?];

/** What a type means, with the limits the card really uses. */
function noteOf(family: SensorKindInput['family'], kind: SensorKind): Note | null {
  if (kind === 'other') return ['noteOther'];
  switch (family) {
    case 'temperature': {
      if (kind === 'room') return ['noteBetween', T.temperature.cold, T.temperature.hot];
      const { cold, hot } = TEMPERATURE_KIND_SPECS[kind as Exclude<TemperatureKind, 'room'>];
      return [kind === 'freezer' ? 'noteBelow' : kind === 'outdoor' ? 'noteOutside' : 'noteBetween', cold, hot];
    }
    case 'energy':
      return [kind === 'house' ? 'noteHouse' : kind === 'solar' ? 'noteSolar' : 'noteAppliance'];
    case 'humidity':
      return kind === 'outdoor' ? ['noteSilent']
        : kind === 'soil' ? ['noteSoil', T.humidity.soilDry]
          : kind === 'bath' ? ['noteAbove', null, T.humidity.bathHumid] : ['noteBetween', T.humidity.dry, T.humidity.humid];
    case 'water':
      return [kind === 'irrigation' ? 'noteIrrigation' : 'noteHouseWater'];
    case 'battery':
      return kind === 'store' ? ['noteStore'] : [kind === 'phone' ? 'notePhone' : 'noteDevice', T.battery.low];
    case 'weather':
      return ['noteAbove', null, T.weather.windStrong];
    default:
      return null;
  }
}

/* What the sensor measures: Domus says it from the name, and here it can be changed, once for every card. */
export function SensorKindRow({ sensor, open, onToggle }: { sensor: SensorKindInput; open: boolean; onToggle: () => void }) {
  const words = useSensorKindWords();
  const { locale } = useI18n();
  const services = usePanelServices();
  const kinds = sensorKindsOf(sensor);
  const saved = useChosenSensorKind(kinds.length > 0 ? sensor.entityId : null);
  const [saving, setSaving] = React.useState<'idle' | 'saving' | 'error'>('idle');
  React.useEffect(() => setSaving('idle'), [sensor.entityId]);
  const automatic = automaticSensorKind(sensor);
  if (!automatic) return null;
  const chosen = saved && kinds.includes(saved) ? saved : null;
  const nameOf = (kind: SensorKind) => words(sensorKindWord(kind, sensor.family));
  const limit = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '';
    const degrees = sensor.family === 'temperature';
    const shown = degrees && sensor.unit?.includes('F') ? Math.round((value * 9) / 5 + 32) : value;
    return `${new Intl.NumberFormat(locale).format(shown).replace(/^-/, '−')}${degrees ? '°' : sensor.family === 'weather' ? ' km/h' : '%'}`;
  };
  const noteText = (kind: SensorKind) => {
    const note = noteOf(sensor.family, kind);
    return note ? words(note[0], { a: limit(note[1]), b: limit(note[2]) }) : undefined;
  };
  const { reason } = automatic;
  const why = words(reason.by === 'name' ? 'whyName' : reason.by === 'ha' ? 'whyHa' : reason.by === 'value' ? 'whyValue' : 'whyUsual', {
    kind: nameOf(automatic.kind),
    word: reason.by === 'name' ? reason.word : '',
  });
  const choose = (value: SensorKind | 'auto') => {
    if (!services) return;
    setSaving('saving');
    void saveSensorKind(services, sensor.entityId, sensor.family, value === 'auto' ? null : value).then((done) => setSaving(done ? 'idle' : 'error'));
  };
  return (
    <FoldRow className="panel-editor-kind" label={words('type')} value={chosen ? nameOf(chosen) : words('automaticValue', { kind: nameOf(automatic.kind) })} open={open} onToggle={onToggle}>
      <GlassChoiceRows<SensorKind | 'auto'>
        ariaLabel={words('type')}
        options={[{ value: 'auto' as const, label: words('automatic'), note: why }, ...kinds.map((kind) => ({ value: kind, label: nameOf(kind), note: noteText(kind) }))]}
        value={chosen ?? 'auto'}
        onChange={choose}
        disabled={!services || saving === 'saving'}
      />
      <p className={saving === 'error' ? 'panel-editor-note is-problem' : 'panel-editor-note'} role={saving === 'error' ? 'alert' : undefined}>
        {words(saving === 'error' ? 'saveError' : sensor.family === 'safety' ? 'safety' : 'everywhere')}
      </p>
    </FoldRow>
  );
}

export default SensorKindRow;
