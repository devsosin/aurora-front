import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { getAdConsentText, resendSignUpCode, signUp, verifySignUp } from '../../lib/api/account';
import { ApiError } from '../../lib/api/client';
import { enter } from '../../lib/session';
import styles from './account.module.css';
import { CodeStep } from './CodeStep';
import { draft } from './draft';
import { useFinish } from './finish';
import type { Problem } from './messages';
import { BAD_EMAIL, NO_AGE, problemOf, SHORT_PASSWORD } from './messages';
import { forgetCode, keepCode, readCode } from './pending';
import { Bad, EmailInput, Form, Input, Screen, Submit, Tick, useRequest } from './Screen';
import { isEmail, isLongEnough } from './values';

export function SignupPage() {
  const [pending, setPending] = useState(() => {
    const kept = readCode();
    return kept?.purpose === 'signup' ? kept : null;
  });
  const [isClosed, setIsClosed] = useState(false);
  const [typed, setTyped] = useState(() => draft.get());
  const [password, setPassword] = useState('');
  const { problem, setProblem, isPending, run } = useRequest();
  const finish = useFinish('signup');
  // Without the text there is no box, and the sign-up works all the same.
  const consent = useQuery({
    queryKey: ['ad-consent'],
    queryFn: getAdConsentText,
    retry: false,
    staleTime: 0,
  });
  const type = (next: Partial<typeof typed>) => {
    setTyped({ ...typed, ...next });
    draft.set(next);
  };

  /** What the server surely refuses */
  const missing = (email: string): Problem | null => {
    if (!isEmail(email)) return { field: 'email', text: BAD_EMAIL };
    if (!isLongEnough(password)) return { field: 'password', text: SHORT_PASSWORD };
    return typed.age ? null : { field: 'age', text: NO_AGE };
  };
  const send = () => {
    const email = typed.email.trim();
    const bad = missing(email);
    if (bad) {
      setProblem(bad);
      return;
    }
    const version = typed.ad ? consent.data?.version : undefined;
    void run(
      async () => {
        setPending(keepCode('signup', email, await signUp(email, password, version)));
        setPassword('');
      },
      (error) => {
        if (!(error instanceof ApiError)) return;
        if (error.code === 'SIGNUP_CLOSED') setIsClosed(true);
        if (error.code === 'OLD_CONSENT_TEXT') {
          type({ ad: false });
          void consent.refetch();
        }
      },
    );
  };
  const over = () => {
    forgetCode();
    setPending(null);
  };

  if (isClosed) {
    return (
      <Screen title="지금은 가입할 수 없어요">
        <p className={styles.note}>일정은 로그인하지 않아도 이 기기에 저장돼요.</p>
      </Screen>
    );
  }
  if (pending) {
    return (
      <CodeStep
        title="코드 입력하기"
        pending={pending}
        note="이미 가입한 이메일이면 코드 대신 안내 메일이 가요."
        submit="가입하기"
        enter={async (code) => {
          finish(await enter(() => verifySignUp(pending.requestId, code)));
        }}
        resend={() => resendSignUpCode(pending.requestId)}
        onSent={setPending}
        onBack={over}
        onOver={() => {
          over();
          setProblem(problemOf(new ApiError(410, '', { error_code: 'CODE_EXPIRED' })));
        }}
      />
    );
  }
  const [wording, ...rest] = consent.data?.text.split('\n') ?? [];
  return (
    <Screen title="가입하기">
      <Form onSubmit={send}>
        <EmailInput
          value={typed.email}
          problem={problem}
          onChange={(email) => {
            type({ email });
          }}
        />
        <Input
          label="비밀번호"
          hint="8자 이상"
          of="password"
          problem={problem}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
        />
        <Tick
          checked={typed.age}
          onChange={(age) => {
            type({ age });
          }}
          of="age"
          problem={problem}
        >
          [필수] 만 14세 이상이에요
        </Tick>
        {wording && (
          <Tick
            checked={typed.ad}
            onChange={(ad) => {
              type({ ad });
            }}
            of="consent"
            problem={problem}
            more={rest.join('\n')}
          >
            {wording}
          </Tick>
        )}
        {/* A code that is over leaves only the form to say so. */}
        <Bad of="code" problem={problem} />
        <Bad of="form" problem={problem} />
        <Submit isPending={isPending}>{isPending ? '보내는 중이에요' : '메일로 코드 받기'}</Submit>
      </Form>
      <p className={styles.say}>
        가입하면 <Link to="/terms">이용약관</Link>에 동의하게 돼요.{' '}
        <Link to="/privacy">개인정보 처리방침</Link>
      </p>
    </Screen>
  );
}
