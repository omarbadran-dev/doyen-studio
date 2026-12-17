import { useEffect, useState } from 'react';

const read = (): string => window.location.hash.replace(/^#/, '') || '/';

/** Tiny hash router: "#/services" -> "/services". Enough for a four-page site, no dependency. */
export function useHashRoute(): string {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
