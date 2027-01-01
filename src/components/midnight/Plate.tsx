import { useLayoutEffect, useRef } from 'react';
import { useStore } from '../../storeContext';

/**
 * The Midnight theme's slanted plate: sits behind the current item of a group and slides to the next
 * one. Put it first inside the group's container (class `lu-plates`) and mark the current item with
 * `data-plate-on`. Renders nothing in the other themes.
 */
export function Plate({ at, outline }: { /** Changes whenever the current item does. */ at: string; outline?: boolean }) {
  const { theme } = useStore();
  return theme === 'midnight' ? <PlateBody at={at} outline={outline} /> : null;
}

function PlateBody({ at, outline }: { at: string; outline?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const plate = ref.current;
    const box = plate?.parentElement;
    if (!plate || !box) return;
    const on = box.querySelector<HTMLElement>('[data-plate-on]');
    const place = () => {
      if (!on) {
        // Hidden with display, so it reappears in place instead of sliding in from its last spot.
        plate.style.display = 'none';
        return;
      }
      plate.style.left = `${on.offsetLeft}px`;
      plate.style.top = `${on.offsetTop}px`;
      plate.style.width = `${on.offsetWidth}px`;
      plate.style.height = `${on.offsetHeight}px`;
      plate.style.display = 'block';
    };
    place();
    // Fonts arriving, a folder being added or the window changing size all move the item.
    const ro = new ResizeObserver(place);
    ro.observe(box);
    if (on) ro.observe(on);
    return () => ro.disconnect();
  }, [at]);

  return <span ref={ref} aria-hidden className="lu-plate" data-outline={outline || undefined} style={{ display: 'none' }} />;
}
