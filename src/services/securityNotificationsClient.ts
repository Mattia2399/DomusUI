/** House-wide Security alerts. Only person ids cross this boundary. */

export type SecurityNotificationConfig = {
  schema: 'domusos-security-notifications';
  version: 1;
  revision: number;
  enabled: boolean;
  alarmTriggered: boolean;
  alarmStateChanges: boolean;
  doorLeftOpen: boolean;
  recipients: string[];
};

export type SecurityNotificationCallApi = (
  message: Record<string, unknown>,
  options?: { reportError?: boolean; throwOnError?: boolean },
) => Promise<unknown | null>;

export type SecurityNotificationResult = {
  status: 'delivered' | 'partial' | 'failed' | 'skipped';
  recipients: Array<{ person_id: string; status: string; reason?: string }>;
};

const PREFIX = 'domusos/security_notifications';
const PERSON_ID = /^[A-Za-z0-9_-]{1,64}$/;
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function configOf(value: unknown): SecurityNotificationConfig {
  if (!record(value) || value.schema !== 'domusos-security-notifications' || value.version !== 1 ||
      !Number.isSafeInteger(value.revision) || (value.revision as number) < 0 ||
      typeof value.enabled !== 'boolean' || typeof value.alarmTriggered !== 'boolean' ||
      typeof value.alarmStateChanges !== 'boolean' ||
      typeof value.doorLeftOpen !== 'boolean' || !Array.isArray(value.recipients) ||
      value.recipients.length > 32 || !value.recipients.every((id) => typeof id === 'string' && PERSON_ID.test(id))) {
    throw new Error('Risposta degli avvisi Sicurezza non valida.');
  }
  return value as SecurityNotificationConfig;
}

export async function getSecurityNotificationConfig(callApi: SecurityNotificationCallApi): Promise<SecurityNotificationConfig> {
  return configOf(await callApi({ type: `${PREFIX}/get_config` }, { reportError: false, throwOnError: true }));
}

export async function saveSecurityNotificationConfig(
  callApi: SecurityNotificationCallApi,
  config: SecurityNotificationConfig,
): Promise<SecurityNotificationConfig> {
  return configOf(await callApi({
    type: `${PREFIX}/save_config`,
    config: {
      enabled: config.enabled,
      alarmTriggered: config.alarmTriggered,
      alarmStateChanges: config.alarmStateChanges,
      doorLeftOpen: config.doorLeftOpen,
      recipients: config.recipients,
    },
    expected_revision: config.revision,
  }, { reportError: false, throwOnError: true }));
}

export async function testSecurityNotification(callApi: SecurityNotificationCallApi): Promise<SecurityNotificationResult> {
  const value = await callApi({ type: `${PREFIX}/test_notification` }, { reportError: false, throwOnError: true });
  if (!record(value) || !['delivered', 'partial', 'failed', 'skipped'].includes(String(value.status)) || !Array.isArray(value.recipients)) {
    throw new Error('Risposta della prova Sicurezza non valida.');
  }
  return value as SecurityNotificationResult;
}
