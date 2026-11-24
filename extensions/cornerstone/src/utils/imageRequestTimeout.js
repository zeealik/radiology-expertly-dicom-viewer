const IDLE_TIMEOUT_MS = 20000;
const REQUEST_TIMEOUT_MS = 120000;

/** Abort stalled pixel transfers while allowing slow downloads that keep progressing. */
export function configureImageRequestTimeout(xhr) {
  if (!xhr) {
    return;
  }
  xhr.timeout = REQUEST_TIMEOUT_MS;
  let timer;
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(() => xhr.abort(), IDLE_TIMEOUT_MS);
  };
  const cleanup = () => {
    clearTimeout(timer);
    xhr.removeEventListener('progress', reset);
  };
  xhr.addEventListener('progress', reset);
  xhr.addEventListener('loadend', cleanup, { once: true });
  reset();
}
