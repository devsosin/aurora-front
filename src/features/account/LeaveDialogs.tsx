// Logging out and deleting the account. Both take the trips of the account out of this browser.
import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { showToast } from '../../components/toast';
import { Button, primaryButton, secondaryButton } from '../../components/ui';
import { deleteAccount, logOut } from '../../lib/api/account';
import { leave } from '../../lib/session';
import { isKept } from '../../lib/trip/kept';
import type { Leaving } from '../../lib/trip/slots';
import { useTrips } from '../../lib/trip/store';
import { getSyncState, syncNow } from '../../lib/trip/sync';
import styles from './accountMenu.module.css';
import { OFFLINE, WRONG_PASSWORD } from './messages';
import { endIfLoggedOut } from './request';
import { Bad, Form, Input, Tick, useRequest } from './Screen';

const NO_ROOM = '이 기기의 저장 공간이 모자라 일정을 남길 수 없어요.';

interface LeaveProps {
  accountId: number;
  onClose: () => void;
}

export function LogoutDialog({ accountId, onClose }: LeaveProps) {
  const [keep, setKeep] = useState(false);
  /** The server does not have everything, also after another try. */
  const [isUnsent, setIsUnsent] = useState(false);
  const { problem, setProblem, isPending, run } = useRequest();
  /** Sends what is left first. */
  const out = (how: Leaving) =>
    void run(
      async () => {
        await syncNow();
        // Without a connection the cookie cannot be removed: there is nothing to ask.
        if (getSyncState().status === 'offline') {
          setProblem({ field: 'form', text: OFFLINE });
          return;
        }
        const why = await leave(logOut, how);
        if (why === 'unsent') setIsUnsent(true);
        if (why === 'full') setProblem({ field: 'form', text: NO_ROOM });
        if (why) return;
        onClose();
        showToast('로그아웃했어요');
      },
      (error) => {
        endIfLoggedOut(accountId, error);
      },
    );
  const send = () => {
    out(keep ? 'keep' : 'forget');
  };
  return (
    <Dialog title="로그아웃할까요?" hasClose onClose={onClose}>
      {isUnsent ? (
        <p role="alert">
          계정에 아직 저장하지 못한 일정이 있어요. 지금 로그아웃하면 일정은 이 기기에 남아요.
        </p>
      ) : (
        <>
          <p>일정은 계정에 그대로 있어요.</p>
          <Tick
            checked={keep}
            onChange={setKeep}
            of="form"
            problem={null}
            more="여럿이 쓰는 컴퓨터라면 선택하지 마세요."
          >
            이 기기에도 일정 남기기
          </Tick>
        </>
      )}
      <Bad of="form" problem={problem} />
      <div className={dialogActions}>
        {isUnsent ? (
          <>
            <Button onClick={send} disabled={isPending}>
              다시 저장하기
            </Button>
            <Button
              primary
              disabled={isPending}
              onClick={() => {
                out('keep');
              }}
            >
              남기고 로그아웃
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>취소</Button>
            <Button primary onClick={send} disabled={isPending}>
              로그아웃
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}

export function DeleteDialog({ accountId, onClose }: LeaveProps) {
  const [password, setPassword] = useState('');
  const [keep, setKeep] = useState(true);
  const count = useTrips().trips.filter(isKept).length;
  const { problem, setProblem, isPending, run } = useRequest();
  const send = () => {
    if (!password) {
      setProblem({ field: 'current', text: WRONG_PASSWORD });
      return;
    }
    void run(
      async () => {
        // What another device has added is kept too.
        if (keep) await syncNow();
        const why = await leave(() => deleteAccount(password), keep ? 'keep' : 'forget unsent');
        if (why === 'full') setProblem({ field: 'form', text: NO_ROOM });
        if (why) return;
        onClose();
        showToast('계정을 삭제했어요');
      },
      (error) => {
        endIfLoggedOut(accountId, error);
      },
    );
  };
  return (
    <Dialog title="계정을 삭제할까요?" hasClose onClose={onClose}>
      <p>
        {count > 0 ? `계정과 저장한 일정 ${count}개가` : '계정이'} 바로 지워져요. 되돌릴 수 없어요.
      </p>
      <Form onSubmit={send}>
        <Input
          label="비밀번호"
          of="current"
          type="password"
          autoComplete="current-password"
          problem={problem}
          value={password}
          onChange={setPassword}
        />
        {count > 0 && (
          <Tick checked={keep} onChange={setKeep} of="form" problem={null}>
            이 기기에는 일정 남기기
          </Tick>
        )}
        <Bad of="form" problem={problem} />
        <div className={dialogActions}>
          <button type="button" className={secondaryButton} onClick={onClose}>
            취소
          </button>
          <button type="submit" className={`${primaryButton} ${styles.erase}`} disabled={isPending}>
            계정 삭제
          </button>
        </div>
      </Form>
    </Dialog>
  );
}
