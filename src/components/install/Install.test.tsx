import { act, cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeTrip } from '../../lib/trip/link';
import { currentTrip, getTrips } from '../../lib/trip/store';
import { mockApi } from '../../test/api';
import { city, keepTrips, picked, picks, stop } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { hideToast } from '../toast';
import { dateTrip } from '../tripActions';
import { login } from './login';
import { forgetPrompt } from './offer';
import { installWay } from './way';

const UA = {
  android:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
  desktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
  ios27: apple('iPhone', 'Version/27.0 Mobile/15E148 Safari/604.1'),
  ios26: apple('iPhone', 'Version/26.0 Mobile/15E148 Safari/604.1'),
  ios18: apple('iPhone', 'Version/18.5 Mobile/15E148 Safari/604.1'),
  iosChrome: apple('iPhone', 'CriOS/140.0 Mobile/15E148 Safari/604.1'),
  iosFirefox: apple('iPhone', 'FxiOS/140.0 Mobile/15E148 Version/26.0 Safari/605.1'),
  iosPage: apple('iPhone', 'Mobile/15E148'),
  iPad: apple('iPad', 'Version/27.0 Mobile/15E148 Safari/604.1'),
  kakaoIphone: apple('iPhone', 'Mobile/15E148 KAKAOTALK 25.1.0'),
  kakaoAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S928N; wv) Chrome/140.0 Mobile Safari/537.36 KAKAOTALK 25.1.0',
  naver: apple('iPhone', 'Mobile/15E148 NAVER(inapp; search; 2000; 12.0.0)'),
  instagram:
    'Mozilla/5.0 (Linux; Android 14; wv) Chrome/140.0 Mobile Safari/537.36 Instagram 390.0',
};
function apple(device: string, rest: string) {
  return `Mozilla/5.0 (${device}; CPU ${device === 'iPad' ? '' : 'iPhone '}OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`;
}

const browser = (ua: keyof typeof UA) =>
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(UA[ua]);
const withLogin = (isSignedIn = false) => {
  vi.spyOn(login, 'isAvailable').mockReturnValue(true);
  vi.spyOn(login, 'useIsSignedIn').mockImplementation(() => isSignedIn);
};
const withoutLogin = () => vi.spyOn(login, 'isAvailable').mockReturnValue(false);
const media = (query: string, standalone = false) => ({
  // The pictures are there at once, at their results.
  matches: query.includes('reduced-motion') || (standalone && query.includes('standalone')),
  addEventListener: () => undefined,
});
/** The browser says that it can install. */
function offer(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const prompt = vi.fn(() => Promise.resolve({ outcome }));
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  act(() => {
    window.dispatchEvent(event);
  });
  return { prompt, event };
}

const API = {
  '/cities': () => [city('가상시', '일본', ['top'])],
  '/picks': () => picks([picked(1, '탑'), picked(2, '공원')]),
  '/routes': () => ({ routes: [], hasMore: false, total: 0 }),
};
const scene = () => screen.findByRole('dialog', { name: '설치 안내' });
const noScene = () => {
  expect(screen.queryByRole('dialog', { name: '설치 안내' })).not.toBeInTheDocument();
};
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)));
const button = (name: string) => screen.getByRole('button', { name });
const title = async () => within(await scene()).getByRole('heading', { level: 2 }).textContent;

type User = ReturnType<typeof renderApp>['user'];
/** Through the three scenes of the guide, with the button after the last one */
async function throughGuide(user: User, last = '도시 고르러 가기') {
  await screen.findByRole('dialog', { name: '오로라 이용 안내' });
  await user.click(button('다음'));
  await user.click(button('다음'));
  await user.click(button(last));
}
const first = (url = '/') => renderApp(url, { isFirstVisit: true });

beforeEach(() => {
  mockApi(API);
  vi.stubGlobal('matchMedia', (query: string) => media(query));
});
afterEach(() => {
  forgetPrompt();
  hideToast();
});

describe('how a browser can install', () => {
  it.each([
    ['android', { kind: 'android' }],
    ['desktop', { kind: 'desktop' }],
    ['kakaoAndroid', { kind: 'kakao-android' }],
    ['instagram', { kind: 'in-app' }],
  ] as const)('%s, whether or not there is a login', (ua, way) => {
    browser(ua);
    expect(installWay(true)).toEqual(way);
    withLogin();
    expect(installWay(true)).toEqual(way);
  });

  it.each([
    ['ios27', { kind: 'iphone', from: 'menu' }],
    ['ios26', { kind: 'iphone', from: 'dots' }],
    ['ios18', { kind: 'iphone', from: 'share-bottom' }],
    ['iosChrome', { kind: 'iphone', from: 'share-top' }],
    ['iPad', { kind: 'iphone', from: 'share-top' }],
    ['kakaoIphone', { kind: 'kakao-iphone' }],
    ['naver', { kind: 'in-app' }],
    ['iosFirefox', null],
    ['iosPage', null],
  ] as const)('%s: nothing until there is a login', (ua, way) => {
    browser(ua);
    withoutLogin();
    expect(installWay(false)).toBeNull();
    withLogin();
    expect(installWay(false)).toEqual(way);
  });

  it('knows an iPad that says it is a Mac', () => {
    withLogin();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/27.0 Safari/605.1.15',
    );
    expect(installWay(false)).toBeNull(); // A Mac with Safari
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    expect(installWay(false)).toEqual({ kind: 'iphone', from: 'share-top' });
    Reflect.deleteProperty(navigator, 'maxTouchPoints');
  });

  it('has nothing for a browser that cannot, and for the installed app', () => {
    browser('firefox');
    expect(installWay(false)).toBeNull();
    withLogin();
    for (const ua of ['ios27', 'android', 'kakaoAndroid'] as const) {
      browser(ua);
      vi.stubGlobal('matchMedia', (query: string) => media(query, true));
      expect(installWay(true)).toBeNull();
    }
  });
});

it('comes after the last scene of the guide, once', async () => {
  browser('android');
  const { user } = first();
  const { event } = offer();
  expect(event.defaultPrevented).toBe(true);
  await throughGuide(user);
  expect(await title()).toBe('앱으로 설치하면 홈 화면에서 바로 열려요');
  await user.click(button('나중에'));
  noScene();
  expect(screen.getByRole('heading', { name: '어디로 가세요?' })).toHaveFocus();
  cleanup();
  first();
  await settle();
  noScene();
});

it('keeps the focus inside and ends with Escape', async () => {
  browser('android');
  const { user } = first();
  offer();
  await throughGuide(user);
  const dialog = await scene();
  expect(dialog).toHaveFocus();
  await user.tab({ shift: true });
  expect(button('설치하기')).toHaveFocus();
  await user.tab();
  expect(button('나중에')).toHaveFocus();
  act(() => {
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  });
  noScene();
});

it('does not come after a guide that was skipped', async () => {
  browser('android');
  const { user } = first();
  offer();
  await screen.findByRole('dialog', { name: '오로라 이용 안내' });
  await user.click(button('건너뛰기'));
  await settle();
  noScene();
});

it.each([
  ['android', 'accepted', '홈 화면에 오로라를 추가했어요'],
  ['desktop', 'accepted', '오로라를 설치했어요'],
  ['desktop', 'dismissed', null],
] as const)('opens the window of the browser on %s, which is %s', async (ua, outcome, told) => {
  browser(ua);
  const { user } = first();
  const { prompt } = offer(outcome);
  await throughGuide(user);
  await scene();
  await user.click(button('설치하기'));
  expect(prompt).toHaveBeenCalledOnce();
  noScene();
  if (told) expect(await screen.findByText(told)).toBeVisible();
  else expect(screen.queryByText(/설치했어요|추가했어요/)).not.toBeInTheDocument();
});

it('comes last for whoever comes by a shared link too', async () => {
  browser('android');
  const link = encodeTrip({ days: [[stop(1, '탑'), stop(2, '공원')]], notes: {}, date: '' }, false);
  const { user } = first('code' in link ? `/city/${link.city}/shared#${link.code}` : '');
  offer();
  expect(await screen.findByRole('dialog', { name: '오로라 이용 안내' })).toHaveTextContent(
    '공유받은 일정을 가져와 보세요',
  );
  await throughGuide(user, '공유받은 일정 보기');
  expect(await title()).toBe('앱으로 설치하면 홈 화면에서 바로 열려요');
});

const trip = { days: [[stop(1, '탑')]] };
const question = () => screen.queryByRole('dialog', { name: '여행 중에도 바로 열어 보세요' });
const giveDates = () => {
  act(() => {
    dateTrip(currentTrip(getTrips()), '2027-01-16', 2);
  });
};

it('asks after the first dates where Chrome was not ready after the guide, once', async () => {
  browser('android');
  const { user } = first();
  await throughGuide(user);
  await settle();
  noScene();
  cleanup();

  keepTrips(trip);
  renderApp('/city/가상시/my-route');
  await screen.findByRole('heading', { level: 1 });
  const { prompt } = offer();
  expect(question()).not.toBeInTheDocument(); // No dates yet
  giveDates();
  expect(question()).toHaveTextContent('앱으로 설치하면 인터넷이 안 돼도 이 일정을 볼 수 있어요.');
  await user.click(button('설치하기'));
  expect(prompt).toHaveBeenCalledOnce();
  expect(question()).not.toBeInTheDocument();
  cleanup();

  renderApp('/city/가상시/my-route');
  offer();
  await settle();
  expect(question()).not.toBeInTheDocument();
});

it.each(['나중에', null])(
  'does not ask again after %s or for whom the scene showed',
  async (name) => {
    browser('android');
    if (name) localStorage.setItem('aurora-install', 'after-dates');
    else {
      const { user } = first();
      offer();
      await throughGuide(user);
      await user.click(button('나중에'));
      cleanup();
    }
    keepTrips(trip);
    const { user } = renderApp('/city/가상시/my-route');
    await screen.findByRole('heading', { level: 1 });
    offer();
    giveDates();
    if (name) await user.click(button(name));
    expect(question()).not.toBeInTheDocument();
    expect(localStorage.getItem('aurora-install')).toBe('done');
  },
);

/** The list of all trips, one step from the page of the trip */
async function tripList(user: User) {
  await user.click(await screen.findByRole('button', { name: '일정 목록' }));
  await screen.findByRole('heading', { name: '일정 목록' });
}
const row = () => screen.queryByRole('button', { name: /앱으로 설치하기|홈 화면에 추가하기/ });
const openList = async () => {
  keepTrips(trip);
  const app = renderApp('/city/가상시/my-route');
  await tripList(app.user);
  return app;
};

it('has its way back at the end of the trip list, while it can install', async () => {
  browser('android');
  const { user } = await openList();
  expect(row()).not.toBeInTheDocument();
  offer();
  await user.click(button('앱으로 설치하기'));
  await scene();
  await user.click(button('나중에'));
  expect(row()).toBeInTheDocument();
  act(() => {
    window.dispatchEvent(new Event('appinstalled'));
  });
  expect(row()).not.toBeInTheDocument();
});

describe('an iPhone while the switch is off', () => {
  it.each(['ios27', 'iPad', 'iosChrome', 'kakaoIphone', 'naver'] as const)(
    'has no scene and no entry on %s',
    async (ua) => {
      browser(ua);
      withoutLogin();
      const { user } = first();
      await throughGuide(user);
      await settle();
      noScene();
      cleanup();
      await openList();
      expect(row()).not.toBeInTheDocument();
      // It can still come once there is a login.
      expect(localStorage.getItem('aurora-install')).toBeNull();
    },
  );
});

describe('an iPhone with a login', () => {
  it('leads whoever is signed out to log in first, and then shows the steps', async () => {
    browser('ios27');
    withLogin();
    let signedIn: () => void = () => undefined;
    const open = vi.spyOn(login, 'open').mockImplementation((then) => {
      signedIn = then;
    });
    const { user } = first();
    await throughGuide(user);
    expect(await title()).toBe('홈 화면에 추가하면 앱처럼 열려요');
    expect(await scene()).toHaveTextContent(
      '먼저 로그인해 두면 앱에서도 같은 일정을 볼 수 있어요.',
    );
    expect(screen.queryByRole('button', { name: '순서 다시 보기' })).not.toBeInTheDocument();
    await user.click(button('로그인하고 추가하기'));
    expect(open).toHaveBeenCalledOnce();
    noScene();
    withLogin(true);
    act(() => {
      signedIn();
    });
    expect(await scene()).not.toHaveTextContent('로그인');
    expect(button('순서 다시 보기')).toBeInTheDocument();
  });

  it('shows whoever is signed in only the steps', async () => {
    browser('ios27');
    withLogin(true);
    const { user } = await openList();
    await user.click(button('홈 화면에 추가하기'));
    const dialog = await scene();
    expect(dialog).not.toHaveTextContent('로그인');
    expect(dialog).toHaveTextContent('1번, 주소창 왼쪽 버튼 누르기.');
    expect(dialog).toHaveTextContent('공유 버튼이 이미 보이면 2번부터 하세요.');
    expect(dialog).toHaveTextContent('이 순서대로 해 보세요');
    await user.click(button('순서 다시 보기'));
    expect(dialog).toHaveTextContent('이 순서대로 해 보세요');
  });

  it.each([
    ['ios26', '1번, 주소창 오른쪽 ··· 버튼 누르기.'],
    ['iosChrome', "1번, '공유' 누르기."],
    ['iPad', "1번, '공유' 누르기."],
  ] as const)('starts where the button is on %s', async (ua, step) => {
    browser(ua);
    withLogin(true);
    const { user } = await openList();
    await user.click(button('홈 화면에 추가하기'));
    expect(await scene()).toHaveTextContent(step);
  });

  it('plays the steps one after the other', async () => {
    browser('ios27');
    withLogin(true);
    const { user } = await openList();
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await user.click(button('홈 화면에 추가하기'));
    const dialog = await scene();
    const shown = () =>
      [...dialog.querySelectorAll('[class*="_caption_"][class*="_on_"]')].map((e) => e.textContent);
    /** One timer leads to the next one only after the picture was drawn. */
    const pass = async (ms: number) => {
      for (let at = 0; at < ms; at += 50) await act(() => vi.advanceTimersByTimeAsync(50));
    };
    await pass(100);
    expect(shown()).toEqual(['1주소창 왼쪽의 버튼을 눌러요']);
    // Something else in the page changes: the picture goes on, and does not start again.
    offer();
    await pass(3000);
    expect(shown()).toEqual(["2'공유'를 눌러요"]);
  });
});

describe('inside of another app', () => {
  it.each([
    ['kakaoAndroid', '다른 브라우저로 열어 보세요', false],
    ['instagram', 'Safari나 Chrome에서 열어 보세요', false],
    ['kakaoIphone', 'Safari에서 열어 보세요', true],
    ['naver', 'Safari나 Chrome에서 열어 보세요', true],
  ] as const)('copies the address on %s', async (ua, heading, needsLogin) => {
    browser(ua);
    if (needsLogin) withLogin();
    const { user } = first();
    await throughGuide(user);
    expect(await title()).toBe(heading);
    expect(await scene()).not.toHaveTextContent('로그인');
    await user.click(button('주소 복사하기'));
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/`);
    expect(await screen.findByText('주소를 복사했어요')).toBeInTheDocument();
  });

  it('copies the whole address of a shared trip, which is in it', async () => {
    browser('kakaoAndroid');
    const { user } = first();
    await throughGuide(user);
    await scene();
    window.history.replaceState(null, '', '/city/x/shared#code');
    await user.click(button('주소 복사하기'));
    expect(await navigator.clipboard.readText()).toBe(
      `${window.location.origin}/city/x/shared#code`,
    );
    window.history.replaceState(null, '', '/');
  });

  it('shows the address to copy by hand when the browser does not copy', async () => {
    browser('kakaoAndroid');
    const { user } = await openList();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('no'));
    await user.click(button('홈 화면에 추가하기'));
    await scene();
    await user.click(button('주소 복사하기'));
    expect(await screen.findByRole('textbox', { name: '복사할 주소' })).toHaveValue(
      `${window.location.origin}/`,
    );
  });
});
