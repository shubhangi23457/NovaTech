import { useState } from 'react';
import { useCamera } from '../hooks/useCamera.js';

/**
 * Live camera preview inside a dialog: Capture -> review -> "Use this photo" / Retake.
 * The parent renders this only while its Modal is open, so closing the dialog unmounts it
 * and useCamera stops the camera stream.
 */
export default function CameraCapture({ onCapture, onCancel }) {
  const { videoRef, status, error, flip, capture, retry } = useCamera();
  const [shot, setShot] = useState('');
  const [failed, setFailed] = useState('');

  const takePhoto = () => {
    try {
      const url = capture();
      if (!url) { setFailed('The camera is not ready yet. Wait a second and try again.'); return; }
      setFailed('');
      setShot(url);
    } catch {
      setFailed('Could not capture that photo. Please try again.');
    }
  };

  return (
    <div className="camera-box">
      <div className="camera-stage">
        {/* the video stays mounted (hidden after capture) so the stream is not restarted for a retake */}
        <video ref={videoRef} playsInline muted autoPlay aria-label="Live camera preview" className={shot ? 'hidden' : ''} />
        {shot && <img src={shot} alt="Captured product" />}
        {status === 'starting' && !shot && <p className="camera-overlay">Starting camera…</p>}
        {status === 'error' && !shot && <p className="camera-overlay camera-error" role="alert">{error}</p>}
      </div>
      {failed && <p className="field-error" role="alert">{failed}</p>}
      <div className="camera-actions">
        {shot ? (
          <>
            <button type="button" className="button button-outline" onClick={() => setShot('')}>Retake</button>
            <button type="button" className="button button-lime" onClick={() => onCapture(shot)}>Use this photo</button>
          </>
        ) : (
          <>
            <button type="button" className="button button-outline" onClick={onCancel}>Cancel</button>
            {status === 'error' && <button type="button" className="button button-outline" onClick={retry}>Try again</button>}
            <button type="button" className="button button-outline" onClick={flip} disabled={status !== 'live'}>Switch camera</button>
            <button type="button" className="button button-lime" onClick={takePhoto} disabled={status !== 'live'}>📷 Capture</button>
          </>
        )}
      </div>
    </div>
  );
}
