import { createContext, use, useLayoutEffect } from 'react';
import { isMotionReduced } from './screen';

/** The panel scrolls instead of the window: where its pages were, and which one was last. */
export function createPanel() {
  const positions = new Map<string, number>();
  let element: HTMLElement | null = null;
  let last: string | null = null;
  return {
    attach: (panel: HTMLElement | null) => {
      element = panel;
    },
    open: (page: string, restores: boolean) => {
      if (element && last !== null && last !== page) {
        element.scrollTo({ top: restores ? (positions.get(page) ?? 0) : 0 });
        (element.querySelector('h1') ?? element).focus({ preventScroll: true });
      }
      last = page;
    },
    /** Scrolls until this part of the page is at the top. */
    show: (part: HTMLElement) => {
      if (!element) return;
      const distance = part.getBoundingClientRect().top - element.getBoundingClientRect().top;
      element.scrollTo({
        top: element.scrollTop + distance,
        behavior: isMotionReduced() ? 'auto' : 'smooth',
      });
    },
    leave: (page: string) => {
      if (element) positions.set(page, element.scrollTop);
    },
  };
}

export const PanelContext = createContext(createPanel());

/**
 * A new page starts at the top with the focus on its heading. With `restores`, a page one comes back
 * to is where it was.
 */
export function usePanelPage(page: string, restores = false) {
  const panel = use(PanelContext);
  useLayoutEffect(() => {
    panel.open(page, restores);
    return () => {
      panel.leave(page);
    };
  }, [panel, page, restores]);
}
