import React, { useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import { isCameraHlsResource, resolveCameraHlsUrl, cameraPlaybackFailure } from './cameraPlaybackUrls';
import type { CameraNativeApi, CameraPlaybackFailure } from './cameraNativeProtocol';
import { startCameraWebRtc } from './cameraWebRtc';

type Props = {
  api: CameraNativeApi; entityId: string; resolveAssetUrl: (value: string) => string | undefined;
  refresh: number; muted: boolean; paused: boolean;
  onFrame: () => void; onFailure: (failure: CameraPlaybackFailure) => void;
  onStalled?: () => void;
};

/** Video uses the same camera-frame as the existing viewer. No auth tokens or SDP are logged. */
export default function NativeCameraVideo(props: Props) {
  const rtcVideo = useRef<HTMLVideoElement | null>(null), hlsVideo = useRef<HTMLVideoElement | null>(null);
  const hls = useRef<Hls | null>(null);
  const callbacks = useRef(props); callbacks.current = props;
  const [winner, setWinner] = useState<'rtc' | 'hls' | null>(null);
  useEffect(() => {
    const rtc = rtcVideo.current!, video = hlsVideo.current!;
    let disposed = false, completed = false, rtcFailed = true, hlsFailed = true;
    let rtcStop: (() => void) | undefined, hlsStarted = false, rtcReady = false, hlsRetired = false;
    let verifyingNativeError = false;
    let selected: 'rtc' | 'hls' | undefined, lastProgress = Date.now(), lastPosition = -1, lastFrames = -1;
    let hlsTimer: ReturnType<typeof setTimeout> | undefined;
    const disposers: Array<() => void> = [];
    const presented = new Map<HTMLVideoElement, number>();
    for (const element of [rtc, video]) {
      if (typeof element.requestVideoFrameCallback !== 'function') continue;
      presented.set(element, 0);
      let id = 0;
      const tick = () => { if (disposed) return; presented.set(element, (presented.get(element) ?? 0) + 1); id = element.requestVideoFrameCallback(tick); };
      id = element.requestVideoFrameCallback(tick);
      disposers.push(() => element.cancelVideoFrameCallback?.(id));
    }
    setWinner(null);
    const releaseHls = () => {
      hls.current?.destroy(); hls.current = null;
      video.pause(); video.removeAttribute('src'); video.load();
    };
    const cleanup = () => {
      if (disposed) return; disposed = true;
      clearTimeout(firstFrameTimer); clearTimeout(hlsTimer);
      clearInterval(progressTimer);
      rtcStop?.(); releaseHls(); disposers.forEach(dispose => dispose());
    };
    const fail = (failure: CameraPlaybackFailure = verifyingNativeError ? 'unverified' : 'unavailable') => {
      if (disposed || completed) return; completed = true;
      cleanup(); callbacks.current.onFailure(failure);
    };
    const maybeFailed = () => { if (rtcFailed && hlsFailed) fail(); };
    const frame = (type: 'rtc' | 'hls', element: HTMLVideoElement) => {
      if (disposed || element.videoWidth === 0 || element.videoHeight === 0 || (type === 'hls' && rtcReady)) return;
      clearTimeout(firstFrameTimer);
      if (type === 'rtc' && !rtcReady) { rtcReady = true; hlsRetired = true; verifyingNativeError = false; clearTimeout(hlsTimer); releaseHls(); }
      if (selected !== type) { lastPosition = -1; lastFrames = -1; }
      selected = type; lastProgress = Date.now();
      setWinner(type); callbacks.current.onFrame();
    };
    const rtcFrame = () => frame('rtc', rtc), hlsFrame = () => frame('hls', video);
    rtc.addEventListener('loadeddata', rtcFrame); rtc.addEventListener('playing', rtcFrame);
    video.addEventListener('loadeddata', hlsFrame); video.addEventListener('playing', hlsFrame);
    const interrupted = (type: 'rtc' | 'hls') => { if (!disposed && selected === type) callbacks.current.onStalled?.(); };
    const rtcWaiting = () => interrupted('rtc'), hlsWaiting = () => interrupted('hls');
    for (const [element, waiting] of [[rtc, rtcWaiting], [video, hlsWaiting]] as const) {
      for (const name of ['waiting', 'stalled', 'pause']) element.addEventListener(name, waiting);
      disposers.push(() => { for (const name of ['waiting', 'stalled', 'pause']) element.removeEventListener(name, waiting); });
    }
    const rtcEnded = () => { if (!disposed) { interrupted('rtc'); fail(); } };
    rtc.addEventListener('ended', rtcEnded); disposers.push(() => rtc.removeEventListener('ended', rtcEnded));
    disposers.push(() => {
      rtc.removeEventListener('loadeddata', rtcFrame); rtc.removeEventListener('playing', rtcFrame);
      video.removeEventListener('loadeddata', hlsFrame); video.removeEventListener('playing', hlsFrame);
    });
    const firstFrameCheck = () => { if (callbacks.current.paused) firstFrameTimer = setTimeout(firstFrameCheck, 60_000); else fail(); };
    let firstFrameTimer = setTimeout(firstFrameCheck, 60_000);
    const progressTimer = setInterval(() => {
      if (disposed || !selected) return;
      const current = selected === 'rtc' ? rtc : video;
      const quality = current.getVideoPlaybackQuality?.();
      const frames = presented.get(current) ?? (quality ? quality.totalVideoFrames - (quality.droppedVideoFrames ?? 0) : undefined);
      const progress = typeof frames === 'number' && frames !== lastFrames;
      if (callbacks.current.paused) { lastProgress = Date.now(); lastPosition = current.currentTime; lastFrames = frames ?? -1; return; }
      if (!current.paused && progress && current.videoWidth > 0) {
        lastProgress = Date.now(); lastPosition = current.currentTime; lastFrames = frames ?? -1;
        callbacks.current.onFrame();
      } else if (Date.now() - lastProgress >= 60_000) fail();
      else if (Date.now() - lastProgress >= 30_000) callbacks.current.onStalled?.();
    }, 5000);
    const startHls = async () => {
      if (disposed || rtcReady || hlsStarted) return; hlsStarted = true;
      let jsStarted = false;
      const hlsFailure = (error?: unknown) => {
        if (disposed || hlsRetired) return;
        if (cameraPlaybackFailure(error) === 'denied') { fail('denied'); return; }
        callbacks.current.onStalled?.();
        hlsFailed = true; releaseHls(); maybeFailed();
      };
      try {
        const response = await props.api.callApi({ type: 'camera/stream', entity_id: props.entityId, format: 'hls' }, { reportError: false, throwOnError: true }) as { url?: unknown } | null;
        if (disposed || rtcReady) return;
        const url = resolveCameraHlsUrl(response?.url, props.resolveAssetUrl, window.location.origin);
        if (!url) throw new Error('unavailable');
        const startJs = async () => {
          if (disposed || rtcReady || jsStarted) return; jsStarted = true;
          try {
            // Browsers without native HLS need MSE. This chunk is fetched only for that fallback.
            const { default: HlsPlayer, FetchLoader } = await import('./cameraHls');
            if (disposed || rtcReady) return;
            if (!HlsPlayer.isSupported()) { if (checking) fail('unverified'); else hlsFailure(); return; }
            video.removeAttribute('src'); video.load();
            const policy = { default: { maxTimeToFirstByteMs: 30000, maxLoadTimeMs: 45000, timeoutRetry: null, errorRetry: null } };
            const player = new HlsPlayer({
              enableWorker: false,
              loader: FetchLoader, manifestLoadPolicy: policy, playlistLoadPolicy: policy, fragLoadPolicy: policy, keyLoadPolicy: policy,
              fetchSetup: (context, init) => {
                if (!isCameraHlsResource(context.url, url)) throw new Error('Untrusted camera resource');
                return new Request(context.url, { ...init, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
              },
            });
            hls.current = player;
            player.on(HlsPlayer.Events.ERROR, (_event, data) => {
              if (disposed || hlsRetired) return;
              const status = data.response?.code;
              if (status === 401 || status === 403) hlsFailure({ code: 'access_denied' });
              else if (data.fatal && data.type === 'networkError' && !(typeof status === 'number' && status >= 200 && status < 600)) fail('unverified');
              else if (data.fatal) hlsFailure();
            });
            player.attachMedia(video); player.loadSource(url);
            void video.play().catch(hlsFailure);
          } catch (error) { hlsFailure(error); }
        };
        let checking = false;
        const nativeError = async () => {
          if (disposed || hlsRetired || checking) return; checking = true; verifyingNativeError = true;
          interrupted('hls'); video.pause(); video.removeAttribute('src');
          const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 8000);
          disposers.push(() => { clearTimeout(timeout); controller.abort(); });
          try {
            // MediaError has no HTTP status. Revalidate permission and inspect only
            // this HA-issued playlist once before any alternative media request.
            await props.api.callApi({ type: 'camera/capabilities', entity_id: props.entityId }, { reportError: false, throwOnError: true });
            if (disposed || hlsRetired) return;
            const response = await fetch(url, { signal: controller.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' });
            void response.body?.cancel().catch(() => undefined);
            if (disposed || hlsRetired) return;
            if (response.status === 401 || response.status === 403) { hlsFailure({ code: 'access_denied' }); return; }
            verifyingNativeError = false;
            if (!response.ok) { fail('unverified'); return; }
            await startJs();
          } catch (error) {
            if (!disposed && !hlsRetired) fail(cameraPlaybackFailure(error) === 'denied' ? 'denied' : 'unverified');
          } finally { clearTimeout(timeout); }
        };
        const onError = () => { if (!jsStarted) void nativeError(); else hlsFailure(); };
        video.addEventListener('error', onError); disposers.push(() => video.removeEventListener('error', onError));
        const onEnded = () => { if (!hlsRetired) hlsFailure(); };
        video.addEventListener('ended', onEnded); disposers.push(() => video.removeEventListener('ended', onEnded));
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = url;
          void video.play().catch(() => { void nativeError(); });
        } else await startJs();
      } catch (error) { hlsFailure(error); }
    };
    void (async () => {
      try {
        const result = await props.api.callApi({ type: 'camera/capabilities', entity_id: props.entityId }, { reportError: false, throwOnError: true }) as { frontend_stream_types?: unknown } | null;
        if (disposed) return;
        const types = result && Array.isArray(result.frontend_stream_types) ? result.frontend_stream_types : ['hls'];
        const rtcSupported = types.includes('web_rtc') && Boolean(props.api.subscribeApi) && typeof RTCPeerConnection !== 'undefined';
        const hlsSupported = types.includes('hls');
        rtcFailed = !rtcSupported; hlsFailed = !hlsSupported;
        if (rtcSupported) {
          rtcStop = startCameraWebRtc(props.api, props.entityId, rtc, failure => {
            if (disposed) return;
            if (failure === 'denied') { fail('denied'); return; }
            if (rtcReady) { fail(); return; }
            rtcFailed = true;
            if (hlsSupported) void startHls();
            maybeFailed();
          }, () => { callbacks.current.onStalled?.(); });
          const rtcDeadline = setTimeout(() => {
            if (disposed || rtcReady) return;
            rtcStop?.(); rtcFailed = true; maybeFailed();
          }, 45_000);
          disposers.push(() => clearTimeout(rtcDeadline));
        }
        if (hlsSupported) {
          if (rtcSupported) hlsTimer = setTimeout(() => { void startHls(); }, 2500);
          else void startHls();
        }
        maybeFailed();
      } catch (error) {
        if (disposed) return;
        if (cameraPlaybackFailure(error) === 'denied') fail('denied');
        else { hlsFailed = false; void startHls(); }
      }
    })();
    return cleanup;
  }, [props.api.callApi, props.api.subscribeApi, props.entityId, props.refresh, props.resolveAssetUrl]);

  useEffect(() => {
    for (const video of [rtcVideo.current, hlsVideo.current]) {
      if (!video) continue;
      video.muted = props.muted;
      if (props.paused) video.pause();
      else if (video.src || video.srcObject) void video.play().catch(() => undefined);
    }
    if (props.paused) hls.current?.stopLoad(); else hls.current?.startLoad();
  }, [props.paused, props.muted, winner]);
  return <>
    <video ref={rtcVideo} autoPlay muted={props.muted} playsInline aria-label="WebRTC" className={`absolute inset-0 h-full w-full object-cover ${winner === 'rtc' ? '' : 'invisible'}`} />
    <video ref={hlsVideo} autoPlay muted={props.muted} playsInline aria-label="HLS" className={`absolute inset-0 h-full w-full object-cover ${winner === 'hls' ? '' : 'invisible'}`} />
  </>;
}
