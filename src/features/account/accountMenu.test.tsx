import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '../../components/install/login';
import { hideToast, showNews, showToast } from '../../components/toast';
import { enter } from '../../lib/session';
import { endLogin, readAccountTrips, takeLoginEnd } from '../../lib/trip/slots';
import { readAccount, saveDevice, writeAccount } from '../../lib/trip/storage';
import { EMPTY_TRIP } from '../../lib/trip/types';
import { getTrips, updateTrip } from '../../lib/trip/store';
import { startSync, syncNow } from '../../lib/trip/sync';
import { mockApi } from '../../test/api';
import { keepTrips, stop } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const EMAIL = 'mina@example.com';
const PASSWORD = 'long enough';
const AGREED = '2026-12-31T03:00:00Z';
const WORDING = '[선택] 광고성 정보 수신 동의: 받을게요.\n언제든 철회할 수 있어요.';

type Answers = Parameters<typeof mockApi>[0];

const failure =
  (status: number, error_code = '') =>
  () =>
    Response.json({ error_code, message: 'never shown' }, { status });
const offline = () => {
  throw new TypeError('Failed to fetch');
};
const done = () => new Response(null, { status: 204 });

/** A new one for each test: what the exchange knows belongs to one account. */
let accountId = 0;
const me = (more: object = {}) => ({
  accountId,
  email: EMAIL,
  emailVerified: true,
  adConsent: false,
  adConsentChangedAt: null,
  ...more,
});

/** What a test changes while the app is open */
let answers: Answers = {};
let requests: string[] = [];
/** The trips of the server: what was saved is in its list afterwards. */
let stored: { id: string; rev: number; doc: unknown }[] = [];
function save(_url: URL, body?: unknown) {
  stored = [{ id: 't1', rev: 1, doc: (body as { doc: unknown }).doc }];
  return { rev: 1 };
}
function server(more: Answers = {}) {
  stored = [];
  answers = {
    '/v1/me': () => me(),
    '/v1/trips': () => ({ trips: stored }),
    '/trips/t1': save,
    '/v1/ad-consent': () => ({ version: 3, text: WORDING }),
    '/auth/logout': done,
    ...more,
  };
  const paths = Object.keys({ ...answers, '/me/ad-consent': done, '/me/password': done });
  // Looked up at each request, so that a test can change an answer.
  requests = mockApi(
    Object.fromEntries(
      paths.map((path) => [path, (url: URL, body?: unknown) => answers[path]?.(url, body)]),
    ),
  );
}

/** Logged in with one trip of the device, which the account does not have yet */
async function logIn(more: Answers = {}) {
  keepTrips({ days: [[stop(1, '성')]] });
  server(more);
  await enter(() => Promise.resolve(me()));
}

/** The same with the trip on the server */
async function openMenu(more: Answers = {}, { isSent = true } = {}) {
  await logIn(more);
  if (isSent) await act(() => syncNow());
  const app = renderApp('/cities');
  await app.user.click(await screen.findByRole('button', { name: /^내 계정/ }));
  return app;
}

type App = Awaited<ReturnType<typeof openMenu>>;
const press = (app: App, name: string | RegExp) =>
  app.user.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
const dialog = () => screen.queryByRole('dialog');
const shows = (text: string | RegExp) => screen.findByText(text);
const account = () => readAccount()?.accountId;
/** Of the window: the page behind it has its own, as its API is not made up. */
const alert = () => within(screen.getByRole('dialog')).findByRole('alert');

beforeEach(() => {
  accountId += 1;
  localStorage.clear();
  window.dispatchEvent(new StorageEvent('storage'));
  hideToast();
  vi.spyOn(login, 'isAvailable').mockReturnValue(true);
});

describe('the menu', () => {
  it('leads to the trips that are only on this device', async () => {
    const app = await openMenu();
    act(() => {
      saveDevice({ trips: [{ ...EMPTY_TRIP, id: 'p', name: '파리' }], currentId: 'p' });
      window.dispatchEvent(new StorageEvent('storage'));
    });
    await press(app, '이 기기에만 있는 일정1개');
    await press(app, '1개 저장하기');
    expect(getTrips().trips.map(({ name }) => name)).toContain('파리');
  });

  it('has the address, the status and four rows', async () => {
    await openMenu();
    const menu = screen.getByRole('dialog');
    expect(await within(menu).findByRole('heading', { name: EMAIL })).toBeInTheDocument();
    expect(within(menu).getByText('일정을 모두 저장했어요')).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /광고성 정보 수신/ })).toHaveTextContent(
      '동의 안 함',
    );
    for (const name of ['비밀번호 바꾸기', '로그아웃', '계정 삭제', '닫기']) {
      expect(within(menu).getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('is not there while the switch is off', async () => {
    await logIn();
    vi.spyOn(login, 'isAvailable').mockReturnValue(false);
    renderApp('/cities');
    await screen.findByRole('button', { name: /밤 화면/ });
    expect(screen.queryByRole('button', { name: /^내 계정/ })).toBeNull();
  });

  it('does without the address when the server does not answer', async () => {
    await openMenu({ '/v1/me': failure(500) }, { isSent: false });
    expect(screen.getByRole('heading', { name: '내 계정' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '광고성 정보 수신' })).toBeInTheDocument();
  });

  it('says that the login has ended, and leads to it', async () => {
    const app = await openMenu();
    await shows(EMAIL);
    act(() => {
      endLogin(accountId);
    });
    expect(await shows(/로그인이 풀렸어요/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '로그아웃' })).toBeNull();
    await app.user.click(within(screen.getByRole('dialog')).getByRole('link', { name: '로그인' }));
    await waitFor(() => {
      expect(app.url()).toBe('/login');
    });
  });

  it('ends the login when the server does not know it', async () => {
    await openMenu({ '/v1/me': failure(401, 'UNAUTHORIZED') }, { isSent: false });
    expect(await shows(/로그인이 풀렸어요/)).toBeInTheDocument();
    expect(readAccount()?.isLoggedIn).toBe(false);
  });
});

describe('the notice that the login has ended', () => {
  const TEXT =
    '로그인이 풀렸어요. 일정은 이 기기에 저장해 두고, 다시 로그인하면 계정에도 저장해요.';
  /** The one in the toast: the row under the list of trips says the same. */
  const notice = () =>
    screen.queryAllByRole('status').find((status) => status.textContent.includes(TEXT));
  const told = () =>
    waitFor(() => {
      const shown = notice();
      if (!shown) throw new Error('No notice');
      return shown;
    });
  const later = () => act(() => new Promise((done) => setTimeout(done, 700)));

  /** A change that the server answers with 401 */
  async function expire(isKept = true) {
    await logIn();
    await act(() => syncNow());
    const app = renderApp('/cities');
    await screen.findByRole('button', { name: '내 계정' });
    answers['/v1/me'] = failure(401, 'UNAUTHORIZED');
    if (!isKept) {
      const setItem: unknown = Reflect.get(Storage.prototype, 'setItem');
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
        this: Storage,
        key: string,
        value: string,
      ) {
        if (key.startsWith('aurora-account-trips:')) throw new Error('full');
        Reflect.apply(setItem as () => void, this, [key, value]);
      });
      act(() => {
        updateTrip({ name: '부산' });
      });
    }
    await act(() => syncNow());
    return app;
  }

  it('comes once, and leads to the login', async () => {
    const app = await expire();
    const shown = await told();
    await app.user.click(within(shown).getByRole('button', { name: '로그인' }));
    await waitFor(() => {
      expect(app.url()).toBe('/login');
    });
    expect(notice()).toBeUndefined();
    act(() => {
      app.back();
    });
    await act(() => syncNow());
    await later();
    expect(notice()).toBeUndefined();
  });

  it('does not come back after it was pressed away, also not for another 401', async () => {
    const app = await expire();
    await app.user.click(within(await told()).getByRole('button', { name: '확인' }));
    act(() => {
      endLogin(accountId);
    });
    await later();
    expect(notice()).toBeUndefined();
    expect(readAccount()).toEqual({ accountId, isLoggedIn: false });
  });

  it('keeps what was not sent yet on the device', async () => {
    await logIn();
    await act(() => syncNow());
    answers['/v1/me'] = failure(401, 'UNAUTHORIZED');
    act(() => {
      updateTrip({ name: '부산' });
    });
    await act(() => syncNow());
    expect(readAccount()?.isLoggedIn).toBe(false);
    expect(readAccountTrips(accountId)?.trips.map(({ name }) => name)).toContain('부산');
    expect(requests).not.toContain('PUT /v1/trips/t1');
  });

  it('waits until what was said before is gone', async () => {
    await logIn();
    renderApp('/cities');
    await screen.findByRole('button', { name: '내 계정' });
    act(() => {
      showToast('일정에 담았어요');
      endLogin(accountId);
    });
    await later();
    expect(notice()).toBeUndefined();
    act(() => {
      hideToast();
    });
    expect(await told()).toBeInTheDocument();
  });

  it('is left to the tab that is looked at, and said in one of them only', async () => {
    await logIn();
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderApp('/cities');
    await screen.findByRole('button', { name: '내 계정' });
    act(() => {
      endLogin(accountId);
    });
    await later();
    expect(notice()).toBeUndefined();
    // The other tab says it.
    act(() => {
      takeLoginEnd();
    });
    hidden.mockReturnValue('visible');
    await later();
    expect(notice()).toBeUndefined();
  });

  it('comes in a tab that hears of the end from another one', async () => {
    await logIn();
    renderApp('/cities');
    await screen.findByRole('button', { name: '내 계정' });
    act(() => {
      writeAccount({ accountId, isLoggedIn: false, isUntold: true });
      window.dispatchEvent(new StorageEvent('storage', { key: 'aurora-account' }));
    });
    expect(await told()).toBeInTheDocument();
    expect(readAccount()).toEqual({ accountId, isLoggedIn: false });
  });

  it('is not said again after the menu has said it', async () => {
    const app = await openMenu();
    await shows(EMAIL);
    act(() => {
      endLogin(accountId);
    });
    await press(app, '닫기');
    await later();
    expect(notice()).toBeUndefined();
  });

  it.each(['로그아웃', '계정 삭제'])('does not come after %s', async (name) => {
    const app = await openMenu();
    await press(app, name);
    if (name === '계정 삭제') {
      // The same path as the question who is logged in: told apart by what is sent.
      answers['/v1/me'] = (_url, body) => (body ? done() : me());
      await app.user.type(screen.getByLabelText('비밀번호'), PASSWORD);
    }
    await press(app, name);
    await waitFor(() => {
      expect(account()).toBeUndefined();
    });
    await later();
    expect(notice()).toBeUndefined();
  });

  it('is under the list of trips after a reload, without a second notice', async () => {
    await logIn();
    act(() => {
      endLogin(accountId);
      takeLoginEnd();
    });
    const app = renderApp('/city/seoul/my-route');
    await app.user.click(await screen.findByRole('button', { name: '일정 목록' }));
    expect(await shows(TEXT)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '로그인' })).not.toHaveLength(0);
    await later();
    expect(notice()).toBeUndefined();
  });

  it('does not say that all is on this device when the browser could not keep it', async () => {
    await expire(false);
    expect(await shows(/이 기기의 저장 공간이 모자라 방금 바꾼 내용은/)).toBeInTheDocument();
  });
});

describe('the status of the save', () => {
  it.each([
    ['offline', offline, '인터넷에 연결되지 않아 일정을 아직 계정에 저장하지 못했어요.'],
    ['failed', failure(500), '계정에 아직 저장하지 못한 일정이 있어요.'],
    ['too large', failure(413, 'TOO_LARGE'), /일정 1개는 내용이 너무 많아/],
    ['too many', failure(422, 'TOO_MANY_TRIPS'), /개수를 넘어서 일정 1개는/],
    ['too large together', failure(422, 'TRIPS_TOO_LARGE'), /저장 공간이 모자라 일정 1개는/],
    ['an old version', failure(409, 'OLD_TRIP_VERSION'), /앱이 새로워졌어요/],
  ])('%s: says so, with a dot in the header', async (_name, answer, text) => {
    await openMenu({ '/trips/t1': answer });
    expect(await shows(text)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '내 계정, 저장하지 못한 일정이 있어요', hidden: true }),
    ).toBeInTheDocument();
  });

  it('tries again when asked', async () => {
    const app = await openMenu({ '/trips/t1': offline });
    answers['/trips/t1'] = save;
    await press(app, '다시 시도');
    expect(await shows('일정을 모두 저장했어요')).toBeInTheDocument();
  });

  it('says that it is at it', async () => {
    await openMenu();
    const end = startSync();
    act(() => {
      updateTrip({ name: '새 이름' });
    });
    expect(await shows('일정을 계정에 저장하고 있어요')).toBeInTheDocument();
    end();
  });
});

describe('advertising mail', () => {
  const answer = (adConsent: boolean) => () => me({ adConsent, adConsentChangedAt: AGREED });

  it('is agreed with the version of the shown text', async () => {
    let sent: unknown;
    const app = await openMenu({
      '/me/ad-consent': (_url, body) => {
        sent = body;
        return answer(true)();
      },
    });
    await press(app, /광고성 정보 수신/);
    expect(await shows('언제든 철회할 수 있어요.')).toBeInTheDocument();
    await press(app, '동의하기');
    expect(
      await shows('2026년 12월 31일에 광고성 정보 수신에 동의했어요. 메일로도 알려 드려요.'),
    ).toBeInTheDocument();
    expect(sent).toEqual({ agreed: true, version: 3 });
    expect(dialog()).toBeNull();
  });

  it('is withdrawn', async () => {
    const app = await openMenu({ '/v1/me': answer(true), '/me/ad-consent': answer(false) });
    await press(app, /광고성 정보 수신/);
    expect(await shows(/2026년 12월 31일에 동의했어요. 철회하면/)).toBeInTheDocument();
    await press(app, '동의 철회하기');
    expect(await shows(/광고성 정보 수신 동의를 철회했어요/)).toBeInTheDocument();
  });

  it.each([
    ['agreeing', () => me(), '동의하기'],
    ['withdrawing', answer(true), '동의 철회하기'],
  ])('stays open when %s fails', async (_name, account, button) => {
    const app = await openMenu({ '/v1/me': account, '/me/ad-consent': failure(500) });
    await press(app, /광고성 정보 수신/);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: button })).toBeEnabled();
    });
    await press(app, button);
    expect(await alert()).toHaveTextContent('문제가 생겼어요.');
  });

  it('shows the new text when the old one is refused', async () => {
    const app = await openMenu({ '/me/ad-consent': failure(409, 'OLD_CONSENT_TEXT') });
    await press(app, /광고성 정보 수신/);
    await shows('언제든 철회할 수 있어요.');
    answers['/v1/ad-consent'] = () => ({ version: 4, text: '새 문구\n새 설명' });
    await press(app, '동의하기');
    expect(await shows('새 문구')).toBeInTheDocument();
    expect(await alert()).toHaveTextContent('동의 문구가 바뀌었어요.');
  });

  it('can be asked for again when the text does not come', async () => {
    const app = await openMenu({ '/v1/ad-consent': offline });
    await press(app, /광고성 정보 수신/);
    expect(await alert()).toHaveTextContent('인터넷에 연결할 수 없어요.');
    answers['/v1/ad-consent'] = () => ({ version: 3, text: WORDING });
    await press(app, '다시 시도');
    expect(await shows('언제든 철회할 수 있어요.')).toBeInTheDocument();
  });
});

describe('a new password', () => {
  async function change(app: App, old = PASSWORD, next = 'another one') {
    await press(app, '비밀번호 바꾸기');
    if (old) await app.user.type(screen.getByLabelText('지금 비밀번호'), old);
    await app.user.type(screen.getByLabelText(/^새 비밀번호/), next);
    await press(app, '비밀번호 바꾸기');
  }

  it('is sent with the old one', async () => {
    let sent: unknown;
    const app = await openMenu({
      '/me/password': (_url, body) => {
        sent = body;
        return done();
      },
    });
    await change(app);
    expect(await shows('비밀번호를 바꿨어요')).toBeInTheDocument();
    expect(sent).toEqual({ password: PASSWORD, newPassword: 'another one' });
    expect(dialog()).toBeNull();
  });

  it('says which field is wrong', async () => {
    const app = await openMenu({ '/me/password': failure(403, 'WRONG_PASSWORD') });
    await change(app);
    expect(await alert()).toHaveTextContent('비밀번호가 맞지 않아요.');
    expect(screen.getByLabelText('지금 비밀번호')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^새 비밀번호/)).not.toHaveAttribute('aria-invalid');
  });

  it.each([
    ['no old one', '', 'another one', '비밀번호가 맞지 않아요.'],
    ['a short new one', PASSWORD, 'short', '비밀번호는 8자 이상으로 정해 주세요.'],
  ])('is not sent with %s', async (_name, old, next, text) => {
    const app = await openMenu();
    await change(app, old, next);
    expect(await alert()).toHaveTextContent(text);
    expect(requests).not.toContain('/v1/me/password');
  });
});

describe('logging out', () => {
  async function logOut(app: App, { keep = false } = {}) {
    await press(app, '로그아웃');
    if (keep) await app.user.click(screen.getByRole('checkbox', { name: /남기기/ }));
    await press(app, '로그아웃');
  }

  it('takes the trips out of this browser', async () => {
    const app = await openMenu();
    await logOut(app);
    expect(await shows('로그아웃했어요')).toBeInTheDocument();
    expect(account()).toBeUndefined();
    expect(getTrips().trips).toHaveLength(0);
    expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument();
    expect(dialog()).toBeNull();
  });

  it('leaves them on the device when asked', async () => {
    const app = await openMenu();
    await logOut(app, { keep: true });
    expect(await shows('로그아웃했어요')).toBeInTheDocument();
    expect(account()).toBeUndefined();
    expect(getTrips().trips).toHaveLength(1);
  });

  it('asks about what the server does not have, and leaves it here', async () => {
    const app = await openMenu({ '/trips/t1': failure(500) });
    await logOut(app);
    expect(await alert()).toHaveTextContent('아직 저장하지 못한 일정이 있어요.');
    expect(requests).not.toContain('/v1/auth/logout');
    await press(app, '남기고 로그아웃');
    expect(await shows('로그아웃했어요')).toBeInTheDocument();
    expect(getTrips().trips).toHaveLength(1);
  });

  it('saves again when asked, and then logs out', async () => {
    const app = await openMenu({ '/trips/t1': failure(500) });
    await logOut(app);
    await alert();
    answers['/trips/t1'] = save;
    await press(app, '다시 저장하기');
    expect(await shows('로그아웃했어요')).toBeInTheDocument();
    expect(getTrips().trips).toHaveLength(0);
  });

  it('is not done without a connection', async () => {
    const app = await openMenu();
    answers['/v1/trips'] = offline;
    await logOut(app);
    expect(await alert()).toHaveTextContent('인터넷에 연결할 수 없어요.');
    expect(requests).not.toContain('/v1/auth/logout');
    expect(account()).toBe(accountId);
  });

  it('keeps everything when the request fails', async () => {
    const app = await openMenu({ '/auth/logout': failure(500) });
    await logOut(app);
    expect(await alert()).toHaveTextContent('문제가 생겼어요.');
    expect(account()).toBe(accountId);
    expect(getTrips().trips).toHaveLength(1);
  });
});

describe('deleting the account', () => {
  async function erase(app: App, { keep = true } = {}) {
    await press(app, '계정 삭제');
    await app.user.type(screen.getByLabelText('비밀번호'), PASSWORD);
    const box = screen.getByRole('checkbox', { name: '이 기기에는 일정 남기기' });
    expect(box).toBeChecked();
    if (!keep) await app.user.click(box);
    await press(app, '계정 삭제');
  }
  const afterDeletion = (answer: () => unknown): Answers => ({
    // The same path as the question who is logged in: told apart by what is sent.
    '/v1/me': (_url, body) => (body ? answer() : me()),
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('keeps the trips on the device: %s', async (keep, count) => {
    const app = await openMenu(afterDeletion(done));
    await press(app, '계정 삭제');
    expect(screen.getByText(/계정과 저장한 일정 1개가 바로 지워져요/)).toBeInTheDocument();
    await press(app, '취소');
    await app.user.click(screen.getByRole('button', { name: '내 계정' }));
    await erase(app, { keep });
    expect(await shows('계정을 삭제했어요')).toBeInTheDocument();
    expect(account()).toBeUndefined();
    expect(getTrips().trips).toHaveLength(count);
  });

  it('does not ask about trips when there are none', async () => {
    server(afterDeletion(done));
    await enter(() => Promise.resolve(me()));
    const app = renderApp('/cities');
    await app.user.click(await screen.findByRole('button', { name: /^내 계정/ }));
    await press(app, '계정 삭제');
    expect(screen.getByText(/계정이 바로 지워져요/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it.each([
    ['a wrong password', failure(403, 'WRONG_PASSWORD'), '비밀번호가 맞지 않아요.'],
    ['no connection', offline, '인터넷에 연결할 수 없어요.'],
  ])('does nothing with %s', async (_name, answer, text) => {
    const app = await openMenu(afterDeletion(answer));
    await erase(app);
    expect(await alert()).toHaveTextContent(text);
    expect(account()).toBe(accountId);
    expect(getTrips().trips).toHaveLength(1);
  });
});

describe('another account', () => {
  /** As another tab writes it: the rest of this page hears of it only without an open window. */
  function changeElsewhere() {
    const value = JSON.stringify({ accountId: accountId + 1000, isLoggedIn: true });
    localStorage.setItem('aurora-account', value);
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'aurora-account' }));
    });
  }

  it.each(['비밀번호 바꾸기', '로그아웃', '계정 삭제'])(
    'closes the window "%s" and what was said',
    async (name) => {
      const app = await openMenu();
      await press(app, name);
      act(() => {
        showNews('앞 계정의 알림');
      });
      changeElsewhere();
      await waitFor(() => {
        expect(dialog()).toBeNull();
      });
      await waitFor(() => {
        expect(screen.queryByText('앞 계정의 알림')).toBeNull();
      });
    },
  );

  it('closes a window of a trip', async () => {
    await logIn();
    const app = renderApp('/city/가상시/my-route');
    await app.user.click(await screen.findByRole('button', { name: /일정, .* 등$/ }));
    expect(dialog()).not.toBeNull();
    changeElsewhere();
    await waitFor(() => {
      expect(dialog()).toBeNull();
    });
  });
});
