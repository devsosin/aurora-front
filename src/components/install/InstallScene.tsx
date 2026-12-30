import { useEffect, useRef, useState } from 'react';
import { Stage, keepInside, useModal } from '../guide/Stage';
import guide from '../guide/guide.module.css';
import { showToast } from '../toast';
import { hidden } from '../ui';
import styles from './install.module.css';
import { login } from './login';
import { closeScene, install, openScene } from './offer';
import { sceneOf } from './pictures';
import type { Way } from './way';

export interface SceneProps {
  way: Way;
  onClose: () => void;
}

const SAID_MS = 4000;

/** How to have Aurora as an app: one scene, with the words and the button for this browser */
export default function InstallScene({ way, onClose }: SceneProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useModal(dialog);
  // Once: a new picture would start from its beginning.
  const [{ title, sub, said, scene }] = useState(() => sceneOf(way));
  const isSignedIn = login.useIsSignedIn();
  const needsLogin = way.kind === 'iphone' && !isSignedIn;
  const isButton = way.kind === 'android' || way.kind === 'desktop';

  const [run, setRun] = useState(0);
  const [isCopied, setIsCopied] = useState(false);
  /** For copying by hand, when the browser does not do it */
  const [address, setAddress] = useState('');
  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => {
      setIsCopied(false);
    }, SAID_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isCopied]);

  const copy = async () => {
    // A shared trip is in its address. Any other page is empty in another browser.
    const { href, origin, pathname } = window.location;
    const url = pathname.endsWith('/shared') ? href : `${origin}/`;
    try {
      await navigator.clipboard.writeText(url);
      setIsCopied(true);
    } catch {
      setAddress(url);
    }
  };

  const [go, press] = isButton
    ? [
        '설치하기',
        () => {
          onClose();
          void install().then((isDone) => {
            if (isDone) {
              showToast(
                way.kind === 'desktop' ? '오로라를 설치했어요' : '홈 화면에 오로라를 추가했어요',
              );
            }
          });
        },
      ]
    : way.kind !== 'iphone'
      ? ['주소 복사하기', () => void copy()]
      : needsLogin
        ? [
            '로그인하고 추가하기',
            () => {
              closeScene();
              login.open(openScene);
            },
          ]
        : [
            '순서 다시 보기',
            () => {
              setRun(run + 1);
            },
          ];

  return (
    <dialog
      ref={dialog}
      className={`${guide.guide} ${styles.install}`}
      aria-label="설치 안내"
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Tab') keepInside(event);
      }}
    >
      <div className={`${guide.words} ${styles.words}`} aria-live="polite">
        <h2>{title}</h2>
        <p>{sub}</p>
        <p className={hidden}>{said}</p>
      </div>
      <Stage key={run} scene={scene} />
      <div className={`${guide.foot} ${styles.foot}`}>
        {needsLogin && <p>먼저 로그인해 두면 앱에서도 같은 일정을 볼 수 있어요.</p>}
        <p role="status">{isCopied && '주소를 복사했어요'}</p>
        {address && (
          <input
            aria-label="복사할 주소"
            readOnly
            value={address}
            onFocus={(event) => {
              event.target.select();
            }}
          />
        )}
        <div className={styles.two}>
          <button type="button" className={styles.later} onClick={onClose}>
            나중에
          </button>
          <button type="button" className={styles.go} onClick={press}>
            {go}
          </button>
        </div>
      </div>
    </dialog>
  );
}
