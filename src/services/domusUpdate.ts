/*
 * Domus updates. Domus is installed from HACS, which makes an `update.*` entity for each repository it
 * downloaded. Three versions say where an update stands:
 *   - installed: what HACS put on disk (the entity's `installed_version`);
 *   - running:   what the integration runs now, given to the panel in the address of the page
 *                (`index.html?v=1.5.0`, custom_components/domusos/__init__.py); absent in a browser
 *                that opens Domus by itself;
 *   - frontend:  the build of the page on screen (`__APP_VERSION__`).
 * Installed but not running: Home Assistant must restart. Running but not on screen: reload the page.
 */

export const DOMUS_REPOSITORY = 'github.com/mattia2399/domusui';
const DOMUS_TITLE = 'domus ui';

/** "v1.6.0 " → "1.6.0". A dev build ("1.6.0-dev.3") stays whole: it is compared as a string. */
export function normalizeVersion(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const version = value.trim().replace(/^v/i, '').trim();
  return version || null;
}

export function sameVersion(left: unknown, right: unknown): boolean {
  const a = normalizeVersion(left);
  const b = normalizeVersion(right);
  return a !== null && a === b;
}

type UpdateAttributes = Readonly<Record<string, unknown>>;

/** The Domus picture: the brands path of Home Assistant, old (`/_/domusos/`) and new (`/brands/integration/domusos/`). */
const DOMUS_PICTURES = ['/_/domusos/', '/brands/integration/domusos/'];

/**
 * The update entity of Domus, the one HACS keeps for this repository. Its release page on this repository,
 * or the Domus picture, is enough whatever the registry says: on a real home (HA 2026.11, HACS 2) the
 * entity `update.domusos_update` is listed under neither `hacs` nor `domusos`, and its `title` is null.
 * The title alone is too common a name: it counts only for an entity of HACS.
 */
export function isDomusUpdateEntity(entityId: string, attributes: UpdateAttributes | undefined, platform: string | null | undefined): boolean {
  if (!entityId.startsWith('update.') || !attributes) return false;
  const releaseUrl = typeof attributes.release_url === 'string' ? attributes.release_url.toLowerCase() : '';
  const picture = typeof attributes.entity_picture === 'string' ? attributes.entity_picture : '';
  const title = typeof attributes.title === 'string' ? attributes.title.trim().toLowerCase() : '';
  if (releaseUrl.includes(DOMUS_REPOSITORY) || DOMUS_PICTURES.some((path) => picture.includes(path))) return true;
  return platform === 'hacs' && title === DOMUS_TITLE;
}

/** The version the integration runs, from the address of the panel page; null outside the panel. */
export function runningVersionOf(search: string | undefined): string | null {
  if (!search) return null;
  try {
    return normalizeVersion(new URLSearchParams(search).get('v'));
  } catch {
    return null;
  }
}

export type DomusUpdateView = Readonly<{
  /** HACS knows Domus: the version it can install, and the install command. */
  viaHacs: boolean;
  entityId: string | null;
  installed: string | null;
  latest: string | null;
  available: boolean;
  /** Installed on disk, not yet running: Home Assistant must restart. */
  needsRestart: boolean;
  /** Running, but the page on screen is older: reload it. */
  needsReload: boolean;
  /** The version to show when there is nothing to install. */
  current: string | null;
  /** The build of the page on screen. */
  frontend: string | null;
}>;

export function domusUpdateView(input: {
  frontend: string | null;
  running: string | null;
  entity: { entityId: string; installed: unknown; latest: unknown; state?: string } | null;
}): DomusUpdateView {
  const frontend = normalizeVersion(input.frontend);
  const running = normalizeVersion(input.running);
  const installed = normalizeVersion(input.entity?.installed);
  const latest = normalizeVersion(input.entity?.latest);
  const available = Boolean(input.entity) && latest !== null && (installed === null || latest !== installed);
  const needsRestart = installed !== null && running !== null && installed !== running;
  // What should be on screen: what runs, or, in a browser outside the panel, what is installed.
  const expected = running ?? installed;
  const needsReload = !needsRestart && expected !== null && frontend !== null && expected !== frontend;
  return {
    viaHacs: Boolean(input.entity),
    entityId: input.entity?.entityId ?? null,
    installed,
    latest,
    available,
    needsRestart,
    needsReload,
    current: installed ?? running ?? frontend,
    frontend,
  };
}
