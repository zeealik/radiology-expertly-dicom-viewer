// Workbox is bundled from node_modules (not importScripts from Google's CDN): that
// host is unreachable from some networks, and when it fails the worker never
// installs, which silently turned the whole DICOM cache off.
import { clientsClaim } from 'workbox-core';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { fetchDicom, isDicomRequest } from './serviceWorker/dicomPixelCache';

// Caches written by earlier versions of this worker. The precache alone held about
// 160 MB of bundles, wasm and source maps the viewer never loads.
// `radiology-viewer-assets-v1` held the app's own bundles, served cache-first. With
// the bundles coming from that cache the app stopped part-way through start-up
// (black page, no error) on every load after the first, so the route is gone and the
// cache is dropped on activation. The browser's HTTP cache serves the bundles.
const LEGACY_CACHE_NAMES = [
  'radiology-dicom-pixels-v2',
  'radiology-dicom-responses-v1',
  'static-resources',
  'radiology-viewer-assets-v1',
];
const LEGACY_CACHE_PREFIXES = ['workbox-precache'];

// Precaching is deliberately off. It downloaded the whole build on first visit and
// again on every deploy, competing with DICOM downloads, and on a slow link the
// install could fail outright. The app's own files are never served by this worker.
// The manifest reference must stay so InjectManifest has its injection point.
void self.__WB_MANIFEST;

self.skipWaiting();
clientsClaim();

registerRoute(isDicomRequest, fetchDicom);

registerRoute(
  /^https:\/\/fonts\.googleapis\.com/,
  new StaleWhileRevalidate({ cacheName: 'google-fonts-stylesheets' })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com/,
  new CacheFirst({
    cacheName: 'google-fonts-webfonts',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxAgeSeconds: 60 * 60 * 24 * 365, maxEntries: 30 }),
    ],
  })
);

async function deleteLegacyCaches() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter(
        name =>
          LEGACY_CACHE_NAMES.includes(name) ||
          LEGACY_CACHE_PREFIXES.some(prefix => name.startsWith(prefix))
      )
      .map(name => caches.delete(name))
  );
}

self.addEventListener('activate', event => {
  let timer;
  // The old IndexedDB held DICOM request URLs as its keys.
  self.indexedDB?.deleteDatabase('radiology-dicom-pixels');
  const maintenance = deleteLegacyCaches().catch(error =>
    console.warn('DICOM cache maintenance', error)
  );
  // Activation must finish even when the browser's storage process is stuck;
  // otherwise the worker never starts handling requests for the new viewer.
  event.waitUntil(
    Promise.race([
      maintenance,
      new Promise(resolve => {
        timer = setTimeout(resolve, 1000);
      }),
    ]).finally(() => clearTimeout(timer))
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
