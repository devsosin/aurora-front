import type { ReactNode } from 'react';
import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { useStoredAccountId } from '../lib/trip/store';
import styles from './Dialog.module.css';
import { Icon } from './Icon';

interface DialogProps {
  title: string;
  children: ReactNode;
  /** Has more in it than a question */
  isWide?: boolean;
  /** Opens next to this part of the page, where there is room for that */
  at?: Element;
  /** With a button to close it in its corner */
  hasClose?: boolean;
  /** Also for Escape and a press beside it */
  onClose: () => void;
}

/**
 * A question before going on. The browser keeps the focus in it and gives it back. It closes when
 * the account changes: what it was opened with belongs to the one before.
 */
export function Dialog({ title, children, at, isWide = false, hasClose, onClose }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const accountId = useStoredAccountId();
  const openedFor = useRef(accountId);
  useEffect(() => {
    if (accountId !== openedFor.current) onClose();
  }, [accountId, onClose]);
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
        <h2 id={titleId} className={hasClose ? styles.beside : undefined}>
          {title}
        </h2>
        {children}
        {/* Last: the focus starts at what one came for. */}
        {hasClose && (
          <button type="button" className={styles.close} aria-label="닫기" onClick={onClose}>
            <Icon name="close" />
          </button>
        )}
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
