import { useEffect, useRef, useState } from 'react';
import { hidden } from '../ui';
import styles from './guide.module.css';
import { Stage, keepInside, useModal } from './Stage';
import { JIUFEN_PHOTO, WAYS } from './scenes';

export interface GuideProps {
  /** What the first page is */
  way: keyof typeof WAYS;
  /** `isFinished`: with the button after the last scene, and not left before */
  onEnd: (isFinished: boolean) => void;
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

  useModal(dialog);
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
        onEnd(false);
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
      <button
        type="button"
        className={styles.skip}
        onClick={() => {
          onEnd(false);
        }}
      >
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
            if (at === scenes.length - 1) onEnd(true);
            else show(at + 1);
          }}
        >
          {at === scenes.length - 1 ? last : '다음'}
        </button>
      </div>
    </dialog>
  );
}
