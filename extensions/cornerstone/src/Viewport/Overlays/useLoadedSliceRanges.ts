import { useEffect, useState } from 'react';
import { cache, Enums, eventTarget, type Types } from '@cornerstonejs/core';

export default function useLoadedSliceRanges(imageIds?: string[]) {
  const [snapshot, setSnapshot] = useState<{
    imageIds: string[];
    ranges: { start: number; end: number }[];
  }>();

  useEffect(() => {
    if (!imageIds || imageIds.length < 2) {
      return;
    }
    const stackIds = new Set(imageIds);
    let frame: number | undefined;

    const readCache = () => {
      frame = undefined;
      const ranges: { start: number; end: number }[] = [];
      imageIds.forEach((id, index) => {
        if (!cache.isLoaded(id)) {
          return;
        }
        const last = ranges[ranges.length - 1];
        if (last?.end === index) {
          last.end = index + 1;
        } else {
          ranges.push({ start: index, end: index + 1 });
        }
      });
      setSnapshot({ imageIds, ranges });
    };

    const scheduleUpdate = (id: string) => {
      if (frame === undefined && stackIds.has(id)) {
        frame = requestAnimationFrame(readCache);
      }
    };
    const added = (event: Types.EventTypes.ImageCacheImageAddedEvent) =>
      scheduleUpdate(event.detail.image.imageId);
    const removed = (event: Types.EventTypes.ImageCacheImageRemovedEvent) =>
      scheduleUpdate(event.detail.imageId);

    readCache();
    eventTarget.addEventListener(Enums.Events.IMAGE_CACHE_IMAGE_ADDED, added);
    eventTarget.addEventListener(Enums.Events.IMAGE_CACHE_IMAGE_REMOVED, removed);
    return () => {
      eventTarget.removeEventListener(Enums.Events.IMAGE_CACHE_IMAGE_ADDED, added);
      eventTarget.removeEventListener(Enums.Events.IMAGE_CACHE_IMAGE_REMOVED, removed);
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
    };
  }, [imageIds]);

  return imageIds && snapshot?.imageIds === imageIds ? snapshot.ranges : undefined;
}
