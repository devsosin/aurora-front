import { Icon } from '../Icon';
import styles from './InstallRow.module.css';
import { openScene, useInstall } from './offer';
import { installWay } from './way';

/** The quiet way back to the install scene, wherever there is something to offer */
export function InstallRow() {
  const way = installWay(useInstall().prompt !== null);
  if (!way) return null;
  return (
    <button type="button" className={styles.row} aria-haspopup="dialog" onClick={openScene}>
      <Icon name="add" />
      {way.kind === 'android' || way.kind === 'desktop' ? '앱으로 설치하기' : '홈 화면에 추가하기'}
    </button>
  );
}
