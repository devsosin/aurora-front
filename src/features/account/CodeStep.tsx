// The second step of a sign-up and of a new password: the code that came by mail.
import { useState } from 'react';
import { showToast } from '../../components/toast';
import type { CodeSent } from '../../lib/api/account';
import { ApiError } from '../../lib/api/client';
import styles from './account.module.css';
import { NO_CODE, SHORT_PASSWORD } from './messages';
import type { Pending } from './pending';
import { keepCode } from './pending';
import { Bad, EmailInput, Form, Input, Screen, Submit, useRequest } from './Screen';
import { isLongEnough } from './values';

interface CodeStepProps {
  title: string;
  pending: Pending;
  /** Whom a code is sent to */
  note: string;
  submit: string;
  /** With a field for a new password */
  withPassword?: boolean;
  enter: (code: string, password: string) => Promise<void>;
  resend: () => Promise<CodeSent>;
  onSent: (pending: Pending) => void;
  onBack: () => void;
  /** The server has no code for this any more */
  onOver: () => void;
}

export function CodeStep({
  title,
  pending,
  note,
  submit,
  withPassword,
  enter,
  resend,
  onSent,
  onBack,
  onOver,
}: CodeStepProps) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const { problem, setProblem, isPending, run } = useRequest();
  const send = () => {
    if (code.length < 6) {
      setProblem({ field: 'code', text: NO_CODE });
    } else if (withPassword && !isLongEnough(password)) {
      setProblem({ field: 'password', text: SHORT_PASSWORD });
    } else {
      void run(() => enter(code, password));
    }
  };
  const again = () => {
    void run(
      async () => {
        onSent(keepCode(pending.purpose, pending.email, await resend()));
        setCode('');
        showToast('코드를 다시 보냈어요');
      },
      (error) => {
        if (error instanceof ApiError && error.code === 'CODE_EXPIRED') onOver();
      },
    );
  };
  return (
    <Screen title={title} onBack={onBack}>
      <p className={styles.note}>{pending.email}에 보낸 코드를 10분 안에 입력해 주세요.</p>
      <p className={styles.say}>{note}</p>
      <Form onSubmit={send}>
        {/* For a password manager: whose new password this is */}
        {withPassword && (
          <div hidden>
            <EmailInput value={pending.email} onChange={() => undefined} problem={null} />
          </div>
        )}
        <Input
          label="코드 6자리"
          of="code"
          problem={problem}
          className={styles.code}
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          // No `maxLength`: it would cut a pasted "482 913" before the space is gone.
          onChange={(value) => {
            setCode(value.replace(/\D/g, '').slice(0, 6));
          }}
        />
        {withPassword && (
          <Input
            label="새 비밀번호"
            hint="8자 이상"
            of="password"
            problem={problem}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
          />
        )}
        <Bad of="form" problem={problem} />
        <Bad of="email" problem={problem} />
        <Submit isPending={isPending}>{submit}</Submit>
      </Form>
      <button type="button" className={styles.link} onClick={again} disabled={isPending}>
        코드 다시 받기
      </button>
    </Screen>
  );
}
