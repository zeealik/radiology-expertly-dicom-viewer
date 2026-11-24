/** @jest-environment jsdom */
import StudyPrefetcherService from './StudyPrefetcherService';

jest.mock('../ViewportGridService', () => ({ EVENTS: {} }));

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function harness() {
  const displaySet = { displaySetInstanceUID: 'series' };
  const service: any = new StudyPrefetcherService({
    servicesManager: {
      services: { displaySetService: { getActiveDisplaySets: () => [displaySet] } },
    } as any,
    extensionManager: {
      getActiveDataSource: () => [{ getImageIdsForDisplaySet: () => ['a', 'b', 'c'] }],
    } as any,
    configuration: { enabled: true, preloadAllDisplaySets: true } as any,
  });
  const requests = [];
  const resolvers = new Map();
  service.cache = { isImageCached: () => false };
  service.imageLoadPoolManager = {
    addRequest: fn => requests.push(fn),
    clearRequestStack: jest.fn(),
  };
  service.imageLoader = {
    loadAndCacheImage: jest.fn(id => new Promise(resolve => resolvers.set(id, resolve))),
  };
  service._startPrefetching();
  return { service, requests, resolvers };
}

it('keeps progress pending until decoded frames settle and limits background work', async () => {
  const { service, requests, resolvers } = harness();
  expect(requests).toHaveLength(2);
  expect(service.getAggregateLoadingProgress()).toMatchObject({
    loadedImages: 0,
    totalImages: 3,
    isComplete: false,
  });
  const first = requests[0]();
  resolvers.get('a')({});
  await first;
  await flush();
  expect(requests).toHaveLength(3);
  expect(service.getAggregateLoadingProgress()).toMatchObject({
    loadedImages: 1,
    isComplete: false,
  });
  service._stopPrefetching();
});

it('counts a recovered frame once and removes its earlier failure', () => {
  const { service } = harness();
  service._moveImageIdToFailedSet('a');
  service._moveImageIdToLoadedSet('a');
  service._moveImageIdToLoadedSet('a');
  expect(service.getAggregateLoadingProgress()).toMatchObject({
    loadedImages: 1,
    failedImages: 0,
    totalImages: 3,
    isComplete: false,
  });
  service._moveImageIdToFailedSet('a');
  expect(service.getAggregateLoadingProgress()).toMatchObject({ loadedImages: 1, failedImages: 1 });
  service._stopPrefetching();
});
