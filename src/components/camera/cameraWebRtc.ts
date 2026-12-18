import { cameraPlaybackFailure } from './cameraPlaybackUrls';
import type { CameraNativeApi, CameraPlaybackFailure, CameraUnsubscribe } from './cameraNativeProtocol';

/** HA's signaling protocol on its existing authenticated session. Receives only; no microphone. */
export function startCameraWebRtc(api: CameraNativeApi, entityId: string, video: HTMLVideoElement, onFailure: (failure: CameraPlaybackFailure) => void, onInterrupted?: () => void) {
  let closed = false, failed = false, peer: RTCPeerConnection | undefined, media: MediaStream | undefined;
  let unsubscribe: CameraUnsubscribe | undefined, sessionId: string | undefined;
  const localCandidates: RTCIceCandidateInit[] = [];
  const remoteCandidates: RTCIceCandidateInit[] = [];
  const trackListeners: Array<() => void> = [];
  const releaseSubscription = (off: CameraUnsubscribe) => { try { void Promise.resolve(off()).catch(() => undefined); } catch { /* Already disconnected. */ } };
  let events = Promise.resolve();
  const stop = () => {
    if (closed) return; closed = true;
    if (unsubscribe) releaseSubscription(unsubscribe);
    trackListeners.splice(0).forEach(remove => remove());
    if (peer) {
      peer.ontrack = null; peer.onicecandidate = null; peer.onconnectionstatechange = null;
      peer.getReceivers().forEach(receiver => receiver.track?.stop());
      peer.close();
    }
    media?.getTracks().forEach(track => track.stop());
    video.pause(); video.srcObject = null;
  };
  const fail = (error?: unknown) => {
    if (closed || failed) return; failed = true;
    stop(); onFailure(cameraPlaybackFailure(error));
  };
  const sendCandidate = (candidate: RTCIceCandidateInit) => {
    if (closed || !sessionId) return;
    void api.callApi({ type: 'camera/webrtc/candidate', entity_id: entityId, session_id: sessionId, candidate }, { reportError: false, throwOnError: true }).catch(fail);
  };
  void (async () => {
    try {
      if (!api.subscribeApi || typeof RTCPeerConnection === 'undefined') throw new Error('unavailable');
      const config = await api.callApi({ type: 'camera/webrtc/get_client_config', entity_id: entityId }, { reportError: false, throwOnError: true }) as { configuration?: RTCConfiguration; dataChannel?: string } | null;
      if (closed) return;
      if (!config || typeof config.configuration !== 'object') throw new Error('unavailable');
      peer = new RTCPeerConnection(config.configuration);
      media = new MediaStream();
      if (typeof config.dataChannel === 'string' && config.dataChannel.length <= 128) peer.createDataChannel(config.dataChannel);
      peer.ontrack = event => {
        if (closed || !media) { event.track.stop(); return; }
        media.addTrack(event.track); video.srcObject = media;
        const ended = () => { if (!closed && event.track.kind === 'video') fail(); };
        event.track.addEventListener?.('ended', ended);
        trackListeners.push(() => event.track.removeEventListener?.('ended', ended));
        void video.play().catch(() => fail());
      };
      peer.onconnectionstatechange = () => {
        if (peer?.connectionState === 'failed' || peer?.connectionState === 'closed') fail();
        else if (peer?.connectionState === 'disconnected') onInterrupted?.();
      };
      peer.onicecandidate = event => {
        if (closed || !event.candidate) return;
        const candidate = event.candidate.toJSON();
        if (sessionId) sendCandidate(candidate);
        else if (localCandidates.length < 64) localCandidates.push(candidate);
      };
      peer.addTransceiver('video', { direction: 'recvonly' });
      peer.addTransceiver('audio', { direction: 'recvonly' });
      const offer = await peer.createOffer();
      if (closed) return;
      await peer.setLocalDescription(offer);
      if (closed || !peer.localDescription?.sdp) return;
      const off = await api.subscribeApi<Record<string, unknown>>({ type: 'camera/webrtc/offer', entity_id: entityId, offer: peer.localDescription.sdp }, event => {
        events = events.then(async () => {
          if (closed || !peer) return;
          if (event.type === 'session' && typeof event.session_id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(event.session_id)) {
            sessionId = event.session_id;
            localCandidates.splice(0).forEach(sendCandidate);
          } else if (event.type === 'answer' && typeof event.answer === 'string') {
            await peer.setRemoteDescription({ type: 'answer', sdp: event.answer });
            for (const candidate of remoteCandidates.splice(0)) {
              if (closed) break;
              await peer.addIceCandidate(candidate);
            }
          } else if (event.type === 'candidate' && event.candidate && typeof event.candidate === 'object') {
            const candidate = event.candidate as RTCIceCandidateInit;
            const normalized = { ...candidate, ...(candidate.sdpMid == null && candidate.sdpMLineIndex == null ? { sdpMid: '0' } : {}) };
            if (peer.remoteDescription) await peer.addIceCandidate(normalized);
            else if (remoteCandidates.length < 64) remoteCandidates.push(normalized);
          } else if (event.type === 'error') fail({ code: event.code });
        }).catch(fail);
      });
      if (closed) releaseSubscription(off);
      else unsubscribe = off;
    } catch (error) { fail(error); }
  })();
  return stop;
}
