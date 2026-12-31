import { expect, it, vi } from 'vitest';
import { keepTrips, stop } from '../test/fixtures';
import { mockApi } from '../test/api';
import type { ApiError } from './api/client';
import { getServerTrips, logIn, logOut, putTrip, setAdConsent, signUp } from './api/account';
import { enter, leave } from './session';
import { readAccount } from './trip/storage';
import { getTrips, updateTrip } from './trip/store';

const account = { accountId: 1, email: 'mina@example.com' };
const begin = () => enter(() => logIn('mina@example.com', 'password'));
const start = () => {
  keepTrips({ id: 'a', days: [[stop(1, 'a')]] });
  window.dispatchEvent(new StorageEvent('storage'));
};
const failure = (status: number, body: object) => () => Response.json(body, { status });

it('logs in, brings the trips and logs out again', async () => {
  start();
  const requests = mockApi({
    '/auth/login': () => account,
    '/v1/trips': () => ({ trips: [] }),
    '/auth/logout': () => new Response(null, { status: 204 }),
  });
  expect(await begin()).toEqual({ account, opened: { moved: 1, waiting: 0 }, unsentOfOther: 0 });
  expect(await leave(logOut, 'forget')).toBe('unsent');
  expect(requests).toEqual(['/v1/auth/login', '/v1/trips']);
  expect(await leave(logOut, 'keep')).toBe('');
  expect(getTrips().trips).toHaveLength(1);
  expect(readAccount()).toBeNull();
});

it('is logged in with the trips of the device when those of the account do not come', async () => {
  start();
  mockApi({ '/auth/login': () => account, '/v1/trips': failure(503, {}) });
  expect(await begin()).toMatchObject({ opened: null });
  expect(readAccount()?.isLoggedIn).toBe(true);
  expect(getTrips().trips).toHaveLength(1);
});

it('changes nothing when a request fails', async () => {
  start();
  mockApi({ '/auth/login': failure(401, { error_code: 'WRONG_LOGIN' }) });
  await expect(begin()).rejects.toMatchObject({ status: 401, code: 'WRONG_LOGIN' });
  expect(readAccount()).toBeNull();
  mockApi({ '/auth/login': () => account, '/v1/trips': () => ({ trips: [] }) });
  await begin();
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
  await expect(leave(logOut, 'keep')).rejects.toMatchObject({ status: 0 });
  expect(readAccount()?.isLoggedIn).toBe(true);
  expect(getTrips().trips).toHaveLength(1);
});

it('keeps a trip that is changed while the logout is on its way', async () => {
  mockApi({
    '/auth/login': () => account,
    '/v1/trips': () => ({ trips: [] }),
    '/auth/logout': () => {
      updateTrip({ name: 'late', days: [[stop(1, 'a')]] });
      return new Response(null, { status: 204 });
    },
  });
  await begin();
  expect(await leave(logOut, 'forget')).toBe('unsent');
  expect(getTrips().trips).toMatchObject([{ name: 'late' }]);
  expect(readAccount()?.isLoggedIn).toBe(false);
});

it('sends what the server wants and reads its errors', async () => {
  const sent: [string, RequestInit][] = [];
  let answer = () => new Response(null, { status: 304 });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    sent.push([url, init]);
    return Promise.resolve(answer());
  });
  expect(await getServerTrips('"e"')).toBeNull();
  expect(sent[0]).toMatchObject([
    '/v1/trips',
    { method: 'GET', cache: 'no-store', headers: { 'If-None-Match': '"e"' } },
  ]);

  answer = failure(409, { error_code: 'TRIP_CHANGED', rev: 5, doc: null });
  const error = (await putTrip('x', 2, { v: 3 }).catch((e: unknown) => e)) as ApiError;
  expect(error).toMatchObject({ code: 'TRIP_CHANGED', body: { rev: 5, doc: null } });
  answer = failure(429, { error_code: 'TOO_MANY_ATTEMPTS', retryAfter: 90 });
  await expect(signUp('m@example.com', 'password')).rejects.toMatchObject({ retryAfter: 90 });
  expect(sent[2]?.[1].body).toBe('{"email":"m@example.com","password":"password"}');
  answer = () => new Response('<html>', { status: 502 });
  await expect(logOut()).rejects.toMatchObject({ status: 502, code: '', triesLeft: null });
  expect(sent[3]?.[1]).toMatchObject({ headers: { 'Content-Type': 'application/json' } });
  answer = () => Response.json(account);
  await setAdConsent();
  expect(sent[4]?.[1].body).toBe('{"agreed":false}');
  // No answer that is cut off may pass for an empty account.
  answer = () => Response.json({});
  await expect(getServerTrips()).rejects.toThrow();
});
