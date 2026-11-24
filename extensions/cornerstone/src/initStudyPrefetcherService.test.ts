import initStudyPrefetcherService from './initStudyPrefetcherService';
import { cache } from '@cornerstonejs/core';

jest.mock('@cornerstonejs/core', () => ({
  cache: {
    getImage: jest.fn(),
    getImageLoadObject: jest.fn(() => ({ promise: new Promise(() => {}) })),
  },
  Enums: { RequestType: { Prefetch: 'prefetch' } },
}));

it('does not report a queued or failed load object as a decoded image', () => {
  const service: any = {};
  initStudyPrefetcherService({ services: { studyPrefetcherService: service } } as any);
  expect(service.cache.isImageCached('frame')).toBe(false);
  (cache.getImage as jest.Mock).mockReturnValue({ imageId: 'frame' });
  expect(service.cache.isImageCached('frame')).toBe(true);
});
