import { useEffect, useState } from 'react';

/** Thin bar shown when the browser goes offline (the service worker keeps visited pages available). */
export default function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  if (online) return null;
  return <div className="offline-banner" role="status">You are offline. Pages you have already opened still work; new products and checkout need a connection.</div>;
}
