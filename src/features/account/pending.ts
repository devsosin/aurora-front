// The code that was sent by mail and is still to be typed. It is kept so that its screen is still
// there after a look at the mail. Never a password.
import type { AnyRouter } from '@tanstack/react-router';
import { login } from '../../components/install/login';
import type { CodeSent } from '../../lib/api/account';

export type Purpose = 'signup' | 'password';

export interface Pending {
  requestId: string;
  email: string;
  purpose: Purpose;
  /** Time when the code is over */
  until: number;
}

const KEY = 'aurora-code';
const LONGEST_MS = 10 * 60_000;

export function keepCode(purpose: Purpose, email: string, sent: CodeSent): Pending {
  const until = Date.now() + Math.min(sent.expiresIn * 1000, LONGEST_MS);
  const pending = { requestId: sent.requestId, email, purpose, until };
  try {
    localStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // Without storage the screen lasts as long as the page.
  }
  return pending;
}

export function forgetCode() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Null without any, and when its time is over */
export function readCode(): Pending | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Pending> | null;
    if (!kept) return null;
    const { requestId, email, purpose, until } = kept;
    if (
      typeof requestId === 'string' &&
      typeof email === 'string' &&
      (purpose === 'signup' || purpose === 'password') &&
      typeof until === 'number' &&
      until > Date.now()
    ) {
      return { requestId, email, purpose, until };
    }
    forgetCode();
    return null;
  } catch {
    return null;
  }
}

/** For an app that was started anew while a code was waited for */
export async function reopenCode(router: AnyRouter) {
  const pending = login.isAvailable() ? readCode() : null;
  if (!pending) return;
  await router.load();
  await router.navigate({ to: `/${pending.purpose}` });
}
