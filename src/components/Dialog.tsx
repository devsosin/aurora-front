import type { ReactNode } from 'react';
import { useId, useLayoutEffect, useRef } from 'react';
import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  children: ReactNode;
  /** Has more in it than a question */
  isWide?: boolean;
  /** Opens next to this part of the page, where there is room for that */
  at?: Element;
  /** Also for Escape and a press beside it */
  onClose: () => void;
}

/** A question before going on. The browser keeps the focus in it and gives it back. */
export function Dialog({ title, children, at, isWide = false, onClose }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element?.open) element?.showModal();
    if (element && at) placeNextTo(element, at);
    // While it is still in the page, or the focus is not given back.
    return () => element?.close();
  }, [at]);
  return (
    // The keyboard has Escape for it.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialog}
      className={[styles.dialog, at && styles.next, isWide && styles.wide]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.body}>
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/** So far from the button, and from the ends of the window */
const GAP = 4;
const EDGE = 8;

/** Below the button and flush with its right end, but always within the window */
function placeNextTo(element: HTMLElement, at: Element) {
  const { right, bottom } = at.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = element;
  const within = (value: number, size: number, room: number) =>
    Math.max(EDGE, Math.min(value, room - size - EDGE));
  element.style.setProperty('--left', `${within(right - width, width, window.innerWidth)}px`);
  element.style.setProperty('--top', `${within(bottom + GAP, height, window.innerHeight)}px`);
}

export const dialogActions = styles.actions;
