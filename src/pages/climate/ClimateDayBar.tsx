import type { ClimateHouseConfig } from './climateModel';
import type { ClimatePageCopy } from './climatePageCopy';
import { daySegments, profileColourIndex } from './climatePageModel';

const DAY_MINUTES = 1440;

/** The 24 hours of a day, a colour per profile, and a mark at the time of now when it is today. */
export function ClimateDayBar({ config, day, now, small = false, label }: { config: ClimateHouseConfig; day: number; now: Date | null; small?: boolean; label: string }) {
  const segments = daySegments(config, day);
  const names = new Map(config.profiles.map((profile) => [profile.id, profile.name]));
  const summary = segments.map((segment) => `${clock(segment.from)} ${names.get(segment.profileId) ?? ''}`).join(', ');
  const nowMinutes = now ? now.getHours() * 60 + now.getMinutes() : null;
  return (
    <div className={small ? 'climate-bar is-small' : 'climate-bar'} role="img" aria-label={summary ? `${label}: ${summary}` : label}>
      {segments.map((segment) => (
        <i
          key={segment.from}
          className="climate-profile-colour"
          data-profile={profileColourIndex(config, segment.profileId)}
          style={{ width: `${((segment.to - segment.from) / DAY_MINUTES) * 100}%` }}
        />
      ))}
      {nowMinutes !== null ? <span className="climate-bar-now" style={{ left: `calc(${(nowMinutes / DAY_MINUTES) * 100}% - 1.5px)` }} aria-hidden="true" /> : null}
    </div>
  );
}

/** The hours under the bar of today. */
export function ClimateHours() {
  return (
    <div className="climate-hours" aria-hidden="true">
      {[0, 6, 12, 18, 24].map((hour) => (
        <span key={hour}>{hour}</span>
      ))}
    </div>
  );
}

/** A colour per profile, with its name. */
export function ClimateLegend({ config, c }: { config: ClimateHouseConfig; c: ClimatePageCopy }) {
  if (!config.profiles.length) return null;
  return (
    <ul className="climate-legend" aria-label={c('programs.profiles')}>
      {config.profiles.map((profile) => (
        <li key={profile.id}>
          <i className="climate-profile-colour" data-profile={profileColourIndex(config, profile.id)} aria-hidden="true" />
          {profile.name}
        </li>
      ))}
    </ul>
  );
}

function clock(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
