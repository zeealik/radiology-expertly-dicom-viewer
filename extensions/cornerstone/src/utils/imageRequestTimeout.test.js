import { configureImageRequestTimeout } from './imageRequestTimeout';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('aborts an idle request and cleans up when it ends', () => {
  const xhr = new EventTarget();
  xhr.abort = jest.fn(() => xhr.dispatchEvent(new Event('loadend')));
  configureImageRequestTimeout(xhr);
  jest.advanceTimersByTime(20000);
  expect(xhr.abort).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it('lets slow frames finish while bytes keep arriving', () => {
  const xhr = new EventTarget();
  xhr.abort = jest.fn();
  configureImageRequestTimeout(xhr);
  for (let i = 0; i < 6; i++) {
    jest.advanceTimersByTime(10000);
    xhr.dispatchEvent(new Event('progress'));
  }
  expect(xhr.abort).not.toHaveBeenCalled();
  expect(xhr.timeout).toBe(120000);
  xhr.dispatchEvent(new Event('loadend'));
  jest.advanceTimersByTime(30000);
  expect(xhr.abort).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});
