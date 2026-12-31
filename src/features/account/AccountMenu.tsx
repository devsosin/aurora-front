import { Link } from '@tanstack/react-router';
import { Dialog } from '../../components/Dialog';
import type { BrowserAccount } from '../../lib/trip/storage';
import { syncNow, useSync } from '../../lib/trip/sync';
import type { AccountWindow } from './AccountEntry';
import styles from './accountMenu.module.css';
import { LOGGED_OUT } from './messages';
import { useMe } from './useMe';

interface AccountMenuProps {
  account: BrowserAccount;
  /** The button in the header: on a computer the menu opens below it. */
  at?: Element;
  onOpen: (view: AccountWindow) => void;
  onClose: () => void;
}

export function AccountMenu({ account, at, onOpen, onClose }: AccountMenuProps) {
  const { data } = useMe(account.accountId, account.isLoggedIn);
  const row = (view: AccountWindow, label: string, value?: string, className = '') => (
    <button
      type="button"
      className={`${styles.row} ${className}`}
      onClick={() => {
        onOpen(view);
      }}
    >
      {label}
      {value && <small>{value}</small>}
    </button>
  );
  return (
    // The address is only known to the server.
    <Dialog title={data?.email ?? '내 계정'} at={at} hasClose onClose={onClose}>
      <SaveStatus isLoggedIn={account.isLoggedIn} onClose={onClose} />
      {account.isLoggedIn && (
        <div className={styles.rows}>
          {row('ad', '광고성 정보 수신', data && (data.adConsent ? '동의함' : '동의 안 함'))}
          {row('change', '비밀번호 바꾸기')}
          {row('logout', '로그아웃')}
          {row('delete', '계정 삭제', undefined, styles.del)}
        </div>
      )}
    </Dialog>
  );
}

/** Whether the server has all trips, and what can be done if not */
function SaveStatus({ isLoggedIn, onClose }: { isLoggedIn: boolean; onClose: () => void }) {
  const { status, refused } = useSync();
  const retry = (
    <button type="button" className={styles.act} onClick={() => void syncNow()}>
      다시 시도
    </button>
  );
  const shown = isLoggedIn ? status : 'logged out';
  return (
    <div className={styles.status} role="status">
      {shown === 'saved' && <p>일정을 모두 저장했어요</p>}
      {shown === 'sending' && <p>일정을 저장하고 있어요</p>}
      {shown === 'offline' && (
        <>
          <p>인터넷에 연결되지 않아 아직 저장하지 못했어요.</p>
          {retry}
        </>
      )}
      {shown === 'failed' && (
        <>
          <p>아직 저장하지 못한 일정이 있어요.</p>
          {retry}
        </>
      )}
      {shown === 'limit' && <p>일정 {refused.length}개는 너무 크거나 많아서 이 기기에만 있어요.</p>}
      {shown === 'outdated' && (
        <>
          <p>앱이 새로워졌어요. 새로고침해 주세요.</p>
          <button
            type="button"
            className={styles.act}
            onClick={() => {
              location.reload();
            }}
          >
            새로고침
          </button>
        </>
      )}
      {shown === 'logged out' && (
        <>
          <p>{LOGGED_OUT}</p>
          <Link className={styles.act} to="/login" onClick={onClose}>
            로그인
          </Link>
        </>
      )}
    </div>
  );
}
