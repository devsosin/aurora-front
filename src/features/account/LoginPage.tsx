import { useState } from 'react';
import { logIn } from '../../lib/api/account';
import { enter } from '../../lib/session';
import styles from './account.module.css';
import { draft } from './draft';
import { useFinish } from './finish';
import { BAD_EMAIL } from './messages';
import { AccountLink, Bad, EmailInput, Form, Input, Screen, Submit, useRequest } from './Screen';
import { isEmail } from './values';

export function LoginPage() {
  const [email, setEmail] = useState(draft.get().email);
  const [password, setPassword] = useState('');
  const { problem, setProblem, isPending, run } = useRequest();
  const finish = useFinish('login');
  const send = () => {
    if (!isEmail(email)) setProblem({ field: 'email', text: BAD_EMAIL });
    else
      void run(async () => {
        finish(await enter(() => logIn(email.trim(), password)));
      });
  };
  return (
    <Screen title="로그인">
      <p className={styles.note}>휴대폰과 컴퓨터에서 같은 일정을 볼 수 있어요.</p>
      <Form onSubmit={send}>
        <EmailInput
          value={email}
          problem={problem}
          onChange={(value) => {
            setEmail(value);
            draft.set({ email: value });
          }}
        />
        <Input
          label="비밀번호"
          of="password"
          problem={problem}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <Bad of="form" problem={problem} />
        <Submit isPending={isPending}>로그인</Submit>
      </Form>
      <AccountLink to="/signup" primaryLook="button">
        가입하기
      </AccountLink>
      <AccountLink to="/password" primaryLook="link">
        비밀번호 재설정
      </AccountLink>
    </Screen>
  );
}
