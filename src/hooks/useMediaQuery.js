import { useEffect, useState } from 'react';

/**
 * true while the screen matches a CSS media query, e.g. useMediaQuery('(min-width: 1024px)').
 * `fallback` is used where matchMedia does not exist (old browsers, tests).
 */
export function useMediaQuery(query, fallback = true) {
  const supported = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  const [matches, setMatches] = useState(() => (supported ? window.matchMedia(query).matches : fallback));
  useEffect(() => {
    if (!supported) return undefined;
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query, supported]);
  return matches;
}
