/** Always re-authorize imaging requests, including on shared workstations. */
export function isDicomRequest({ request, url }) {
  if (request.method !== 'GET') return false;
  return /\/(?:dicom-web|wado)(?:\/|$)/i.test(url.pathname);
}

export function fetchDicom({ request }) {
  return fetch(request, { cache: 'no-store' });
}
