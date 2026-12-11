import { useCallback, useRef } from 'react';

// must match .sys-tiles-masonry in System.css
const MASONRY_ROW = 4;
const MASONRY_GAP = 12;

// masonry like Home Assistant: every card spans as many small grid rows as it is tall, and dense
// placement puts it in the column with the most room left, keeping the order of the cards.
// A callback ref, so it follows a grid that mounts later or is replaced when the page changes.
export const useMasonry = () => {
  const stop = useRef<(() => void) | null>(null);
  return useCallback((grid: HTMLDivElement | null) => {
    stop.current?.();
    stop.current = null;
    if (!grid) return;
    const fit = (el: HTMLElement) => {
      const h = el.getBoundingClientRect().height;
      el.style.gridRowEnd = `span ${Math.ceil((h + MASONRY_GAP) / MASONRY_ROW)}`;
    };
    const resize = new ResizeObserver((entries) => {
      for (const e of entries) fit(e.target as HTMLElement);
    });
    const watch = () => {
      resize.disconnect();
      for (const el of Array.from(grid.children)) resize.observe(el);
    };
    watch();
    const cards = new MutationObserver(watch);
    cards.observe(grid, { childList: true });
    stop.current = () => {
      resize.disconnect();
      cards.disconnect();
    };
  }, []);
};
