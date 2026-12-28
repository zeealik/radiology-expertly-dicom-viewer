import { withMetadataRetry } from './metadataRetry';

describe('series metadata recovery', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([0, 408, 429, 502, 503, 504])('retries status %s once', async status => {
    const request = jest.fn().mockRejectedValueOnce({ status }).mockResolvedValue(['series']);
    const result = withMetadataRetry(request);
    await jest.advanceTimersByTimeAsync(500);
    await expect(result).resolves.toEqual(['series']);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403, 404, 500, undefined])('reports status %s at once', async status => {
    const request = jest.fn().mockRejectedValue({ status });
    await expect(withMetadataRetry(request)).rejects.toEqual({ status });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('gives up after the second failure', async () => {
    const request = jest.fn().mockRejectedValue({ status: 503 });
    const result = expect(withMetadataRetry(request)).rejects.toEqual({ status: 503 });
    await jest.advanceTimersByTimeAsync(500);
    await result;
    expect(request).toHaveBeenCalledTimes(2);
  });
});
