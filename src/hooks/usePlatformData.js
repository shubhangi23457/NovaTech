import { useCallback, useEffect, useState } from 'react';
import { readPlatformData } from '../services/platformStore.js';

export function usePlatformData() {
  const [data, setData] = useState(() => readPlatformData());

  const refresh = useCallback(() => {
    setData(readPlatformData());
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (!e.key || e.key === 'novatech-platform-data') refresh();
    };
    window.addEventListener('novatech:platform-updated', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('novatech:platform-updated', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  return { data, refresh };
}
