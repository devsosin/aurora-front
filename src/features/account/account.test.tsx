import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '../../components/install/login';
import { hideToast } from '../../components/toast';
import { docOf, readAccount } from '../../lib/trip/storage';
import { EMPTY_TRIP } from '../../lib/trip/types';
import { mockApi } from '../../test/api';
import { keepTrips, stop } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { draft } from './draft';
import { readCode } from './pending';

const EMAIL = 'mina@example.com';
const PASSWORD = 'long enough';
const account = { accountId: 1, email: EMAIL, adConsent: false, adConsentChangedAt: null };
const WORDING = '[선택] 광고성 정보 수신 동의: 받을게요.\n언제든 철회할 수 있어요.';
const sent = { requestId: 'r1', expiresIn: 600 };

const failure =
  (status: number, error_code = '', more: object = {}) =>
  () =>
    Response.json({ error_code, message: 'never shown', ...more }, { status });

/** A server with the sign-up open, with what a test changes */
function server(answers: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    '/v1/ad-consent': () => ({ version: 3, text: WORDING }),
    '/auth/signup': () => Response.json(sent, { status: 202 }),
    '/auth/password-code': () => Response.json(sent, { status: 202 }),
    '/v1/trips': () => ({ trips: [] }),
    ...answers,
  });
}

beforeEach(() => {
  localStorage.clear();
  window.dispatchEvent(new StorageEvent('storage'));
  draft.clear();
  hideToast();
  vi.spyOn(login, 'isAvailable').mockReturnValue(true);
});

type App = ReturnType<typeof renderApp>;
const field = (label: RegExp) => screen.getByLabelText(label);
const tripWith = (id: string) => ({ ...EMPTY_TRIP, id, days: [[stop(2, '절')]] });
const press = (app: App, name: string) => app.user.click(screen.getByRole('button', { name }));
const alert = async () => (await screen.findByRole('alert')).textContent;

async function fillSignup(app: App, { age = true, ad = false } = {}) {
  const box = await screen.findByRole('checkbox', { name: /광고성/ });
  await app.user.type(field(/이메일/), EMAIL);
  await app.user.type(field(/^비밀번호/), PASSWORD);
  if (age) await app.user.click(screen.getByRole('checkbox', { name: /만 14세/ }));
  if (ad) await app.user.click(box);
  await press(app, '메일로 코드 받기');
}

async function logInAs(app: App) {
  await app.user.type(await screen.findByLabelText('이메일'), EMAIL);
  await app.user.type(field(/^비밀번호/), PASSWORD);
  await press(app, '로그인');
}

/** What a sign-up form sends */
function bodies() {
  const all: unknown[] = [];
  return {
    all,
    answer: (_url: URL, body?: unknown) => {
      all.push(body);
      return Response.json(sent, { status: 202 });
    },
  };
}

it('asks which trips of this device go to an account that has some', async () => {
  server({
    '/auth/login': () => ({ accountId: 77, email: EMAIL, adConsent: false }),
    '/v1/me': () => ({ accountId: 77, email: EMAIL, adConsent: false }),
    '/v1/trips': () => ({ trips: [{ id: 'there', rev: 1, doc: docOf(tripWith('there')) }] }),
  });
  keepTrips({ days: [[stop(1, '성')]] });
  const app = renderApp('/login');
  await logInAs(app);
  expect(
    await screen.findByRole('dialog', { name: '이 기기의 일정도 계정에 저장할까요?' }),
  ).toBeInTheDocument();
});

describe('the switch', () => {
  it('leaves no way to the screens while it is off', async () => {
    vi.spyOn(login, 'isAvailable').mockReturnValue(false);
    server();
    for (const path of ['/login', '/signup', '/password']) {
      const app = renderApp(path);
      await waitFor(() => {
        expect(app.url()).toBe('/');
      });
      expect(screen.queryByRole('link', { name: '로그인' })).toBeNull();
      document.body.innerHTML = '';
    }
  });

  it('shows the entry, which leads to the login and back after it', async () => {
    keepTrips({ days: [[stop(1, '성')]] });
    server({ '/auth/login': () => account });
    const app = renderApp('/cities');
    await app.user.click(await screen.findByRole('link', { name: '로그인' }));
    expect(await screen.findByRole('heading', { name: '로그인' })).toBeInTheDocument();
    await app.user.click(screen.getByRole('link', { name: '가입하기' }));
    await app.user.click(await screen.findByRole('button', { name: '뒤로' }));
    await app.user.click(await screen.findByRole('link', { name: '비밀번호 재설정' }));
    await app.user.click(await screen.findByRole('button', { name: '뒤로' }));
    await logInAs(app);
    await waitFor(() => {
      expect(app.url()).toBe('/cities');
    });
    expect(await screen.findByText('이 기기의 일정 1개를 계정에 저장했어요.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '로그인' })).toBeNull();
  });
});

describe('the sign-up', () => {
  it('sends the version of the consent only when the box is checked', async () => {
    const sentBodies = bodies();
    server({ '/auth/signup': sentBodies.answer });
    const app = renderApp('/signup');
    expect(await screen.findByRole('checkbox', { name: /광고성/ })).not.toBeChecked();
    await fillSignup(app);
    expect(await screen.findByRole('heading', { name: '코드 입력하기' })).toBeInTheDocument();
    await press(app, '뒤로');
    await app.user.type(field(/^비밀번호/), PASSWORD);
    await app.user.click(screen.getByRole('checkbox', { name: /광고성/ }));
    await press(app, '메일로 코드 받기');
    await screen.findByRole('heading', { name: '코드 입력하기' });
    expect(sentBodies.all).toEqual([
      { email: EMAIL, password: PASSWORD },
      { email: EMAIL, password: PASSWORD, adConsentVersion: 3 },
    ]);
  });

  it('works without the text of the consent', async () => {
    const sentBodies = bodies();
    server({ '/v1/ad-consent': failure(503), '/auth/signup': sentBodies.answer });
    const app = renderApp('/signup');
    await app.user.type(await screen.findByLabelText('이메일'), EMAIL);
    await app.user.type(field(/^비밀번호/), PASSWORD);
    await app.user.click(screen.getByRole('checkbox', { name: /만 14세/ }));
    await press(app, '메일로 코드 받기');
    expect(await screen.findByRole('heading', { name: '코드 입력하기' })).toBeInTheDocument();
    expect(sentBodies.all).toEqual([{ email: EMAIL, password: PASSWORD }]);
  });

  it('asks for the age before anything is sent', async () => {
    const requests = server();
    const app = renderApp('/signup');
    await fillSignup(app, { age: false });
    expect(await alert()).toBe('만 14세 이상이면 체크해 주세요.');
    expect(requests).not.toContain('/v1/auth/signup');
  });

  it('keeps the code screen over a new start of the page, and joins with the code', async () => {
    keepTrips({ days: [[stop(1, '성')]] });
    server({
      '/signup/verify': () => ({
        ...account,
        adConsent: true,
        adConsentChangedAt: '2026-12-31T01:00:00Z',
      }),
    });
    const app = renderApp('/signup');
    await fillSignup(app, { ad: true });
    await screen.findByRole('heading', { name: '코드 입력하기' });
    expect(localStorage.getItem('aurora-code')).not.toContain(PASSWORD);
    document.body.innerHTML = '';

    const again = renderApp('/signup');
    await again.user.click(await screen.findByLabelText('코드 6자리'));
    await again.user.paste('482 913');
    expect(field(/코드 6자리/)).toHaveValue('482913');
    await press(again, '가입하기');
    expect(
      await screen.findByText(
        '가입했어요. 이 기기의 일정 1개를 계정에 저장했어요. 2026년 12월 31일에 광고성 정보 수신에 동의했어요. 메일로도 알려 드려요.',
      ),
    ).toBeInTheDocument();
    expect(readCode()).toBeNull();
    expect(readAccount()?.isLoggedIn).toBe(true);
    await waitFor(() => {
      // The start leads to the last city.
      expect(again.url()).toBe('/city/가상시');
    });
  });

  it.each([
    [422, 'INVALID_EMAIL', '이메일 주소를 다시 확인해 주세요.'],
    [422, 'PASSWORD_TOO_SHORT', '비밀번호는 8자 이상으로 정해 주세요.'],
    [422, 'PASSWORD_TOO_LONG', '비밀번호가 너무 길어요. 조금 줄여 주세요.'],
    [422, 'OLD_CONSENT_TEXT', '동의 문구가 바뀌었어요. 새 문구를 확인하고 다시 골라 주세요.'],
    [503, 'MAIL_FAILED', '메일을 보내지 못했어요. 1분쯤 뒤에 다시 시도해 주세요.'],
    [503, 'MAIL_LIMIT', '오늘은 메일을 더 보낼 수 없어요. 내일 다시 시도해 주세요.'],
    [503, 'BUSY', '문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.'],
    [500, '', '문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.'],
  ])('tells what %i %s means', async (status, code, text) => {
    server({ '/auth/signup': failure(status, code) });
    const app = renderApp('/signup');
    await fillSignup(app, { ad: true });
    expect(await alert()).toBe(text);
    expect(field(/이메일/)).toHaveValue(EMAIL);
    const box = screen.getByRole('checkbox', { name: /광고성/ });
    if (code === 'OLD_CONSENT_TEXT') expect(box).not.toBeChecked();
    else expect(box).toBeChecked();
  });

  it('shows only a notice when the sign-up is closed', async () => {
    server({ '/auth/signup': failure(503, 'SIGNUP_CLOSED') });
    const app = renderApp('/signup');
    await fillSignup(app);
    expect(
      await screen.findByRole('heading', { name: '지금은 가입할 수 없어요' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('이메일')).toBeNull();
  });

  it.each([
    [422, 'WRONG_CODE', { triesLeft: 4 }, '코드가 맞지 않아요. 4번 더 입력할 수 있어요.'],
    [410, 'CODE_EXPIRED', {}, '이 코드는 더 쓸 수 없어요. 새 코드를 받아 주세요.'],
    [409, 'EMAIL_TAKEN', {}, '이미 가입한 이메일이에요. 로그인해 주세요.'],
  ])('tells what %i %s means for a code', async (status, code, more, text) => {
    server({ '/signup/verify': failure(status, code, more) });
    const app = renderApp('/signup');
    await fillSignup(app);
    await app.user.type(await screen.findByLabelText('코드 6자리'), '111111');
    await press(app, '가입하기');
    expect(await alert()).toBe(text);
    expect(field(/코드 6자리/)).toHaveAccessibleDescription(text);
  });

  it('starts over when no new code can be had', async () => {
    server({ '/signup/resend': failure(410, 'CODE_EXPIRED') });
    const app = renderApp('/signup');
    await fillSignup(app);
    await screen.findByRole('heading', { name: '코드 입력하기' });
    await press(app, '코드 다시 받기');
    expect(await screen.findByRole('heading', { name: '가입하기' })).toBeInTheDocument();
    expect(await alert()).toBe('이 코드는 더 쓸 수 없어요. 새 코드를 받아 주세요.');
    expect(readCode()).toBeNull();
  });
});

describe('the login', () => {
  it.each([
    [401, 'WRONG_LOGIN', {}, '이메일이나 비밀번호가 맞지 않아요.'],
    [
      403,
      'EMAIL_NOT_VERIFIED',
      {},
      "먼저 이메일을 확인해야 해요. '비밀번호 재설정' 에서 코드를 받아 주세요.",
    ],
    [
      429,
      'TOO_MANY_ATTEMPTS',
      { retryAfter: 90 },
      '여러 번 시도해서 잠시 막혔어요. 2분 뒤에 다시 시도해 주세요.',
    ],
    [
      429,
      'TOO_MANY_ATTEMPTS',
      { retryAfter: 7000 },
      '여러 번 시도해서 잠시 막혔어요. 2시간 뒤에 다시 시도해 주세요.',
    ],
    [401, 'UNAUTHORIZED', {}, '로그인이 풀렸어요. 일정은 이 기기에 그대로 있어요.'],
  ])('tells what %i %s means', async (status, code, more, text) => {
    server({ '/auth/login': failure(status, code, more) });
    const app = renderApp('/login');
    await logInAs(app);
    expect(await alert()).toBe(text);
    expect(field(/이메일/)).toHaveValue(EMAIL);
  });

  it('tells that there is no answer', async () => {
    server();
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    const app = renderApp('/login');
    await logInAs(app);
    expect(await alert()).toBe('인터넷에 연결할 수 없어요. 연결을 확인하고 다시 시도해 주세요.');
  });

  it('tells that the browser blocks the storage', async () => {
    server({ '/auth/login': () => account, '/auth/logout': () => ({}) });
    const app = renderApp('/login');
    await screen.findByLabelText('이메일');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    await logInAs(app);
    expect(await alert()).toBe('브라우저가 저장을 막고 있어 로그인할 수 없어요.');
  });

  it('sends once when pressed twice', async () => {
    const requests = server({ '/auth/login': () => account });
    const app = renderApp('/login');
    await app.user.type(await screen.findByLabelText('이메일'), EMAIL);
    await app.user.type(field(/^비밀번호/), PASSWORD);
    await app.user.dblClick(screen.getByRole('button', { name: '로그인' }));
    await waitFor(() => {
      expect(readAccount()?.isLoggedIn).toBe(true);
    });
    expect(requests.filter((path) => path === '/v1/auth/login')).toHaveLength(1);
  });

  it('runs what was to follow it after its screens have left', async () => {
    server({ '/auth/login': () => account });
    const app = renderApp('/cities');
    await screen.findByRole('link', { name: '로그인' });
    const after = vi.fn(() => app.url());
    login.open(after);
    await logInAs(app);
    await waitFor(() => {
      expect(after).toHaveReturnedWith('/cities');
    });
  });
});

describe('a new password', () => {
  it('takes the code and the password on one screen', async () => {
    server({
      '/password-reset': failure(422, 'WRONG_CODE', { triesLeft: 1 }),
    });
    const app = renderApp('/password');
    await app.user.type(await screen.findByLabelText('이메일'), EMAIL);
    await press(app, '메일로 코드 받기');
    const heading = await screen.findByRole('heading', { name: '새 비밀번호 정하기' });
    const page = within(heading.parentElement ?? document.body);
    await app.user.type(page.getByLabelText('코드 6자리'), '111111');
    await app.user.type(page.getByLabelText(/새 비밀번호/), PASSWORD);
    await press(app, '비밀번호 바꾸기');
    expect(await alert()).toBe('코드가 맞지 않아요. 1번 더 입력할 수 있어요.');
  });

  it('tells that no mail can be sent', async () => {
    server({ '/auth/password-code': failure(503, 'MAIL_CLOSED') });
    const app = renderApp('/password');
    await app.user.type(await screen.findByLabelText('이메일'), EMAIL);
    await press(app, '메일로 코드 받기');
    expect(await alert()).toBe(
      '지금은 메일을 보낼 수 없어요. sosincomp@gmail.com 으로 알려 주세요.',
    );
  });
});
