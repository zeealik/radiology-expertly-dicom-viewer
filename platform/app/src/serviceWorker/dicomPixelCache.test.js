/** @jest-environment node */
import { createDicomPixelCache } from './dicomPixelCache';

const request = () =>
  new Request('https://dicom.example/dicom-web/studies/1/series/2/instances/3/frames/1');
const makeCache = () =>
  createDicomPixelCache({
    cacheName: 'pixels',
    dbName: 'pixels',
    origins: ['https://dicom.example'],
  });
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('DICOM pixel delivery when browser storage is unavailable', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    global.caches = { open: jest.fn() };
    global.fetch = jest.fn(async () => new Response('pixels'));
  });
  afterEach(() => {
    jest.useRealTimers();
    delete global.caches;
    delete global.indexedDB;
    jest.restoreAllMocks();
  });

  it('delivers pixels when CacheStorage rejects', async () => {
    caches.open.mockRejectedValue(new Error('Storage unavailable'));
    expect(await (await makeCache().respond(request())).text()).toBe('pixels');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each(['open', 'match'])(
    'bypasses a stalled cache %s and backs off storage reads',
    async operation => {
      const match = jest.fn(async () => undefined);
      caches.open.mockResolvedValue({ match });
      if (operation === 'open') caches.open.mockReturnValue(new Promise(() => {}));
      else match.mockReturnValue(new Promise(() => {}));
      const cache = makeCache();
      let response;
      cache.respond(request()).then(value => {
        response = value;
      });
      await flush();
      jest.advanceTimersByTime(300);
      await flush();
      expect(response).toBeDefined();
      expect(await response.text()).toBe('pixels');
      const calls = caches.open.mock.calls.length;
      await cache.respond(request());
      expect(caches.open).toHaveBeenCalledTimes(calls);
    }
  );

  it('shares the network response without waiting for an IndexedDB write', async () => {
    caches.open.mockResolvedValue({ match: jest.fn(async () => undefined) });
    global.indexedDB = { open: jest.fn(() => ({})) };
    let finishNetwork;
    fetch.mockImplementation(
      () =>
        new Promise(resolve => {
          finishNetwork = resolve;
        })
    );
    const cache = makeCache();
    const first = cache.respond(request());
    await flush();
    let shared;
    const second = cache.respond(request()).then(value => {
      shared = value;
    });
    await flush();
    finishNetwork(new Response('pixels'));
    await first;
    await flush();
    expect(shared).toBeDefined();
    expect(await shared.text()).toBe('pixels');
    await second;
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('serves a fresh cached frame without a network request', async () => {
    caches.open.mockResolvedValue({
      match: jest.fn(
        async () =>
          new Response('cached pixels', { headers: { 'x-re-cached-at': String(Date.now()) } })
      ),
    });
    const response = await makeCache().respond(request());
    expect(await response.text()).toBe('cached pixels');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shares a download after the first caller has started consuming its body', async () => {
    caches.open.mockResolvedValue({ match: jest.fn(async () => undefined) });
    global.indexedDB = { open: jest.fn(() => ({})) };
    let stream;
    fetch.mockResolvedValue(
      new Response(
        new ReadableStream({
          start(controller) {
            stream = controller;
          },
        })
      )
    );
    const cache = makeCache();
    const first = await cache.respond(request());
    const reader = first.body.getReader();
    stream.enqueue(new TextEncoder().encode('pixels'));
    await reader.read();
    const second = await cache.respond(request());
    expect(fetch).toHaveBeenCalledTimes(1);
    stream.close();
    expect(await second.text()).toBe('pixels');
    await reader.read();
  });

  it('does not share an in-flight request across different authorization headers', async () => {
    caches.open.mockResolvedValue({ match: jest.fn(async () => undefined) });
    fetch.mockResolvedValue(new Response('denied', { status: 403 }));
    const cache = makeCache();
    const first = new Request(request(), { headers: { Authorization: 'Bearer one' } });
    const second = new Request(request(), { headers: { Authorization: 'Bearer two' } });
    const responses = await Promise.all([cache.respond(first), cache.respond(second)]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(responses.map(response => response.status)).toEqual([403, 403]);
  });

  it('releases queued storage work and stops buffering bodies after a write stalls', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    caches.open.mockResolvedValue({ match: jest.fn(async () => undefined) });
    global.indexedDB = { open: jest.fn(() => ({})) };
    const response = {
      status: 200,
      type: 'basic',
      headers: new Headers(),
      clone: () => response,
      blob: jest.fn(async () => new Blob(['pixels'])),
    };
    fetch.mockResolvedValue(response);
    let storageWork;
    const cache = makeCache();
    await cache.respond(request(), {
      waitUntil: work => {
        storageWork = work;
      },
    });
    await flush();
    jest.advanceTimersByTime(2000);
    await storageWork;
    await cache.respond(request());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(response.blob).toHaveBeenCalledTimes(1);
  });
});
