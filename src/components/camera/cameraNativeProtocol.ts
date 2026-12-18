export type CameraUnsubscribe = () => void | Promise<void>;
export type CameraSubscribe = <T>(message: Record<string, unknown>, callback: (event: T) => void) => Promise<CameraUnsubscribe>;
export type CameraNativeApi = {
  callApi: (message: Record<string, unknown>, options?: { reportError?: boolean; throwOnError?: boolean }) => Promise<unknown>;
  subscribeApi?: CameraSubscribe;
  connected?: boolean;
};
export type CameraPlaybackFailure = 'denied' | 'unavailable' | 'unverified';
export const CAMERA_NATIVE_TYPES = [
  'camera/capabilities', 'camera/stream', 'camera/webrtc/get_client_config',
  'camera/webrtc/offer', 'camera/webrtc/candidate',
] as const;
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const exact = (value: Record<string, unknown>, required: string[], optional: string[] = []) => required.every(key => key in value)
  && Object.keys(value).every(key => required.includes(key) || optional.includes(key));

/** Narrow mirror of the authenticated HA camera API; never accepts a URL or account token. */
export function isCameraNativeMessage(value: unknown): value is Record<string, unknown> {
  if (!record(value) || typeof value.type !== 'string' || typeof value.entity_id !== 'string'
    || !/^camera\.[a-z0-9_]+$/.test(value.entity_id)) return false;
  if (value.type === 'camera/capabilities' || value.type === 'camera/webrtc/get_client_config') return exact(value, ['type', 'entity_id']);
  if (value.type === 'camera/stream') return exact(value, ['type', 'entity_id'], ['format']) && (value.format === undefined || value.format === 'hls');
  if (value.type === 'camera/webrtc/offer') return exact(value, ['type', 'entity_id', 'offer'])
    && typeof value.offer === 'string' && value.offer.length > 0 && value.offer.length <= 262144;
  if (value.type !== 'camera/webrtc/candidate' || !exact(value, ['type', 'entity_id', 'session_id', 'candidate'])
    || typeof value.session_id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value.session_id) || !record(value.candidate)) return false;
  const c = value.candidate;
  return exact(c, ['candidate'], ['sdpMid', 'sdpMLineIndex', 'usernameFragment'])
    && typeof c.candidate === 'string' && c.candidate.length <= 16384
    && (c.sdpMid == null || typeof c.sdpMid === 'string' && c.sdpMid.length <= 256)
    && (c.sdpMLineIndex == null || Number.isInteger(c.sdpMLineIndex) && Number(c.sdpMLineIndex) >= 0 && Number(c.sdpMLineIndex) <= 65535)
    && (c.usernameFragment == null || typeof c.usernameFragment === 'string' && c.usernameFragment.length <= 256);
}
