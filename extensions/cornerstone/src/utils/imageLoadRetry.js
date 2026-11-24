const TRANSIENT_HTTP_STATUSES = new Set([0, 408, 429, 502, 503, 504]);
const RETRY_DELAY_MS = 500;

/**
 * Retry one transient frame request before reporting a failed image to Cornerstone.
 * Keep this below its image cache so prefetch and the viewport share the recovery.
 * Progressive/range loaders retain their original iterator and cancellation semantics.
 */
export function withImageLoadRetry(loadImage) {
  return (imageId, options = {}) => {
    if (options.retrieveOptions?.streaming || options.retrieveOptions?.rangeIndex !== undefined) {
      return loadImage(imageId, options);
    }

    let currentLoad;
    let cancelled = false;
    let retryTimer;
    let finishDelay;
    const load = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          currentLoad = loadImage(imageId, options);
          return await currentLoad.promise;
        } catch (error) {
          if (cancelled || attempt === 1 || !TRANSIENT_HTTP_STATUSES.has(error?.status)) {
            throw error;
          }
          await new Promise(resolve => {
            finishDelay = resolve;
            retryTimer = setTimeout(resolve, RETRY_DELAY_MS);
          });
          if (cancelled) {
            throw error;
          }
        }
      }
    };

    return {
      promise: load(),
      cancelFn: () => {
        cancelled = true;
        clearTimeout(retryTimer);
        finishDelay?.();
        currentLoad?.cancelFn?.();
      },
      decache: () => currentLoad?.decache?.(),
    };
  };
}
