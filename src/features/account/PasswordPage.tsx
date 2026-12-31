import { useState } from 'react';
import { resetPassword, sendPasswordCode } from '../../lib/api/account';
import { enter } from '../../lib/session';
import { CodeStep } from './CodeStep';
import { draft } from './draft';
import { useFinish } from './finish';
import { BAD_EMAIL } from './messages';
import { forgetCode, keepCode, readCode } from './pending';
import { Bad, EmailInput, Form, Screen, Submit, useRequest } from './Screen';
import { isEmail } from './values';

export function PasswordPage() {
  const [pending, setPending] = useState(() => {
    const kept = readCode();
    return kept?.purpose === 'password' ? kept : null;
  });
  const [email, setEmail] = useState(draft.get().email);
  const { problem, setProblem, isPending, run } = useRequest();
  const finish = useFinish('password');
  const send = () => {
    const address = email.trim();
    if (!isEmail(address)) {
      setProblem({ field: 'email', text: BAD_EMAIL });
      return;
    }
    void run(async () => {
      setPending(keepCode('password', address, await sendPasswordCode(address)));
    });
  };
  const over = () => {
    forgetCode();
    setPending(null);
  };

  if (pending) {
    return (
      <CodeStep
        title="새 비밀번호 정하기"
        pending={pending}
        note="가입한 이메일에만 코드를 보내요."
        submit="비밀번호 바꾸기"
        withPassword
        enter={async (code, password) => {
          finish(await enter(() => resetPassword(pending.requestId, code, password)));
        }}
        resend={() => sendPasswordCode(pending.email)}
        onSent={setPending}
        onBack={over}
        onOver={over}
      />
    );
  }
  return (
    <Screen title="비밀번호 재설정">
      <Form onSubmit={send}>
        <EmailInput
          value={email}
          problem={problem}
          onChange={(value) => {
            setEmail(value);
            draft.set({ email: value });
          }}
        />
        <Bad of="form" problem={problem} />
        <Submit isPending={isPending}>{isPending ? '보내는 중이에요' : '메일로 코드 받기'}</Submit>
      </Form>
    </Screen>
  );
}
