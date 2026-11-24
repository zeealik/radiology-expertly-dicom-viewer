/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Enums, eventTarget, getEnabledElement } from '@cornerstonejs/core';
import ViewportImageSliceLoadingIndicator from './ViewportImageSliceLoadingIndicator';

jest.mock('@cornerstonejs/core', () => ({
  Enums: {
    Events: {
      PRE_STACK_NEW_IMAGE: 'before-image',
      STACK_NEW_IMAGE: 'image',
      IMAGE_LOAD_ERROR: 'image-error',
    },
  },
  eventTarget: new EventTarget(),
  getEnabledElement: jest.fn(),
}));

const emit = (target, type, imageId) =>
  act(() => {
    target.dispatchEvent(new CustomEvent(type, { detail: { imageId, error: { status: 503 } } }));
  });

it('replaces loading with a retry action for the current image and ignores stale errors', async () => {
  jest.useFakeTimers();
  const element = document.createElement('div');
  const viewport = {
    getImageIds: () => ['old', 'current'],
    setStack: jest.fn(async () => {
      element.dispatchEvent(
        new CustomEvent(Enums.Events.PRE_STACK_NEW_IMAGE, { detail: { imageId: 'current' } })
      );
      element.dispatchEvent(
        new CustomEvent(Enums.Events.STACK_NEW_IMAGE, { detail: { imageId: 'current' } })
      );
    }),
  };
  (getEnabledElement as jest.Mock).mockReturnValue({ viewport });
  const { unmount } = render(<ViewportImageSliceLoadingIndicator element={element} />);
  emit(element, Enums.Events.PRE_STACK_NEW_IMAGE, 'current');
  act(() => jest.advanceTimersByTime(100));
  expect(screen.getByRole('status').textContent).toBe('Loading image...');
  emit(eventTarget, Enums.Events.IMAGE_LOAD_ERROR, 'old');
  expect(screen.queryByRole('alert')).toBeNull();
  emit(eventTarget, Enums.Events.IMAGE_LOAD_ERROR, 'current');
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain('Unable to load this image');
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Retry image' }));
  });
  expect(viewport.setStack).toHaveBeenCalledWith(['old', 'current'], 1);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('status')).toBeNull();
  emit(element, Enums.Events.PRE_STACK_NEW_IMAGE, 'old');
  unmount();
  expect(jest.getTimerCount()).toBe(0);
  jest.useRealTimers();
});
