// The frame of the screens of the login, and the parts of their forms.
import { Link, useRouter, useRouterState } from '@tanstack/react-router';
import type { InputHTMLAttributes, ReactNode, SyntheticEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useShowOnMap } from '../../components/mapStage';
import { PageBack } from '../../components/PageBack';
import { usePanelPage } from '../../components/panel';
import { backLink, field, primaryButton, secondaryButton } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { usePageTitle } from '../../components/usePageTitle';
import { readAccount } from '../../lib/trip/storage';
import styles from './account.module.css';
import type { Field, Problem } from './messages';
import { problemOf } from './messages';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** How many entries up to this one are screens of the login */
    accountDepth?: number;
  }
}

interface ScreenProps {
  title: string;
  children: ReactNode;
  /** In place of the way to the page before */
  onBack?: () => void;
}

export function Screen({ title, children, onBack }: ScreenProps) {
  usePageTitle(title);
  usePanelPage(`account|${title}`, { title, restores: false });
  // Nothing of its own: the map stays where it is.
  useShowOnMap({ frame: '' });
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [title]);
  // Somebody who is logged in already has nothing to do here.
  const router = useRouter();
  useEffect(() => {
    if (readAccount()?.isLoggedIn) void router.navigate({ to: '/', replace: true });
  }, [router]);
  return (
    <>
      {onBack ? (
        <button type="button" className={backLink} onClick={onBack}>
          <Icon name="back" />
          뒤로
        </button>
      ) : (
        <PageBack />
      )}
      <div className={styles.page}>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {children}
      </div>
    </>
  );
}

/** To another screen of the login: the way back leads through it. */
export function AccountLink({
  to,
  children,
  primaryLook,
}: {
  to: '/login' | '/signup' | '/password';
  children: ReactNode;
  /** `button` looks like the second thing to do, `link` like a line of text */
  primaryLook: 'button' | 'link';
}) {
  const depth = useRouterState({ select: ({ location }) => location.state.accountDepth ?? 1 });
  return (
    <Link
      to={to}
      state={{ accountDepth: depth + 1 }}
      className={primaryLook === 'button' ? `${secondaryButton} ${styles.second}` : styles.link}
    >
      {children}
    </Link>
  );
}

/** One request at a time, with the text for what went wrong */
export function useRequest() {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isPending, setIsPending] = useState(false);
  // Faster than the state: a second press comes before the button is disabled.
  const busy = useRef(false);
  const run = async (request: () => Promise<void>, onError?: (error: unknown) => void) => {
    if (busy.current) return;
    busy.current = true;
    setIsPending(true);
    setProblem(null);
    try {
      await request();
    } catch (error) {
      setProblem(problemOf(error));
      onError?.(error);
    } finally {
      busy.current = false;
      setIsPending(false);
    }
  };
  return { problem, setProblem, isPending, run };
}

export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    onSubmit();
  };
  // The texts are ours, not the bubbles of the browser.
  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {children}
    </form>
  );
}

/** Stands under what it is about, and is read at once. */
export function Bad({ of, problem }: { of: Field; problem: Problem | null }) {
  if (problem?.field !== of) return null;
  return (
    <p className={styles.bad} role="alert" id={`bad-${of}`}>
      {problem.text}
    </p>
  );
}

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  /** Beside the label */
  hint?: string;
  of: Field;
  problem: Problem | null;
  onChange: (value: string) => void;
}

export function Input({ label, hint, of, problem, onChange, className, ...input }: InputProps) {
  const isBad = problem?.field === of;
  const element = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (problem?.field === of) element.current?.focus();
  }, [problem, of]);
  return (
    <>
      <label className={styles.label}>
        <span>
          {label}
          {hint && <small>{hint}</small>}
        </span>
        <input
          {...input}
          ref={element}
          className={[field, styles.input, className].filter(Boolean).join(' ')}
          aria-invalid={isBad || undefined}
          aria-describedby={isBad ? `bad-${of}` : undefined}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </label>
      <Bad of={of} problem={problem} />
    </>
  );
}

export function EmailInput(props: Pick<InputProps, 'value' | 'onChange' | 'problem'>) {
  return (
    <Input
      {...props}
      label="이메일"
      of="email"
      type="email"
      inputMode="email"
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
    />
  );
}

interface TickProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  of: Field;
  problem: Problem | null;
  children: ReactNode;
  /** Under the line beside the box */
  more?: string;
}

export function Tick({ checked, onChange, of, problem, children, more }: TickProps) {
  return (
    <>
      <label className={styles.tick}>
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={problem?.field === of ? `bad-${of}` : undefined}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        <span>
          {children}
          {more && <small>{more}</small>}
        </span>
      </label>
      <Bad of={of} problem={problem} />
    </>
  );
}

export function Submit({ children, isPending }: { children: string; isPending: boolean }) {
  return (
    <button type="submit" className={`${primaryButton} ${styles.submit}`} disabled={isPending}>
      {children}
    </button>
  );
}
