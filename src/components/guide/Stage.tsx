// What the guide and the install scene have in common: a dialog over the page, and a picture in it
// that plays.
import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { colorVar, dayColor } from '../dayColor';
import { isMotionReduced } from '../screen';
import styles from './guide.module.css';

export interface Step<M> {
  /** Before it, in milliseconds */
  wait: number;
  /** The `data-spot` that the pointer is at. Without one there is no pointer. */
  spot?: string;
  isDown?: boolean;
  then?: M;
}

export interface Playable<M> {
  steps: Step<M>[];
  Picture: (props: { has: (moment: M) => boolean }) => ReactNode;
}

export const tap = <M,>(spot: string, then: NoInfer<M>): Step<M>[] => [
  { wait: 350, spot },
  { wait: 720, spot, isDown: true },
  { wait: 230, spot, then },
];
/** Modal while it is in the page */
export function useModal(dialog: RefObject<HTMLDialogElement | null>) {
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element?.open) element?.showModal();
    element?.focus();
    return () => {
      element?.close();
      const { activeElement } = document;
      if (activeElement !== document.body && !element?.contains(activeElement)) return;
      // Nothing had the focus before: the page starts with its heading.
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
    };
  }, [dialog]);
}

/** From the last button on to the first one, and back: the browser would leave the page in between. */
export function keepInside(event: KeyboardEvent<HTMLDialogElement>) {
  const buttons = event.currentTarget.querySelectorAll('button');
  const [first, last] = [buttons[0], buttons[buttons.length - 1]];
  const { activeElement } = document;
  const isAtStart = activeElement === first || activeElement === event.currentTarget;
  if (event.shiftKey ? !isAtStart : activeElement !== last) return;
  event.preventDefault();
  (event.shiftKey ? last : first)?.focus();
}

/** The size that a picture is drawn in. The same is in the styles. */
const WIDTH = 342;
const HEIGHT = 440;
const LARGEST = 1.3;

/** Plays a scene, as large as there is room for it. */
export function Stage<M>({ scene: { steps, Picture } }: { scene: Playable<M> }) {
  const [step, setStep] = useState(() => (isMotionReduced() ? steps.length : 0));
  useEffect(() => {
    const next = steps[step];
    if (!next) return;
    const timer = setTimeout(() => {
      setStep(step + 1);
    }, next.wait);
    return () => {
      clearTimeout(timer);
    };
  }, [steps, step]);
  const has = (moment: M) => steps.slice(0, step).some(({ then }) => then === moment);

  const room = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) return;
    const fit = () => {
      const { clientWidth, clientHeight } = element;
      const scale = Math.min(clientWidth / WIDTH, clientHeight / HEIGHT, LARGEST);
      if (scale > 0) element.style.setProperty('--scale', String(scale));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const pointer = useRef<HTMLDivElement>(null);
  const { spot, isDown } = steps[step - 1] ?? {};
  useLayoutEffect(() => {
    const target = spot && picture.current?.querySelector(`[data-spot="${spot}"]`);
    if (!target || !picture.current) return;
    const frame = picture.current.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const scale = frame.width / WIDTH;
    // Not on the words of something wide
    const across = box.width > 140 * scale ? 0.84 : 0.5;
    const x = (box.left - frame.left + box.width * across) / scale;
    const y = (box.top - frame.top + box.height / 2) / scale;
    pointer.current?.style.setProperty('transform', `translate(${x}px, ${y}px)`);
  }, [spot]);

  return (
    <div ref={room} className={styles.room} aria-hidden="true" inert>
      <div ref={picture} className={styles.picture} style={colorVar(dayColor(0))}>
        <Picture has={has} />
        <div
          ref={pointer}
          className={styles.pointer}
          data-on={spot !== undefined || undefined}
          data-down={isDown}
        />
      </div>
    </div>
  );
}
