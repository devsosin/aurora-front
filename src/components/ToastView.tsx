import { useEffect, useState } from 'react';
import styles from './ToastView.module.css';
import { hideToast, useToast } from './toast';

const SHOWN_MS = 5000;
/** With something to press */
const LONG_MS = 7000;

/** Stays while one is about to press its button. */
export function ToastView() {
  const toast = useToast();
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || toast.stays || held) return;
    const timer = setTimeout(
      () => {
        hideToast();
      },
      toast.undo ? LONG_MS : SHOWN_MS,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [toast, held]);
  const press = (run?: () => void) => {
    setHeld(false);
    hideToast();
    // What it does can say something new.
    run?.();
  };
  return (
    <div
      className={styles.place}
      role="status"
      onPointerEnter={() => {
        setHeld(true);
      }}
      onPointerLeave={() => {
        setHeld(false);
      }}
      onFocus={() => {
        setHeld(true);
      }}
      onBlur={() => {
        setHeld(false);
      }}
    >
      {toast && (
        <div className={styles.toast}>
          <span>{toast.text}</span>
          {toast.more && (
            <button
              type="button"
              onClick={() => {
                press(toast.more?.run);
              }}
            >
              {toast.more.label}
            </button>
          )}
          {(toast.undo ?? toast.stays) && (
            <button
              type="button"
              onClick={() => {
                press(toast.undo);
              }}
            >
              {toast.undo ? '되돌리기' : '확인'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
