import type { CameraPlaybackFailure } from './cameraNativeProtocol';

export function cameraPlaybackFailure(error: unknown): CameraPlaybackFailure {
  const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object';
  const detail = record(error) && record(error.error) ? error.error : error;
  const code = record(detail) ? detail.code ?? detail.status ?? detail.statusCode : undefined;
  const message = error instanceof Error ? error.message : '';
  return ['401', '403', 'unauthorized', 'forbidden', 'access_denied', 'camera_access_denied'].includes(String(code).toLowerCase())
    || /^(?:camera_access_denied|unauthorized|forbidden|access_denied)$/i.test(message.trim())
    || /\[(?:camera_access_denied|unauthorized|forbidden|access_denied)\]/i.test(message) ? 'denied' : 'unavailable';
}

/** Resolve only HA-issued HLS paths, including a configured HA proxy prefix. */
export function resolveCameraHlsUrl(value: unknown, resolve: (value: string) => string | undefined, origin: string) {
  if (typeof value !== 'string' || value.includes('\\')) return undefined;
  try {
    const root = new URL(resolve('/api/hls/') ?? '/api/hls/', origin);
    const resolved = resolve(value);
    if (!resolved) return undefined;
    const url = new URL(resolved, origin);
    return ['http:', 'https:'].includes(url.protocol) && url.origin === root.origin && !url.username && !url.password
      && url.pathname.startsWith(root.pathname) && url.pathname.endsWith('.m3u8') ? url.href : undefined;
  } catch { return undefined; }
}

export function isCameraHlsResource(value: string, playlist: string) {
  try {
    const url = new URL(value), root = new URL(playlist);
    if (!root.pathname.includes('/api/hls/')) return false;
    const prefix = root.pathname.slice(0, root.pathname.lastIndexOf('/') + 1);
    return url.origin === root.origin && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && url.pathname.startsWith(prefix);
  } catch { return false; }
}
