// Native capture can happen without a browser event. Only mask on signals we receive.
(() => {
  const root = document.documentElement;
  const scope = '[data-protected-content]';
  const wholePage = root.matches(scope);
  function inScope(node) {
    return wholePage || Boolean(node?.closest?.(scope));
  }

  function selectionIsProtected() {
    const selection = document.getSelection();
    return Boolean(selection?.rangeCount && !selection.isCollapsed &&
      Array.from(document.querySelectorAll(scope)).some(element =>
        selection.containsNode(element, true) || element.contains(selection.anchorNode)));
  }

  function allowsEditing(target) {
    if (target?.closest?.('[data-protected-answer]')) return false;
    return Boolean(target?.isContentEditable ||
      target?.closest?.('input:not([readonly]):not([disabled]),textarea:not([readonly]):not([disabled])'));
  }

  function onClipboard(event) {
    const target = event.target;
    if (allowsEditing(target)) return;
    if (inScope(target) || selectionIsProtected()) event.preventDefault();
  }

  for (const type of ['copy', 'cut', 'paste', 'contextmenu', 'selectstart']) {
    document.addEventListener(type, onClipboard, true);
  }
  document.addEventListener('beforeinput', event => {
    if (['insertFromPaste', 'insertFromDrop'].includes(event.inputType) &&
        event.target.closest?.('[data-protected-answer]')) event.preventDefault();
  }, true);
  document.addEventListener('drop', event => {
    if (event.target.closest?.('[data-protected-answer]')) event.preventDefault();
  }, true);
  document.addEventListener('dragstart', event => {
    if (inScope(event.target) && !allowsEditing(event.target) &&
        !event.target.closest?.('[draggable="true"]')) event.preventDefault();
  }, true);

  function blockDownload(event) {
    const link = event.target.closest?.('a[href]');
    if (!link || !link.closest('[data-restrict-downloads]')) return;
    if (link.hasAttribute('download') || ['blob:', 'data:'].includes(link.protocol)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  document.addEventListener('click', blockDownload, true);
  document.addEventListener('auxclick', blockDownload, true);

  let captureTimer;
  let captureMask = false;
  // Content stays visible when the window loses focus; it is only hidden while
  // the tab is hidden or right after a screenshot shortcut.
  function updateMask() {
    root.toggleAttribute('data-privacy-mask', document.hidden || captureMask);
  }
  window.addEventListener('pageshow', updateMask);
  document.addEventListener('visibilitychange', updateMask);
  window.addEventListener('pagehide', () => root.setAttribute('data-privacy-mask', ''));

  function captureShortcut(event) {
    return event.key === 'PrintScreen' ||
      (event.metaKey && event.shiftKey && ['Digit3', 'Digit4', 'Digit5', 'KeyS'].includes(event.code));
  }
  function maskCapture(event) {
    event.preventDefault();
    captureMask = true;
    updateMask();
    clearTimeout(captureTimer);
    captureTimer = setTimeout(() => {
      captureMask = false;
      updateMask();
    }, 1500);
  }
  window.addEventListener('keyup', event => {
    if (captureShortcut(event)) maskCapture(event);
  }, true);
  window.addEventListener('keydown', event => {
    if (captureShortcut(event)) return maskCapture(event);
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (['p', 's'].includes(key) && (inScope(event.target) || selectionIsProtected())) {
      if (key !== 'p' || !document.querySelector('[data-printable-report]')) event.preventDefault();
    }
  }, true);
  updateMask();
})();
