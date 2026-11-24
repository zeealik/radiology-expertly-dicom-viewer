import initWADOImageLoader from './initWADOImageLoader';
import dicomImageLoader from '@cornerstonejs/dicom-image-loader';
import { imageLoader } from '@cornerstonejs/core';

jest.mock('@cornerstonejs/core', () => ({
  imageLoader: { registerImageLoader: jest.fn() },
  volumeLoader: { registerVolumeLoader: jest.fn() },
}));
jest.mock('@cornerstonejs/core/loaders', () => ({
  cornerstoneStreamingImageVolumeLoader: jest.fn(),
  cornerstoneStreamingDynamicImageVolumeLoader: jest.fn(),
}));
jest.mock('@cornerstonejs/dicom-image-loader', () => ({
  init: jest.fn(),
  wadors: { loadImage: jest.fn() },
}));
jest.mock('@ohif/core', () => ({
  errorHandler: {},
  utils: { generateAcceptHeader: () => 'multipart/related' },
}));

it('configures bounded frame requests without dropping authorization or Accept headers', () => {
  global.navigator = { hardwareConcurrency: 4 };
  initWADOImageLoader(
    { getAuthorizationHeader: () => ({ Authorization: 'Bearer test' }) },
    {},
    { getActiveDataSource: () => [{ getConfig: () => ({}) }] }
  );
  const options = dicomImageLoader.init.mock.calls[0][0];
  const xhr = new EventTarget();
  xhr.abort = jest.fn();
  expect(options.beforeSend(xhr)).toEqual({
    Accept: 'multipart/related',
    Authorization: 'Bearer test',
  });
  expect(xhr.timeout).toBe(120000);
  xhr.dispatchEvent(new Event('loadend'));
  expect(options.maxWebWorkers).toBeGreaterThan(0);
  expect(options.beforeSend(null)).toEqual({
    Accept: 'multipart/related',
    Authorization: 'Bearer test',
  });
  expect(imageLoader.registerImageLoader).toHaveBeenCalledWith('wadors', expect.any(Function));
});
