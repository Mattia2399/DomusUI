/** Camera entity state is independent of whether the browser can play its media. */
const OFFLINE_STATES = new Set(['offline', 'unavailable', 'unknown', 'error', 'problem', 'disconnected']);

export function normalizeCameraState(value: string | undefined) {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, '_') || 'unknown';
}

export function isCameraOfflineState(value: string | undefined) {
  return OFFLINE_STATES.has(normalizeCameraState(value));
}

/** Use HA's camera-scoped token, never its account Bearer token, for image elements. */
export function cameraMediaUrls({
  entityId, state, snapshotUrl, accessToken, entityPicture, haUrl,
}: { entityId: string | undefined; state: string | undefined; snapshotUrl?: string; accessToken?: unknown; entityPicture?: unknown; haUrl?: string }) {
  if (!entityId || !/^camera\.[a-z0-9_]+$/.test(entityId) || isCameraOfflineState(state) || normalizeCameraState(state) === 'off') {
    return { snapshotUrl: undefined, streamUrl: undefined };
  }
  const proxyPath = `/api/camera_proxy/${encodeURIComponent(entityId)}`;
  const isNativePicture = (value: string) => {
    try {
      const picture = new URL(value, 'http://camera.invalid');
      if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
        return picture.origin === 'http://camera.invalid' && picture.pathname === proxyPath;
      }
      if (!haUrl) return false;
      const expected = new URL(`${haUrl.replace(/\/$/, '')}${proxyPath}`);
      return ['http:', 'https:'].includes(expected.protocol) && picture.origin === expected.origin
        && picture.pathname === expected.pathname && !picture.username && !picture.password;
    } catch { return false; }
  };
  let token = typeof accessToken === 'string' ? accessToken.trim() : '';
  // entity_picture already carries a camera token on HA. Only reuse that query
  // parameter for the matching HA camera proxy, never a custom image's token.
  const pictureCandidate = typeof entityPicture === 'string' ? entityPicture : snapshotUrl;
  if (!token && pictureCandidate && isNativePicture(pictureCandidate)) {
    try {
      token = new URL(pictureCandidate, 'http://camera.invalid').searchParams.get('token') ?? '';
    } catch { /* A custom image need not be a URL. */ }
  }
  let safeSnapshot = snapshotUrl;
  if (safeSnapshot && !isNativePicture(safeSnapshot)) {
    try {
      const picture = new URL(safeSnapshot, 'http://camera.invalid');
      // Do not request another entity's proxy or an unverified camera origin.
      // A custom picture may retain its own credentials, never this native token.
      if (/\/api\/camera_proxy(?:_stream)?\//.test(picture.pathname)
        || (token && picture.searchParams.get('token') === token)) safeSnapshot = undefined;
    } catch { safeSnapshot = undefined; }
  }
  const query = token ? `?${new URLSearchParams({ token })}` : '';
  return {
    // Keep an explicitly supplied image intact: do not send native credentials
    // to third-party image servers. Relative HA URLs are resolved by the host.
    snapshotUrl: safeSnapshot || `${proxyPath}${query}`,
    streamUrl: `/api/camera_proxy_stream/${encodeURIComponent(entityId)}${query}`,
  };
}
