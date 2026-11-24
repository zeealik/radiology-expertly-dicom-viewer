import React, { useEffect, useState, useRef } from 'react';
import { Enums, eventTarget, getEnabledElement, Types } from '@cornerstonejs/core';

function ViewportImageSliceLoadingIndicator({ element }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const loadIndicatorRef = useRef<ReturnType<typeof setTimeout>>();
  const imageIdToBeLoaded = useRef<string>();

  useEffect(() => {
    if (!element) {
      return;
    }

    const startLoading = evt => {
      clearTimeout(loadIndicatorRef.current);
      imageIdToBeLoaded.current = evt.detail.imageId;
      setError(false);
      loadIndicatorRef.current = setTimeout(() => setLoading(true), 50);
    };
    const finishLoading = evt => {
      if (evt.detail.imageId !== imageIdToBeLoaded.current) {
        return;
      }
      clearTimeout(loadIndicatorRef.current);
      setLoading(false);
      setError(false);
    };
    const failLoading = evt => {
      if (!imageIdToBeLoaded.current || evt.detail.imageId !== imageIdToBeLoaded.current) {
        return;
      }
      clearTimeout(loadIndicatorRef.current);
      setLoading(false);
      setError(true);
    };

    // PRE_STACK_NEW_IMAGE includes the requested imageId for initial loads,
    // scrolling and series changes. Errors are emitted on the global event bus.
    element.addEventListener(Enums.Events.PRE_STACK_NEW_IMAGE, startLoading);
    element.addEventListener(Enums.Events.STACK_NEW_IMAGE, finishLoading);
    eventTarget.addEventListener(Enums.Events.IMAGE_LOAD_ERROR, failLoading);

    return () => {
      clearTimeout(loadIndicatorRef.current);
      imageIdToBeLoaded.current = undefined;
      element.removeEventListener(Enums.Events.PRE_STACK_NEW_IMAGE, startLoading);
      element.removeEventListener(Enums.Events.STACK_NEW_IMAGE, finishLoading);
      eventTarget.removeEventListener(Enums.Events.IMAGE_LOAD_ERROR, failLoading);
    };
  }, [element]);

  const retryImage = async () => {
    const imageId = imageIdToBeLoaded.current;
    const viewport = getEnabledElement(element)?.viewport as Types.IStackViewport;
    if (typeof viewport?.setStack !== 'function') {
      return;
    }
    const imageIds = viewport.getImageIds();
    const imageIndex = imageIds.indexOf(imageId);
    if (imageIndex < 0) {
      return;
    }
    setError(false);
    setLoading(true);
    try {
      // setImageIdIndex is a no-op for the failed current index; setStack retries it.
      await viewport.setStack(imageIds, imageIndex);
    } catch {
      if (imageIdToBeLoaded.current === imageId) {
        setLoading(false);
        setError(true);
      }
    }
  };

  if (error) {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 p-4">
        <div
          role="alert"
          className="text-center text-white"
        >
          <p className="text-base font-medium">Unable to load this image</p>
          <p className="mt-2 text-sm">Check your connection, then retry.</p>
          <button
            type="button"
            onClick={retryImage}
            className="min-h-11 pointer-events-auto mt-4 rounded border border-white/60 px-4 py-2 text-sm hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Retry image
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50">
        <p
          role="status"
          className="text-highlight text-xl font-light"
        >
          Loading image...
        </p>
      </div>
    );
  }

  return null;
}

export default ViewportImageSliceLoadingIndicator;
