import React from 'react';
import type { MockEntityStateMap } from '../../types/ha';
import type { LockCommand, SecurityModel } from '../../components/devices/model/security';
import { SecurityCard } from '../../components/devices/cards/SecurityCard';
import { PanelHost } from '../../components/devices/panels/PanelHost';
import { PanelServicesProvider, type PanelApiCall } from '../../components/devices/panels/panelServicesContext';
import { Deferred, PanelLiveGate, SecurityPanel } from '../rooms/roomsParts';
import { useStateHistory } from '../rooms/useStateHistory';
import type { SecurityApiCall } from './useSecurityActivity';

/** The panels open as a sheet on a phone, as a window on a wider screen: the rule of Stanze. */
const PHONE_PANEL_QUERY = '(max-width: 760px)';

function usePhoneLayout() {
  const query = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE_PANEL_QUERY).matches;
  const [phone, setPhone] = React.useState(query);
  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const list = window.matchMedia(PHONE_PANEL_QUERY);
    const update = () => setPhone(list.matches);
    update();
    list.addEventListener?.('change', update);
    return () => list.removeEventListener?.('change', update);
  }, []);
  return phone;
}

export type SecurityLocksProps = {
  locks: readonly SecurityModel[];
  haStates: MockEntityStateMap;
  live: boolean;
  onCallApi?: SecurityApiCall;
  onCallService?: (domain: string, service: string, data: Record<string, unknown>) => Promise<boolean>;
  /** The rule of everywhere (useLockCodeGate); false puts the ring back. */
  onLockCommand: (entityId: string, name: string, command: LockCommand) => boolean | void;
};

/**
 * The locks of Sicurezza: the cards of Stanze (SecurityCard) and, from a card, the panel of Stanze
 * (SecurityPanel). They load apart from the page, as the panels do in Stanze.
 */
export function SecurityLocks({ locks, haStates, live, onCallApi, onCallService, onLockCommand }: SecurityLocksProps) {
  const phone = usePhoneLayout();
  const [panelId, setPanelId] = React.useState<string | null>(null);
  const panelLock = panelId ? locks.find((lock) => lock.entityId === panelId) ?? null : null;
  const history = useStateHistory({ entityId: panelLock?.entityId ?? null, changedAt: panelLock?.changedAt, onCallApi: live ? onCallApi : undefined });
  const services = React.useMemo(
    () => (onCallApi && onCallService ? { callApi: onCallApi as PanelApiCall, callService: onCallService, houseConnected: live } : null),
    [onCallApi, onCallService, live],
  );

  return (
    <>
      <div className="page-tiles is-wide security-locks">
        {locks.map((lock) => (
          <SecurityCard
            key={lock.entityId}
            model={lock}
            onOpen={() => setPanelId(lock.entityId)}
            onLockCommand={(command) => onLockCommand(lock.entityId, lock.name, command)}
          />
        ))}
      </div>

      <PanelHost presentation={phone ? 'sheet' : 'dialog'} isOpen={Boolean(panelLock)} onClose={() => setPanelId(null)} title={panelLock?.name ?? ''}>
        {panelLock ? (
          <Deferred>
            <PanelServicesProvider value={services}>
              <PanelLiveGate entityId={panelLock.entityId} entity={haStates[panelLock.entityId]} states={haStates}>
                {(panelLive) => (
                  <SecurityPanel
                    model={panelLock}
                    history={history}
                    live={panelLive}
                    onLockCommand={(command) => onLockCommand(panelLock.entityId, panelLock.name, command)}
                    onClose={() => setPanelId(null)}
                  />
                )}
              </PanelLiveGate>
            </PanelServicesProvider>
          </Deferred>
        ) : null}
      </PanelHost>
    </>
  );
}

export default SecurityLocks;
