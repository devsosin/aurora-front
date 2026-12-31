import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { showToast } from '../../components/toast';
import { changePassword } from '../../lib/api/account';
import styles from './accountMenu.module.css';
import { SHORT_PASSWORD, WRONG_PASSWORD } from './messages';
import { endIfLoggedOut } from './request';
import { Bad, Form, Input, Submit, useRequest } from './Screen';
import { useMe } from './useMe';
import { isLongEnough } from './values';

export function PasswordDialog({ accountId, onClose }: { accountId: number; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [next, setNext] = useState('');
  const { problem, setProblem, isPending, run } = useRequest();
  const email = useMe(accountId, true).data?.email;
  const send = () => {
    if (!password || !isLongEnough(next)) {
      setProblem(
        password
          ? { field: 'password', text: SHORT_PASSWORD }
          : { field: 'current', text: WRONG_PASSWORD },
      );
      return;
    }
    void run(
      async () => {
        await changePassword(password, next);
        onClose();
        showToast('비밀번호를 바꿨어요');
      },
      (error) => {
        endIfLoggedOut(accountId, error);
      },
    );
  };
  return (
    <Dialog title="비밀번호 바꾸기" hasClose onClose={onClose}>
      <Form onSubmit={send}>
        {/* Tells a password manager whose password this is. */}
        <input type="email" autoComplete="username" value={email ?? ''} readOnly hidden />
        <Input
          label="지금 비밀번호"
          of="current"
          type="password"
          autoComplete="current-password"
          problem={problem}
          value={password}
          onChange={setPassword}
        />
        <Input
          label="새 비밀번호"
          hint="8자 이상"
          of="password"
          type="password"
          autoComplete="new-password"
          problem={problem}
          value={next}
          onChange={setNext}
        />
        <Bad of="form" problem={problem} />
        <Submit isPending={isPending}>비밀번호 바꾸기</Submit>
      </Form>
      <p className={styles.say}>다른 기기에서는 모두 로그아웃돼요.</p>
    </Dialog>
  );
}
