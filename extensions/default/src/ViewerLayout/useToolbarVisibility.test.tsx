import { act, renderHook } from '@testing-library/react';

import { useToolbarVisibility } from './useToolbarVisibility';

const send = (source: Window | null, data: unknown) =>
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { source, data }));
  });

describe('useToolbarVisibility', () => {
  const realParent = window.parent;
  const parent = { postMessage: jest.fn() } as unknown as Window;

  beforeEach(() => {
    (parent.postMessage as jest.Mock).mockClear();
    Object.defineProperty(window, 'parent', { value: parent, configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(window, 'parent', { value: realParent, configurable: true });
  });

  it('always shows the toolbar without the launch flag', () => {
    const { result } = renderHook(() => useToolbarVisibility('?StudyInstanceUIDs=1'));
    send(parent, { type: 'radiology-expertly:viewer-tools', visible: false });
    expect(result.current).toBe(true);
    expect(parent.postMessage).not.toHaveBeenCalled();
  });

  it('starts hidden, asks the embedding page, and follows only its messages', () => {
    const { result } = renderHook(() => useToolbarVisibility('?hideTools=1'));
    expect(result.current).toBe(false);
    expect(parent.postMessage).toHaveBeenCalledWith(
      { type: 'radiology-expertly:viewer-tools-ready' },
      '*'
    );

    send({} as Window, { type: 'radiology-expertly:viewer-tools', visible: true });
    send(parent, { type: 'something-else', visible: true });
    expect(result.current).toBe(false);

    send(parent, { type: 'radiology-expertly:viewer-tools', visible: true });
    expect(result.current).toBe(true);
    send(parent, { type: 'radiology-expertly:viewer-tools', visible: false });
    expect(result.current).toBe(false);
  });
});
