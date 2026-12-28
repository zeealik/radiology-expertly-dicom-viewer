const TRANSIENT_HTTP_STATUSES = new Set([0, 408, 429, 502, 503, 504]);
const RETRY_DELAY_MS = 500;

/**
 * Retry one transient series request. Without it a single dropped response
 * leaves that series out of the study until the viewer is opened again.
 */
export async function withMetadataRetry(request) {
  try {
    return await request();
  } catch (error) {
    if (!TRANSIENT_HTTP_STATUSES.has(error?.status)) {
      throw error;
    }
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
    return request();
  }
}
