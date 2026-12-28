const STORAGE_KEY = 'ohif.seriesNames';

function parseNames(value: string | null): Map<string, string> {
  try {
    const names = JSON.parse(value || '{}');
    if (!names || typeof names !== 'object' || Array.isArray(names)) {
      return new Map();
    }
    return new Map(
      Object.entries(names).filter((entry): entry is [string, string] => {
        return typeof entry[1] === 'string';
      })
    );
  } catch {
    return new Map();
  }
}

/**
 * The names the case's author gave its series, sent in the launch URL's hash.
 * They are read once as the viewer starts, before the route strips the hash, and
 * kept for a reload. Launches for candidates and beta testers never carry any.
 */
function readLaunchNames(): Map<string, string> {
  if (typeof window === 'undefined' || !window.location) {
    return new Map();
  }
  const hash = new URLSearchParams((window.location.hash || '').slice(1));
  const studies = new URLSearchParams(window.location.search || '').getAll('StudyInstanceUIDs');
  const key = `${STORAGE_KEY}:${studies.join(',')}`;
  try {
    // Only a launch carries a token; without one this is a reload.
    if (!hash.has('token') && !hash.has('seriesNames')) {
      return parseNames(window.sessionStorage.getItem(key));
    }
    window.sessionStorage.setItem(key, hash.get('seriesNames') || '');
  } catch {
    // The names still show for this load when storage is unavailable.
  }
  return parseNames(hash.get('seriesNames'));
}

const launchNames = readLaunchNames();

/** The author's name for a series, or an empty string when it has none. */
export function getSeriesName(seriesInstanceUID?: string): string {
  return launchNames.get(seriesInstanceUID) ?? '';
}
