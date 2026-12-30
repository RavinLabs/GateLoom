import { useEffect, useState } from 'react';
import { getLatestRelease } from './github';

/**
 * Returns the latest published GitHub Release tag (e.g. "v0.82.1").
 * Deduplicates requests and caches for 5 minutes via `getLatestRelease()`.
 */
export function useLatestVersion(): string | null {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getLatestRelease().then((rel) => {
      if (active && rel?.tag_name) setVersion(rel.tag_name);
    });
    return () => {
      active = false;
    };
  }, []);

  return version;
}
