import React from 'react';
import { ACTIVITY_WINDOW_MS, activityFromHistory, type ActivityEvent } from './securityPageModel';

export type SecurityApiCall = (
  message: Record<string, unknown>,
  options?: { reportError?: boolean; throwOnError?: boolean },
) => Promise<unknown | null>;

export type ActivitySource = { entityId: string; kind: ActivityEvent['kind']; name: string };

/**
 * The activity of the last day of the alarm, the locks and the doors and windows, from the history of
 * Home Assistant. Read when the page opens, when the list of devices changes and when the alarm goes
 * off (`moment`: to say why), never polled;
 * nothing is stored. `null` while it is being read or when there is nothing to read it from.
 */
export function useSecurityActivity(sources: readonly ActivitySource[], onCallApi: SecurityApiCall | undefined, enabled: boolean, moment = '') {
  const [events, setEvents] = React.useState<ActivityEvent[] | null>(null);
  // Which devices, not their order: a door that opens moves up the list but is not a new device.
  const key = sources
    .map((source) => source.entityId)
    .sort()
    .join('|');
  const sourcesRef = React.useRef(sources);
  sourcesRef.current = sources;

  React.useEffect(() => {
    if (!enabled || !onCallApi || !key) {
      setEvents(null);
      return undefined;
    }
    let cancelled = false;
    const end = Date.now();
    const start = end - ACTIVITY_WINDOW_MS;
    const read = sourcesRef.current;
    void onCallApi(
      {
        type: 'history/history_during_period',
        start_time: new Date(start).toISOString(),
        end_time: new Date(end).toISOString(),
        entity_ids: read.map((source) => source.entityId),
        include_start_time_state: true,
        significant_changes_only: false,
        minimal_response: true,
        no_attributes: true,
      },
      { reportError: false },
    )
      .catch(() => null)
      .then((payload) => {
        if (!cancelled) setEvents(payload ? activityFromHistory(payload, read, start) : []);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, key, moment, onCallApi]);

  return events;
}
