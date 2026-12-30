import { useLocation } from '@tanstack/react-router';
import type { ComponentType } from 'react';
import { useEffect, useState } from 'react';
import { useTrips } from '../../lib/trip/store';
import { Dialog, dialogActions } from '../Dialog';
import { showToast } from '../toast';
import { Button } from '../ui';
import type { SceneProps } from './InstallScene';
import { closeScene, endOffer, install, isAskDue, loadScene, useInstall } from './offer';
import { installWay } from './way';

/** The install scene and the question after the dates, over whatever page is open */
export function InstallView() {
  const { prompt, isSceneOpen } = useInstall();
  const way = installWay(prompt !== null);
  const [Scene, setScene] = useState<ComponentType<SceneProps> | null>(null);

  useEffect(() => {
    if (!isSceneOpen || Scene) return;
    loadScene().then(
      ({ default: Loaded }) => {
        setScene(() => Loaded);
      },
      () => {
        closeScene(); // Without it the page is still whole.
      },
    );
  }, [isSceneOpen, Scene]);
  // The way back closes it, and not only the page under it.
  const pathname = useLocation({ select: (location) => location.pathname });
  useEffect(() => closeScene, [pathname]);

  const hasDates = useTrips().trips.some(({ date }) => date !== '');
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking && hasDates && !isSceneOpen && way?.kind === 'android' && isAskDue()) {
    setIsAsking(true);
  }
  useEffect(() => {
    if (isAsking) endOffer();
  }, [isAsking]);

  const end = () => {
    setIsAsking(false);
    closeScene();
  };
  return (
    <>
      {isAsking && !isSceneOpen && (
        <Dialog title="여행 중에도 바로 열어 보세요" onClose={end}>
          <p>앱으로 설치하면 인터넷이 안 돼도 이 일정을 볼 수 있어요.</p>
          <div className={dialogActions}>
            <Button onClick={end}>나중에</Button>
            <Button
              primary
              onClick={() => {
                end();
                void install().then((isDone) => {
                  if (isDone) showToast('홈 화면에 오로라를 추가했어요');
                });
              }}
            >
              설치하기
            </Button>
          </div>
        </Dialog>
      )}
      {isSceneOpen && Scene && way && <Scene way={way} onClose={closeScene} />}
    </>
  );
}
