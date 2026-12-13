import React from 'react';
import { Home, Plug, Settings as SettingsIcon } from 'lucide-react';
import { GlassSheet } from '../../../components/ui/GlassSheet';
import { GlassSegmented } from '../../../components/ui/GlassSegmented';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassSkeleton } from '../../../components/ui/GlassSkeleton';
import { GlassButton } from '../../../components/ui/GlassButton';
import { useI18n } from '../../../i18n/I18nProvider';
import { toEnergyCoreError, type EnergyAppliances } from '../../../services/energyCoreClient';
import { useConsumptionCopy } from '../../../i18n/consumptionCopy';
import { useEnergyPageCopy } from './energyPageCopy';
import './energyAppliances.css';

/*
 * «Cosa consuma di più» (docs/design/sezioni/consumi-resto.html): the kWh of
 * each plug or sensor chosen in the settings, from the history of Home
 * Assistant, over 7 or 30 days; the rest of the home is the total minus them.
 */

export type EnergyAppliancesSource = {
  load: (days: 7 | 30) => Promise<EnergyAppliances>;
  /** The name Home Assistant gives the sensor. */
  nameOf: (entityId: string) => string;
};

type Read = { days: 7 | 30; result?: EnergyAppliances; error?: string };

export function EnergyAppliancesSheet({
  isOpen,
  onClose,
  source,
  onOpenSettings,
}: {
  isOpen: boolean;
  onClose: () => void;
  source: EnergyAppliancesSource;
  /** Opens the Energy settings, where the plugs to count are chosen; absent for who cannot manage. */
  onOpenSettings?: () => void;
}) {
  const c = useEnergyPageCopy();
  const { cl } = useConsumptionCopy();
  const { locale } = useI18n();
  const [days, setDays] = React.useState<7 | 30>(7);
  const [read, setRead] = React.useState<Read | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!isOpen) return undefined;
    let live = true;
    setRead({ days });
    source.load(days).then(
      (result) => { if (live) setRead({ days, result }); },
      (error) => { if (live) setRead({ days, error: cl(toEnergyCoreError(error).message) }); },
    );
    return () => { live = false; };
  }, [isOpen, days, attempt, source, cl]);

  const one = React.useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale]);
  const whole = React.useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }), [locale]);
  const two = React.useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale]);
  const kwh = (value: number) => one.format(Math.round(value * 10) / 10 || 0);

  const result = read?.result;
  let body: React.ReactNode;
  if (read?.error) {
    body = (
      <div className="energy-who-empty" role="alert">
        <p>{c('who.failed', { message: read.error })}</p>
        <GlassButton variant="soft" onClick={() => setAttempt((value) => value + 1)}>{c('who.retry')}</GlassButton>
      </div>
    );
  } else if (!result) {
    body = (
      <GlassSkeleton shape="rows" count={3} label={c('history.loading')} />
    );
  } else if (!result.configured) {
    body = (
      <div className="energy-who-empty">
        <p>{c('who.none')}</p>
        {onOpenSettings ? (
          <GlassButton variant="soft" onClick={onOpenSettings}><SettingsIcon size={17} strokeWidth={2.3} aria-hidden="true" />{c('who.noneAction')}</GlassButton>
        ) : null}
      </div>
    );
  } else {
    const rows = result.appliances.filter((row) => row.kwh > 0);
    const rest = result.rest_kwh;
    const total = result.home_kwh;
    const top = Math.max(0.0001, ...rows.map((row) => row.kwh), rest ?? 0);
    const share = total && total > 0 ? Math.round((result.counted_kwh / total) * 100) : null;
    const unavailable = [...result.unavailable, ...result.appliances.filter((row) => row.kwh <= 0).map((row) => row.entity_id)];
    body = (
      <>
        <p className="energy-who-big">
          <b>{kwh(total ?? result.counted_kwh)}</b>
          <span>{c('who.total')}</span>
        </p>
        <p className="energy-who-text">
          {share !== null ? c('who.counted', { kwh: kwh(result.counted_kwh), n: whole.format(share) }) : c('who.countedOnly', { kwh: kwh(result.counted_kwh) })}
        </p>
        {total && total > 0 ? (
          <div className="energy-who-share" role="img" aria-label={c('who.share')}>
            {rows.map((row, index) => (
              <i key={row.entity_id} data-rank={Math.min(index, 4)} style={{ flexGrow: row.kwh }} />
            ))}
            {rest && rest > 0 ? <i data-rest style={{ flexGrow: rest }} /> : null}
          </div>
        ) : null}
        <GlassList ariaLabel={c('history.devices')} footer={unavailable.length > 0 ? c('who.unavailable', { names: unavailable.map(source.nameOf).join(', ') }) : undefined}>
          {rows.map((row) => (
            <GlassListRow
              key={row.entity_id}
              title={source.nameOf(row.entity_id)}
              icon={<Plug size={17} strokeWidth={2.3} />}
              iconShape="square"
              iconColor="var(--fn-energy)"
              note={<span className="energy-who-meter"><i style={{ width: `${(row.kwh / top) * 100}%` }} /></span>}
              value={
                <span className="energy-who-value">
                  {row.cost !== null ? c('history.value', { kwh: kwh(row.kwh), cost: two.format(row.cost) }) : c('history.valueKwh', { kwh: kwh(row.kwh) })}
                  {!row.complete ? <small>{c('who.partial')}</small> : null}
                </span>
              }
            />
          ))}
          {rest !== null ? (
            <GlassListRow
              title={c('who.rest')}
              icon={<Home size={17} strokeWidth={2.3} />}
              iconShape="square"
              iconColor="var(--ui-text-tertiary)"
              note={<span className="energy-who-meter is-rest"><i style={{ width: `${(Math.max(0, rest) / top) * 100}%` }} /></span>}
              value={<span className="energy-who-value">{c('history.valueKwh', { kwh: kwh(Math.max(0, rest)) })}</span>}
            />
          ) : null}
        </GlassList>
        <p className="energy-who-foot">{c('who.foot')}</p>
      </>
    );
  }

  return (
    <GlassSheet isOpen={isOpen} onClose={onClose} title={c('history.devices')} fn="energy">
      <div className="energy-who">
        <GlassSegmented<7 | 30>
          ariaLabel={c('who.period')}
          value={days}
          onChange={setDays}
          options={[{ value: 7, label: c('who.days7') }, { value: 30, label: c('who.days30') }]}
        />
        {body}
      </div>
    </GlassSheet>
  );
}

export default EnergyAppliancesSheet;
