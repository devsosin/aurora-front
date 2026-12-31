import { useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { Dialog } from '../../components/Dialog';
import { deviceTrips, readAccountTrips, takeLoginEnd } from '../../lib/trip/slots';
import type { BrowserAccount } from '../../lib/trip/storage';
import { useTrips } from '../../lib/trip/store';
import type { Limit } from '../../lib/trip/sync';
import { syncNow, useSync } from '../../lib/trip/sync';
import type { AccountWindow } from './AccountEntry';
import styles from './accountMenu.module.css';
import { LOGGED_OUT } from './messages';
import { askToPick } from './pick';
import { useMe } from './useMe';

const OVER_LIMIT: Record<Limit, (count: number) => string> = {
  TOO_LARGE: (count) =>
    `일정 ${count}개는 내용이 너무 많아 이 기기에만 있어요. 담은 곳이나 메모를 줄이면 계정에 저장할 수 있어요.`,
  // A deletion in the account sends the refused ones again.
  TOO_MANY_TRIPS: (count) =>
    `계정에 저장할 수 있는 개수를 넘어서 일정 ${count}개는 이 기기에만 있어요. 계정에 저장한 일정을 지우면 이 일정도 저장할 수 있어요.`,
  TRIPS_TOO_LARGE: (count) =>
    `계정의 저장 공간이 모자라 일정 ${count}개는 이 기기에만 있어요. 계정에 저장한 일정을 지워 공간을 늘리면 저장할 수 있어요.`,
};

interface AccountMenuProps {
  account: BrowserAccount;
  /** The button in the header: on a computer the menu opens below it. */
  at?: Element;
  onOpen: (view: AccountWindow) => void;
  onClose: () => void;
}

export function AccountMenu({ account, at, onOpen, onClose }: AccountMenuProps) {
  const { data } = useMe(account.accountId, account.isLoggedIn);
  // Not before the trips of the account have come: nothing can be moved to them.
  useTrips();
  const left = readAccountTrips(account.accountId) ? deviceTrips(account.accountId).length : 0;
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
          {left > 0 && (
            <button
              type="button"
              className={styles.row}
              onClick={() => {
                onClose();
                askToPick(account.accountId);
              }}
            >
              이 기기에만 있는 일정<small>{left}개</small>
            </button>
          )}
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
  const { status, limits } = useSync();
  const retry = (
    <button type="button" className={styles.act} onClick={() => void syncNow()}>
      다시 시도
    </button>
  );
  const shown = isLoggedIn ? status : 'logged out';
  // Read here, it is not said again after the menu.
  useEffect(() => {
    if (!isLoggedIn) takeLoginEnd();
  }, [isLoggedIn]);
  return (
    <div className={styles.status} role="status">
      {shown === 'saved' && <p>일정을 모두 저장했어요</p>}
      {shown === 'sending' && <p>일정을 계정에 저장하고 있어요</p>}
      {shown === 'offline' && (
        <>
          <p>인터넷에 연결되지 않아 일정을 아직 계정에 저장하지 못했어요.</p>
          {retry}
        </>
      )}
      {shown === 'failed' && (
        <>
          <p>계정에 아직 저장하지 못한 일정이 있어요.</p>
          {retry}
        </>
      )}
      {shown === 'limit' &&
        Object.entries(OVER_LIMIT).map(([limit, text]) => {
          const count = limits.filter((other) => other === limit).length;
          return count > 0 && <p key={limit}>{text(count)}</p>;
        })}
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
