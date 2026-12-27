import type { ReactNode } from 'react';
import type { Companion, Reason } from '../lib/api/types';
import { sourceLabel } from '../lib/words';
import styles from './ui.module.css';

interface ButtonProps {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** The one thing to do next */
  primary?: boolean;
  /** For a button that stays on */
  pressed?: boolean;
}

export function Button({ children, onClick, disabled, primary, pressed }: ButtonProps) {
  return (
    <button
      type="button"
      className={primary ? primaryButton : secondaryButton}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
    >
      {children}
    </button>
  );
}

/** Looks like a button, opens another site. */
export function ButtonLink({ children, href }: { children: ReactNode; href: string }) {
  return (
    <a className={styles.button} href={href} target="_blank" rel="noopener">
      {children}
    </a>
  );
}

export function SourceLink({ reason, wanted }: { reason: Reason; wanted?: Companion }) {
  return (
    <a className={styles.source} href={reason.sourceUrl} target="_blank" rel="noopener">
      {sourceLabel(reason, wanted)}
    </a>
  );
}

interface NoticeProps {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  /** For errors: screen readers read them at once */
  alert?: boolean;
}

/** Tells what happened and what one can do about it. */
export function Notice({ title, children, actions, alert }: NoticeProps) {
  return (
    <div className={styles.notice} role={alert ? 'alert' : 'status'}>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Notice
      alert
      title={`${what} 불러오지 못했어요`}
      actions={<Button onClick={onRetry}>다시 시도</Button>}
    >
      연결을 확인하고 다시 시도해 주세요.
    </Notice>
  );
}

export function LoadingRows({ count = 5 }: { count?: number }) {
  return (
    <div role="status">
      <span className={styles.hidden}>불러오는 중이에요</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={styles.skeleton} aria-hidden="true">
          <span />
          <div>
            <span />
            <span />
            <span />
          </div>
        </div>
      ))}
    </div>
  );
}

/** For links inside of the app that look like a button */
export const secondaryButton = styles.button;
export const primaryButton = `${styles.button} ${styles.primary}`;
export const field = styles.field;
/** Only for whoever hears the page */
export const hidden = styles.hidden;
export const tabs = styles.tabs;
export const backLink = styles.back;
export const sourceLink = styles.source;
