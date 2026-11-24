/** @jest-environment node */
jest.mock('workbox-core', () => ({ clientsClaim: jest.fn() }));
jest.mock('workbox-routing', () => ({ registerRoute: jest.fn() }));
jest.mock('workbox-strategies', () => ({ CacheFirst: jest.fn(), StaleWhileRevalidate: jest.fn() }));
jest.mock('workbox-expiration', () => ({ ExpirationPlugin: jest.fn() }));
jest.mock('workbox-cacheable-response', () => ({ CacheableResponsePlugin: jest.fn() }));
jest.mock('./dicomPixelCache', () => ({
  createDicomPixelCache: () => ({ maintain: () => new Promise(() => {}) }),
}));

it('activates within one second even when browser storage never responds', async () => {
  jest.useFakeTimers();
  let activate;
  global.self = {
    skipWaiting: jest.fn(),
    addEventListener: (type, handler) => {
      if (type === 'activate') activate = handler;
    },
  };
  global.caches = { keys: () => new Promise(() => {}) };
  require('../service-worker');
  let completion;
  activate({
    waitUntil: promise => {
      completion = promise;
    },
  });
  jest.advanceTimersByTime(1000);
  await expect(completion).resolves.toBeUndefined();
  delete global.self;
  delete global.caches;
  jest.useRealTimers();
});
