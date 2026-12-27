import { useState } from 'react';
import { isTouch } from '../../components/screen';
import styles from './route.module.css';

const KEY = 'aurora-has-dragged';

function hasDragged() {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true; // It would never go.
  }
}

export function rememberDrag() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // The hint stays away then, see above.
  }
}

/**
 * What can be done with the list, until it was done once. It goes when the list is opened again: the
 * places must not move up under the finger that has just dropped one.
 */
export function DragHint() {
  const [isShown] = useState(() => !hasDragged());
  if (!isShown) return null;
  return (
    <p className={styles.dragHint}>
      {isTouch() ? (
        <>
          장소를 길게 눌러 끌면 순서를 바꿀 수 있어요.
          <br />
          장소 사이를 누르면 날짜를 나눌 수 있어요.
        </>
      ) : (
        '장소를 끌어서 순서를 바꾸고, 장소 사이를 눌러 날짜를 나눠 보세요.'
      )}
    </p>
  );
}
