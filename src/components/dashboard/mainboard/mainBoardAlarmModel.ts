import {
  type AlarmServiceName,
  resolveAlarmNextState,
} from '../../../utils/alarmUtils';

export type AlarmPendingState = {
  service: AlarmServiceName;
  visualState: string;
  targetState: string;
  expiresAt: number;
};

export const ALARM_CARD_MODE_KEYS: Record<string, 'securityPage.mode.away' | 'securityPage.mode.home' | 'securityPage.mode.night' | 'securityPage.mode.vacation' | 'securityPage.mode.custom'> = {
  armed_away: 'securityPage.mode.away',
  armed_home: 'securityPage.mode.home',
  armed_night: 'securityPage.mode.night',
  armed_vacation: 'securityPage.mode.vacation',
  armed_custom_bypass: 'securityPage.mode.custom',
};

export function resolveAlarmPendingState(service: AlarmServiceName) {
  const targetState = resolveAlarmNextState(service);
  if (service === 'alarm_disarm') {
    return {
      visualState: 'disarming',
      targetState,
    };
  }
  if (service === 'alarm_trigger') {
    return {
      visualState: targetState,
      targetState,
    };
  }
  return {
    visualState: 'arming',
    targetState,
  };
}
