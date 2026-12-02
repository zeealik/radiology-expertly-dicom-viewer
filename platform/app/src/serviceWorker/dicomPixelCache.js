import { readProtectedMedia } from './protected-media-cache';

/** Always re-authorize imaging requests, including on shared workstations. */
export function isDicomRequest({ request, url }) {
  if (request.method !== 'GET') return false;
  return /\/(?:dicom-web|wado)(?:\/|$)/i.test(url.pathname);
}

export function fetchDicom({ request, event }) {
  const url = new URL(request.url);
  const trusted =
    url.origin === globalThis.location?.origin ||
    url.origin === 'https://api.radiologyexpertly.com';
  if (
    trusted &&
    request.method === 'GET' &&
    request.headers.has('Authorization') &&
    !request.headers.has('Range') &&
    !url.search &&
    /^\/dicom-web\/studies\/[\d.]+\/series\/[\d.]+\/instances\/[\d.]+\/frames\/\d+\/?$/.test(
      url.pathname
    )
  ) {
    const identity = JSON.stringify([url.href, request.headers.get('Accept')]);
    return readProtectedMedia(
      identity,
      offer => {
        const headers = new Headers(request.headers);
        if (offer) headers.set('X-Media-Cache', offer);
        return fetch(request, { headers, cache: 'no-store' });
      },
      task => event.waitUntil(task)
    );
  }
  return fetch(request, { cache: 'no-store' });
}
