/*
 * Home Assistant's own configuration (`get_config`), read for two facts only: the version of Home
 * Assistant and whether the Supervisor runs (`hassio` among the loaded components). The rest of the
 * answer (location, folders, addresses, units…) is never kept, shown or passed on: it does not leave
 * this function.
 */

export type HaCoreFacts = Readonly<{
  /** The version of Home Assistant, as it says it ("2026.11.2"); null when it does not say. */
  version: string | null;
  /** The Supervisor is loaded: the host commands (`hassio.host_*`) exist. */
  supervisor: boolean;
}>;

export type HaCoreConfigCallApi = (
  message: Record<string, unknown>,
  options?: { reportError?: boolean; throwOnError?: boolean },
) => Promise<unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Only the two facts, from any answer; null when the answer is not a configuration. */
export function haCoreFactsOf(answer: unknown): HaCoreFacts | null {
  if (!isRecord(answer)) return null;
  const version = typeof answer.version === 'string' && answer.version.trim() ? answer.version.trim() : null;
  const components = Array.isArray(answer.components) ? answer.components : null;
  if (version === null && components === null) return null;
  return { version, supervisor: Boolean(components?.some((component) => component === 'hassio')) };
}

/** Reads `get_config` once; null when Home Assistant (or the panel bridge) does not answer. */
export async function readHaCoreFacts(callApi: HaCoreConfigCallApi | undefined): Promise<HaCoreFacts | null> {
  if (!callApi) return null;
  try {
    return haCoreFactsOf(await callApi({ type: 'get_config' }, { reportError: false, throwOnError: true }));
  } catch {
    return null;
  }
}
