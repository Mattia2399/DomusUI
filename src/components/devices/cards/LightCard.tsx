import { Lightbulb } from 'lucide-react';
import { clsx } from 'clsx';
import { useDevicesTranslations } from '../../../i18n/devicesTranslations';
import { lightHasPanel, lightTone, type LightAction, type LightModel } from '../model/light';
import { withScheduledTimer, withTimer, type DeviceTimer, type ScheduledDeviceTimer } from '../model/deviceTimer';
import { useI18n } from '../../../i18n/I18nProvider';
import { lightTileColor } from '../model/tileColor';
import { CardFrame, CardHead, CardIcon } from './CardFrame';
import { DeviceCardShell, deviceCardSize, type DeviceCardFormat } from './DeviceCardShell';
import { BrightnessBar, lightSwatches, SwatchRow } from './LightControls';
import { ScrollingName } from './ScrollingName';
import { formatLightStatus, toneTitle, toneWord } from './lightText';

/*
 * A light in the three sizes of the board (docs/design-reference/CoreCards.dc.html).
 * The tile takes the colour of the light while it is on.
 *
 * Mini U×2      icon, name, level and tone (the tile of a room)
 * U×3           the Mini of a lit light that grew: + the brightness slider
 * Standard U×4  the level in large type and the slider
 * Expanded W×4  the slider, White tones and colours; a colour light shows
 *               its whites as dots beside the colours (as the panel), on one row
 */

const TONE_PRESETS = [2700, 4000, 6500];

export type LightCardProps = {
  model: LightModel;
  format: DeviceCardFormat;
  editing?: boolean;
  selected?: boolean;
  hiddenItem?: boolean;
  onAction: (action: LightAction) => void;
  onOpenPanel?: () => void;
  onSelect?: () => void;
  /** Its switch-off timer: the status says when it turns off, as for a plug. */
  timer?: DeviceTimer | null;
  /** Its timer still to start: off, the status says when it turns on. */
  scheduledTimer?: ScheduledDeviceTimer | null;
  timerNow?: number;
};

export function LightCard({ model, format, editing = false, selected = false, hiddenItem = false, onAction, onOpenPanel, onSelect, timer = null, scheduledTimer = null, timerNow = Date.now() }: LightCardProps) {
  const dt = useDevicesTranslations();
  const { locale } = useI18n();
  const status = model.on
    ? withTimer(formatLightStatus(model, dt), timer, timerNow, dt)
    : withScheduledTimer(formatLightStatus(model, dt), scheduledTimer, timerNow, locale, dt, 'short');
  // What a screen reader says: the whole sentence of a timer to come.
  const spoken = model.on ? status : withScheduledTimer(formatLightStatus(model, dt), scheduledTimer, timerNow, locale, dt);
  const lit = lightTileColor(model);
  const litColour = lit ? { background: lit.background, lightRgb: lit.light.join(' ') } : null;
  const dimmable = model.caps !== 'onoff' && model.available;
  const hasPanel = lightHasPanel(model);
  const controlsLive = !editing && model.available;
  const size = deviceCardSize(format);
  const toggle = () => onAction({ type: model.on ? 'turn_off' : 'turn_on' });
  const toggleLabel = dt(model.on ? 'turnOff' : 'turnOn', { name: model.name });
  const nameNode = <ScrollingName name={model.name} still={editing} />;
  const bar = (short: boolean) =>
    dimmable ? (
      <BrightnessBar
        model={model}
        label={dt('brightnessOf', { name: model.name })}
        onChange={(pct) => onAction({ type: 'brightness', pct })}
        className={clsx(short && 'is-40')}
      />
    ) : null;
  const toggleWide = (
    <button type="button" className={clsx('dv-pill is-wide', !model.on && 'is-primary')} disabled={!controlsLive} onClick={toggle}>
      {model.on ? dt('turnOffShort') : dt('turnOnShort')}
    </button>
  );

  if (size === 'mini' || format === 'U×3') {
    return (
      <DeviceCardShell
        panelKind={hasPanel ? 'light' : null}
        format={format === 'U×3' ? 'U×3' : 'U×2'}
        name={model.name}
        nameNode={nameNode}
        status={status}
        icon={<Lightbulb size={21} strokeWidth={2} aria-hidden="true" />}
        isOn={model.on}
        available={model.available}
        lit={litColour}
        hasPanel={hasPanel}
        editing={editing}
        selected={selected}
        hiddenItem={hiddenItem}
        toggleLabel={toggleLabel}
        openLabel={dt('controlsOf', { name: model.name, status: spoken })}
        selectLabel={dt('select', { name: model.name })}
        onToggle={toggle}
        onOpenPanel={onOpenPanel}
        onSelect={onSelect}
        controls={format === 'U×3' ? (
          <>
            <span className="min-h-2.5 flex-auto" />
            {bar(false)}
          </>
        ) : null}
      />
    );
  }

  const pct = model.on ? model.brightnessPct ?? 100 : 0;
  const colourMode = model.caps === 'color' && model.mode === 'color';
  // Lit, the line says its tone or its colour; with a timer, also when it turns off ("Luce calda ·
  // spegne tra 25 min"), as the status of the other sizes does.
  const toneLine = !model.on
    ? status
    : colourMode
      ? withTimer(dt('color'), timer, timerNow, dt)
      : model.caps === 'ct' || model.caps === 'color'
        ? withTimer(dt('lightToneLine', { tone: toneWord(lightTone(model.kelvin), dt) }), timer, timerNow, dt)
        : status;
  const icon = (
    <CardIcon label={toggleLabel} pressed={model.on} editing={editing} disabled={!model.available} onPress={toggle}>
      <Lightbulb size={21} strokeWidth={2} aria-hidden="true" />
    </CardIcon>
  );
  const frame = (children: React.ReactNode) => (
    <CardFrame
      panelKind={hasPanel ? 'light' : null}
      format={format}
      available={model.available}
      lit={litColour}
      editing={editing}
      selected={selected}
      hiddenItem={hiddenItem}
      openLabel={hasPanel ? dt('controlsOf', { name: model.name, status: spoken }) : toggleLabel}
      selectLabel={dt('select', { name: model.name })}
      onOpen={hasPanel ? onOpenPanel : toggle}
      onSelect={onSelect}
    >
      <div className="dv-size-body">{children}</div>
    </CardFrame>
  );

  if (size === 'standard') {
    return frame(
      <>
        <CardHead icon={icon} name={model.name} nameNode={nameNode} status={toneLine} />
        {dimmable ? (
          <span className="dv-val">
            <b>{pct}</b>
            <span>{dt('brightnessUnit')}</span>
          </span>
        ) : null}
        {dimmable ? bar(true) : toggleWide}
      </>,
    );
  }

  // 128 px (W×3, card-128-gruppo2.html): the head and one row, the bar and the dots of the
  // light's own mode (its whites, or its colours); the other mode stays in the panel.
  if (format === 'W×3') {
    const dots = lightSwatches(model, dt, (kelvin) => onAction({ type: 'kelvin', kelvin }), (hue) => onAction({ type: 'hue', hue }), { hueCount: 4 });
    return frame(
      <>
        <CardHead
          icon={icon}
          name={model.name}
          nameNode={nameNode}
          status={status}
          oneLine
          aside={<span className="dv-pct">{model.on ? `${pct}%` : dt('switchOff')}</span>}
        />
        <span className="min-h-2 flex-auto" />
        <div className="dv-size-row">
          {dimmable ? bar(true) : toggleWide}
          <SwatchRow swatches={dots} label={dt(colourMode ? 'color' : 'white')} nowrap disabled={!controlsLive} />
        </div>
      </>,
    );
  }

  const tones = model.caps === 'ct' || model.caps === 'color' ? TONE_PRESETS : [];
  const colours = model.caps === 'color'
    ? lightSwatches(model, dt, () => undefined, (hue) => onAction({ type: 'hue', hue }), { hueCount: 4, forceMode: 'color' })
    : [];
  // A colour light: its whites as dots, as in the panel, so whites and colours stay on one row.
  const toneDots = colours.length > 0
    ? lightSwatches(model, dt, (kelvin) => onAction({ type: 'kelvin', kelvin }), () => undefined, { forceMode: 'temp' })
    : [];
  return frame(
    <>
      <CardHead
        icon={icon}
        name={model.name}
        nameNode={nameNode}
        status={status}
        oneLine
        aside={<span className="dv-pct">{model.on ? `${pct}%` : dt('switchOff')}</span>}
      />
      {dimmable ? bar(true) : toggleWide}
      {toneDots.length > 0 ? (
        <div className="dv-pills !flex-nowrap">
          <SwatchRow swatches={toneDots} label={dt('white')} nowrap disabled={!controlsLive} />
          <span className="dv-size-sep" aria-hidden="true" />
          <SwatchRow swatches={colours} label={dt('color')} nowrap disabled={!controlsLive} />
        </div>
      ) : tones.length > 0 || colours.length > 0 ? (
        <div className="dv-pills">
          {tones.map((kelvin) => (
            <button
              key={kelvin}
              type="button"
              className={clsx('dv-pill', model.on && !colourMode && Math.abs(model.kelvin - kelvin) < 600 && 'is-on')}
              disabled={!controlsLive}
              onClick={() => onAction({ type: 'kelvin', kelvin })}
            >
              {toneTitle(lightTone(kelvin), dt)}
            </button>
          ))}
          {tones.length > 0 && colours.length > 0 ? <span className="dv-size-sep" aria-hidden="true" /> : null}
          <SwatchRow swatches={colours} label={dt('color')} nowrap disabled={!controlsLive} />
        </div>
      ) : null}
    </>,
  );
}

export default LightCard;
