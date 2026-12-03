import { useCallback, useEffect, useRef, useState } from 'react';
import { drawToDataUrl } from '../utils/image.js';

/** Maps the browser's camera errors to messages a seller can act on. */
export function describeCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera permission was blocked. Allow camera access in your browser settings, or upload a photo instead.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device. You can upload a photo instead.';
  if (name === 'NotReadableError') return 'The camera is being used by another app. Close it and try again.';
  return 'The camera could not be started. You can upload a photo instead.';
}

/**
 * Camera hook: starts a getUserMedia stream, attaches it to `videoRef`, captures a still frame,
 * and ALWAYS stops the stream again on unmount / flip / stop so the camera light turns off.
 * status: 'idle' | 'starting' | 'live' | 'error'
 */
export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const requestRef = useRef(0); // identifies the latest start() so stale getUserMedia results can be dropped
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [facing, setFacing] = useState('environment'); // back camera first (phones)

  const stop = useCallback(() => {
    requestRef.current += 1;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const start = useCallback(async (mode) => {
    stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setError('Camera access needs a secure (https) page and a supported browser. You can upload a photo instead.');
      return;
    }
    const id = requestRef.current;
    setStatus('starting');
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: mode }, width: { ideal: 1280 } }, audio: false });
      if (id !== requestRef.current) { stream.getTracks().forEach((t) => t.stop()); return; } // closed / restarted while waiting
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) { stream.getTracks().forEach((t) => t.stop()); return; } // unmounted while waiting
      video.srcObject = stream;
      await video.play().catch(() => {}); // autoplay can reject; the video still shows frames
      setStatus('live');
    } catch (err) {
      if (id !== requestRef.current) return;
      setStatus('error');
      setError(describeCameraError(err));
    }
  }, [stop]);

  useEffect(() => {
    start(facing);
    return stop;
  }, [facing, start, stop]);

  const flip = useCallback(() => setFacing((f) => (f === 'environment' ? 'user' : 'environment')), []);

  /** Returns a compressed JPEG data URL of the current frame, or null if the camera is not ready. */
  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    return drawToDataUrl(video, video.videoWidth, video.videoHeight);
  }, []);

  return { videoRef, status, error, facing, flip, capture, retry: () => start(facing) };
}
