(function () {
  var supportsServiceWorker = 'serviceWorker' in navigator;
  var hostname = location.hostname;
  var isLocalDevelopment =
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname.indexOf('127.') === 0;

  if (!supportsServiceWorker || isLocalDevelopment) {
    return;
  }

  var swFileLocation = (window.PUBLIC_URL || '/') + 'sw.js';

  // Activate the new cache policy without interrupting an open study.
  window.addEventListener('load', function () {
    navigator.serviceWorker
      .register(swFileLocation)
      .then(function (registration) {
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      })
      .catch(function (error) {
        console.warn('Service worker registration failed:', error);
      });
  });
})();
