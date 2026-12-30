import type { KeyboardEvent } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { colorVar, dayColor } from '../dayColor';
import { isMotionReduced } from '../screen';
import { hidden } from '../ui';
import styles from './guide.module.css';
import type { Moment, Scene } from './scenes';
import { JIUFEN_PHOTO, WAYS } from './scenes';

export interface GuideProps {
  /** What the first page is */
  way: keyof typeof WAYS;
  onEnd: () => void;
}

const ORDINALS = ['첫', '두', '세'];
/** So far a finger moves for the next scene */
const SWIPE = 45;

/** A few examples over the page, one at a time. Each plays once and stops at its result. */
export default function Guide({ way, onEnd }: GuideProps) {
  const { scenes, last } = WAYS[way];
  const dialog = useRef<HTMLDialogElement>(null);
  /** `run` counts up to play the same scene again. */
  const [{ at, run }, setShown] = useState({ at: 0, run: 0 });
  const scene = scenes[at];
  const show = (next: number) => {
    if (scenes[next]) setShown({ at: next, run: run + 1 });
  };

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
  }, []);
  useEffect(() => {
    new Image().src = JIUFEN_PHOTO; // The largest one, for the second scene
  }, []);

  const start = useRef<{ x: number; y: number } | null>(null);
  return (
    <dialog
      ref={dialog}
      className={styles.guide}
      aria-label="오로라 이용 안내"
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onEnd();
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') show(at + 1);
        if (event.key === 'ArrowLeft') show(at - 1);
        if (event.key === 'Tab') keepInside(event);
      }}
      onPointerDown={({ target, clientX: x, clientY: y }) => {
        start.current = target instanceof Element && target.closest('button') ? null : { x, y };
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onPointerUp={({ clientX, clientY }) => {
        if (!start.current) return;
        const x = clientX - start.current.x;
        const y = clientY - start.current.y;
        start.current = null;
        if (Math.abs(x) > SWIPE && Math.abs(x) > Math.abs(y) * 1.5) show(at + (x < 0 ? 1 : -1));
      }}
    >
      <p className={styles.example}>예시 화면이에요. 저장되지 않아요.</p>
      <button type="button" className={styles.skip} onClick={onEnd}>
        건너뛰기
      </button>
      <div className={styles.words} aria-live="polite">
        <h2>{scene?.title}</h2>
        <p>{scene?.sub}</p>
        <p className={hidden}>
          장면 {scenes.length}개 중 {ORDINALS[at]} 번째. {scene?.said}
        </p>
      </div>
      {scene && <Stage key={`${at}|${run}`} scene={scene} />}
      <div className={styles.foot}>
        <div className={styles.dots}>
          {scenes.map(({ title }, i) => (
            <button
              key={title}
              type="button"
              aria-label={`${ORDINALS[i] ?? ''} 번째 장면 ${i === at ? '다시 ' : ''}보기`}
              aria-current={i === at ? 'step' : undefined}
              onClick={() => {
                show(i);
              }}
            >
              <i />
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.next}
          onClick={() => {
            if (at === scenes.length - 1) onEnd();
            else show(at + 1);
          }}
        >
          {at === scenes.length - 1 ? last : '다음'}
        </button>
      </div>
    </dialog>
  );
}

/** From the last button on to the first one, and back: the browser would leave the page in between. */
function keepInside(event: KeyboardEvent<HTMLDialogElement>) {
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
function Stage({ scene: { steps, Picture } }: { scene: Scene }) {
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
  const has = (moment: Moment) => steps.slice(0, step).some(({ then }) => then === moment);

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
