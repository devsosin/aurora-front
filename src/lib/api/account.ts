// The requests of an account. Errors are `ApiError` with `code`, `triesLeft` and `retryAfter`; the
// answers are in the README of aurora-back. What changes the login goes through `lib/session.ts`.
import { send } from './client';

/** The mail server can take 13 seconds. */
const MAIL_TIMEOUT_MS = 25_000;

export interface Account {
  accountId: number;
  email: string;
  emailVerified: boolean;
  adConsent: boolean;
  /** Null without any decision */
  adConsentChangedAt: string | null;
}

/** A code works only together with the `requestId`. */
export interface CodeSent {
  requestId: string;
  /** In seconds */
  expiresIn: number;
}

/** The text has to stand next to the checkbox, word for word. */
export interface AdConsentText {
  version: number;
  text: string;
}

export interface ServerTrip {
  id: string;
  rev: number;
  /** As it was sent, with the keys in another order: `readDoc` */
  doc: unknown;
}

const answerOf = async <T>(request: Promise<Response>) => (await (await request).json()) as T;
const done = async (request: Promise<Response>) => {
  await request;
};
const sendCode = (path: string, body: object) =>
  answerOf<CodeSent>(send('POST', path, { body, timeoutMs: MAIL_TIMEOUT_MS }));

/** `adConsentVersion` only if the box is checked */
export const signUp = (email: string, password: string, adConsentVersion?: number) =>
  sendCode('/v1/auth/signup', { email, password, adConsentVersion });
export const resendSignUpCode = (requestId: string) =>
  sendCode('/v1/auth/signup/resend', { requestId });
export const sendPasswordCode = (email: string) => sendCode('/v1/auth/password-code', { email });

// These three begin a login: only as `enter(() => logIn(…))`.
export const verifySignUp = (requestId: string, code: string) =>
  answerOf<Account>(send('POST', '/v1/auth/signup/verify', { body: { requestId, code } }));
export const resetPassword = (requestId: string, code: string, newPassword: string) =>
  answerOf<Account>(
    send('POST', '/v1/auth/password-reset', { body: { requestId, code, newPassword } }),
  );
export const logIn = (email: string, password: string) =>
  answerOf<Account>(send('POST', '/v1/auth/login', { body: { email, password } }));

// These end it: only as `leave(…)`.
export const logOut = () => done(send('POST', '/v1/auth/logout'));
export const logOutAll = () => done(send('POST', '/v1/auth/logout-all'));
export const deleteAccount = (password: string) =>
  done(send('DELETE', '/v1/me', { body: { password } }));

export const getMe = () => answerOf<Account>(send('GET', '/v1/me'));
export const getAdConsentText = () => answerOf<AdConsentText>(send('GET', '/v1/ad-consent'));
/** With the version of the text to agree, without it to withdraw */
export const setAdConsent = (version?: number) =>
  answerOf<Account>(
    send('PUT', '/v1/me/ad-consent', { body: { agreed: version !== undefined, version } }),
  );
export const changePassword = (password: string, newPassword: string) =>
  done(send('POST', '/v1/me/password', { body: { password, newPassword } }));

/** Null if nothing has changed since the answer with this `etag` */
export async function getServerTrips(etag?: string | null) {
  const response = await send('GET', '/v1/trips', { etag });
  if (response.status === 304) return null;
  const { trips } = (await response.json()) as { trips: ServerTrip[] };
  // Whoever takes a cut-off answer for an empty account would delete trips.
  const isTrip = ({ id, rev }: ServerTrip) => typeof id === 'string' && Number.isInteger(rev);
  if (!Array.isArray(trips) || !trips.every(isTrip)) throw new Error('No list of trips');
  return { trips, etag: response.headers.get('ETag') };
}

const tripPath = (id: string) => `/v1/trips/${encodeURIComponent(id)}`;

/** 409 `TRIP_CHANGED` has `rev` and `doc` of the server in the `body` of the error. */
export const putTrip = (id: string, baseRev: number, doc: unknown, keepalive = false) =>
  answerOf<{ rev: number }>(send('PUT', tripPath(id), { body: { baseRev, doc }, keepalive }));
export const deleteTrip = (id: string, baseRev: number, keepalive = false) =>
  done(send('DELETE', `${tripPath(id)}?baseRev=${baseRev}`, { keepalive }));
