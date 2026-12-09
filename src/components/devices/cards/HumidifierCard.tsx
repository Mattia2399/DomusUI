import { Droplets, Minus, Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { useDevicesTranslations } from '../../../i18n/devicesTranslations';
import type { DeviceAction, DeviceModel } from '../model/device';
import type { PanelKind } from '../panels/registry';
import { CardFrame, CardIcon } from './CardFrame';
import { statusLine } from './TailStatus';
import { deviceCardRows, deviceCardSize, type DeviceCardFormat } from './DeviceCardShell';
import '../theme/cardSizes.css';
import '../theme/devices.css';

/*
 * A humidifier or dehumidifier on the Home: it works as a climate unit, so it is
 * drawn as the climate card (docs/design/clima/card-clima-misure.html). On, the
 * tile takes the colour of drying; the target in large type with − and +; in the
 * wide sizes the humidity of the room beside the head. Off, the humidity of the
 * room. At 128 px (docs/design/card-128/card-128-gruppo1.html) one row under the
 * head: U×3 the target between − and +, W×3 the target with − and + at the end,
 * both as a plain number ("50") without words above it.
 * The modes stay in the panel. The Mini keeps DeviceCard ("48% → 50%").
 */

export type HumidifierCardProps = {
  model: DeviceModel;
  format: DeviceCardFormat;
  /** The status of the device, with its timer (DeviceCard). */
  status: string;
  /** Adds the timer to the word of what it is doing ("Deumidifica · spegne tra 25 min"). */
  withTimerText: (text: string) => string;
  /** What the icon does: switch it on or off. */
  iconLabel: string;
  openLabel: string;
  panelKind: PanelKind | null;
  editing?: boolean;
  selected?: boolean;
  hiddenItem?: boolean;
  onAction: (action: DeviceAction) => void;
  onToggle: () => void;
  onOpenPanel?: () => void;
  onSelect?: () => void;
};

export function HumidifierCard({
  model,
  format,
  status,
  withTimerText,
  iconLabel,
  openLabel,
  panelKind,
  editing = false,
  selected = false,
  hiddenItem = false,
  onAction,
  onToggle,
  onOpenPanel,
  onSelect,
}: HumidifierCardProps) {
  const dt = useDevicesTranslations();
  const humidifier = model.humidifier!;
  const lit = model.on && model.available;
  const live = !editing && model.available;
  const expanded = deviceCardSize(format) === 'expanded';
  const short = deviceCardRows(format) === 3;
  const { target, current } = humidifier;
  const canStep = lit && target !== null;

  const activity = humidifier.action === 'drying'
    ? dt('activityDrying')
    : humidifier.action === 'humidifying'
      ? dt('activityHumidifying')
      : humidifier.action === 'idle' ? dt('activityIdle') : dt('activityWaiting');
  // The target is a plain number between − and + ("50"), and at 128 px it goes without words
  // above it; the humidity of the room keeps its % and its word ("In stanza 48%").
  const caption = canStep
    ? short ? null : dt(humidifier.dehumidifier ? 'captionDry' : 'captionHumidify')
    : dt('captionRoom');
  const big = canStep ? `${target}` : current === null ? '—' : `${current}%`;

  const step = (delta: number) => {
    if (target === null) return;
    onAction({ type: 'humidity', target: Math.max(humidifier.min, Math.min(humidifier.max, target + delta)) });
  };
  const stepButton = (delta: number) => (
    <button
      type="button"
      className="dv-step dv-step-m"
      aria-label={dt(delta < 0 ? 'lowerHumidity' : 'raiseHumidity')}
      disabled={!live}
      onClick={() => step(delta)}
    >
      {delta < 0
        ? <Minus size={18} strokeWidth={2.6} aria-hidden="true" />
        : <Plus size={18} strokeWidth={2.6} aria-hidden="true" />}
    </button>
  );
  const valueNode = (
    <span className="dv-climate-value">
      {caption ? <span className="dv-climate-sub dv-climate-caption">{caption}</span> : null}
      <span aria-live="polite" className="dv-climate-big">{big}</span>
    </span>
  );

  // U×3: − 50% +, without the words above the number.
  const stepper = short && !expanded && canStep;
  const mid = (
    <span className={clsx('dv-climate-mid', stepper && 'is-stepper')}>
      {stepper ? stepButton(-5) : null}
      {valueNode}
      {stepper ? stepButton(5) : canStep ? (
        <span className={clsx('dv-climate-steps relative z-[1] flex flex-none gap-1.5', !expanded && !short && 'is-stacked')}>
          {stepButton(-5)}
          {stepButton(5)}
        </span>
      ) : null}
    </span>
  );

  return (
    <CardFrame
      panelKind={panelKind}
      format={format}
      available={model.available}
      editing={editing}
      selected={selected}
      hiddenItem={hiddenItem}
      openLabel={panelKind ? openLabel : iconLabel}
      selectLabel={dt('select', { name: model.name })}
      onOpen={panelKind ? onOpenPanel : onToggle}
      onSelect={onSelect}
      className={clsx(
        'dv-climate dv-climate-format dv-cl-dry',
        expanded ? 'is-expanded' : 'is-standard',
        short && 'is-short',
        lit ? 'is-lit-climate' : model.available && 'is-off',
      )}
    >
      <div className="dv-size-body">
        <div className="dv-size-head">
          <CardIcon label={iconLabel} pressed={model.on} editing={editing} disabled={!model.available} onPress={onToggle}>
            <Droplets size={21} strokeWidth={2} aria-hidden="true" />
          </CardIcon>
          <span className="dv-size-text">
            <span className="dv-name dv-name-1">{model.name}</span>
            <span className="dv-climate-sub truncate text-[13px] font-medium">{statusLine(lit ? withTimerText(activity) : status)}</span>
          </span>
          {expanded && lit && current !== null && target !== null ? (
            <span className="dv-climate-room">
              <b>{`${current}%`}</b>
              <span>{dt('captionRoom')}</span>
            </span>
          ) : null}
        </div>
        {mid}
      </div>
    </CardFrame>
  );
}

export default HumidifierCard;
