/* Existing portal clients still embed this page. With persistent DICOM caching
 * disabled, acknowledge their requests without downloading patient images. */
(function () {
  'use strict';

  if (window.parent === window) return;
  var messageType = 'radiology-expertly:dicom-prefetch';

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (event.source !== window.parent || !data || data.type !== messageType) return;
    if (data.command !== 'enqueue' || !data.job || typeof data.job.id !== 'string') return;

    window.parent.postMessage({
      type: messageType,
      event: 'done',
      id: data.job.id,
      status: 'unavailable',
      loaded: 0,
      total: 0,
      failed: 0,
    }, event.origin);
  });

  window.parent.postMessage({ type: messageType, event: 'ready' }, '*');
})();
