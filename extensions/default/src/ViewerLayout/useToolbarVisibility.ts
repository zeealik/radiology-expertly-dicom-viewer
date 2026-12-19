import { useEffect, useState } from 'react';

import { areToolsHidden } from './studyParams';

const VIEWER_TOOLS_MESSAGE = 'radiology-expertly:viewer-tools';
const VIEWER_TOOLS_READY_MESSAGE = 'radiology-expertly:viewer-tools-ready';

/**
 * Whether the toolbar is on screen. A `hideTools=1` launch starts without it,
 * and the page embedding the viewer shows or hides it later by message, so the
 * study never reloads. Any other launch always shows it and ignores messages.
 */
export function useToolbarVisibility(search: string): boolean {
  const startsHidden = areToolsHidden(search);
  const [isVisible, setIsVisible] = useState(!startsHidden);

  useEffect(() => {
    if (!startsHidden || window.parent === window) {
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.data?.type !== VIEWER_TOOLS_MESSAGE) {
        return;
      }
      setIsVisible(event.data.visible === true);
    };
    window.addEventListener('message', handleMessage);
    // The embedder may have toggled while the study was loading: ask for its state.
    window.parent.postMessage({ type: VIEWER_TOOLS_READY_MESSAGE }, '*');

    return () => window.removeEventListener('message', handleMessage);
  }, [startsHidden]);

  return !startsHidden || isVisible;
}
