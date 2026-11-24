import { withImageLoadRetry } from './imageLoadRetry';

const failure = status => ({ promise: Promise.reject({ status }) });
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('frame request recovery', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([0, 408, 429, 502, 503, 504])(
    'recovers from status %s with one delayed retry',
    async status => {
      const image = { imageId: 'wadors:frame' };
      const loader = jest
        .fn()
        .mockImplementationOnce(() => failure(status))
        .mockReturnValue({ promise: Promise.resolve(image) });
      const options = { requestType: 'interaction' };
      const result = withImageLoadRetry(loader)(image.imageId, options);
      await flush();
      expect(loader).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(500);
      await expect(result.promise).resolves.toBe(image);
      expect(loader).toHaveBeenLastCalledWith(image.imageId, options);
      expect(loader).toHaveBeenCalledTimes(2);
    }
  );

  it.each([401, 403, 404, 500, undefined])(
    'does not retry permanent HTTP/decode errors (%s)',
    async status => {
      const loader = jest.fn(() => failure(status));
      await expect(withImageLoadRetry(loader)('wadors:frame').promise).rejects.toEqual({ status });
      expect(loader).toHaveBeenCalledTimes(1);
    }
  );

  it('stops after a second failure', async () => {
    const loader = jest.fn(() => failure(503));
    const result = withImageLoadRetry(loader)('wadors:frame');
    const rejected = expect(result.promise).rejects.toEqual({ status: 503 });
    await flush();
    jest.advanceTimersByTime(500);
    await rejected;
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not restart a cancelled request during backoff', async () => {
    const loader = jest.fn(() => failure(0));
    const result = withImageLoadRetry(loader)('wadors:frame');
    const rejected = expect(result.promise).rejects.toEqual({ status: 0 });
    await flush();
    result.cancelFn();
    await rejected;
    jest.advanceTimersByTime(1000);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('preserves progressive loader objects', () => {
    const original = { promise: Promise.resolve({}), cancelFn: jest.fn() };
    const loader = jest.fn(() => original);
    expect(
      withImageLoadRetry(loader)('wadors:frame', { retrieveOptions: { streaming: true } })
    ).toBe(original);
  });
});
