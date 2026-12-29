import { useEffect, useState } from 'react';
import styles from './ToastView.module.css';
import { hideToast, useToast } from './toast';

const SHOWN_MS = 5000;

/** Stays while one is about to press its button. */
export function ToastView() {
  const toast = useToast();
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || toast.stays || held) return;
    const timer = setTimeout(() => {
      hideToast();
    }, SHOWN_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toast, held]);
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
          {(toast.undo ?? toast.stays) && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setHeld(false);
                hideToast();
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
