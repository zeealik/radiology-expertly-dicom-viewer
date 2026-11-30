import React, { useCallback } from 'react';
import { cn } from '../../lib/utils';
import styles from './ImageScrollbar.module.css';

export interface ImageScrollbarProps {
  value: number;
  max: number;
  height: string;
  /** Zero-based slice ranges with an exclusive end. */
  loadedRanges?: { start: number; end: number }[];
  onChange: (value: number) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  className?: string;
}

export const ImageScrollbar: React.FC<ImageScrollbarProps> = ({
  value,
  max,
  height,
  loadedRanges,
  onChange,
  onContextMenu = e => e.preventDefault(),
  className = '',
}) => {
  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const intValue = parseInt(event.target.value, 10);
      onChange(intValue);
    },
    [onChange]
  );

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    // We don't allow direct keyboard navigation (arrow keys)
    const keys = {
      DOWN: 40,
      UP: 38,
    };

    if (event.which === keys.DOWN || event.which === keys.UP) {
      event.preventDefault();
    }
  }, []);

  if (max === 0) {
    return null;
  }

  const total = max + 1;
  const loaded = loadedRanges?.reduce((sum, range) => sum + range.end - range.start, 0);
  const description = loaded !== undefined ? `${loaded} of ${total} slices loaded` : undefined;

  return (
    <div
      className={cn(styles.scrollbarContainer, className)}
      onContextMenu={onContextMenu}
      style={{ height }}
      title={description}
    >
      <div
        className={styles.track}
        role={loaded !== undefined ? 'progressbar' : undefined}
        aria-label={loaded !== undefined ? 'Loaded slices' : undefined}
        aria-valuenow={loaded}
        aria-valuemax={loaded !== undefined ? total : undefined}
        aria-valuetext={description}
      >
        {loadedRanges?.map(({ start, end }) => (
          <span
            key={start}
            className={styles.loadedRange}
            style={{
              top: `${(start / total) * 100}%`,
              height: `${((end - start) / total) * 100}%`,
            }}
          />
        ))}
      </div>
      <input
        className={cn(styles.scrollbarInput, 'mousetrap imageSlider')}
        style={{ width: height }}
        type="range"
        min="0"
        max={max}
        step="1"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        aria-label="Image navigation scrollbar"
        aria-orientation="vertical"
        data-testid="image-scrollbar-input"
      />
    </div>
  );
};
