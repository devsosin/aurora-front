import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { buildQuestion } from '../../lib/trip/question';
import { encodeTrip } from '../../lib/trip/link';
import { mockApi } from '../../test/api';
import { city, keepTrips, picked, picks, place, stop } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import credits from '../photoCredits.json';
import { GUIDE_KEY } from './visit';
import { JIUFEN_CREDIT } from './scenes';

const API = {
  '/cities': () => [city('가상시', '일본', ['top'])],
  '/picks': () => picks([picked(1, '탑'), picked(2, '공원')]),
  '/routes': () => ({ routes: [], hasMore: false, total: 0 }),
  '/places/9001': () => place(),
};
const first = (url: string) => renderApp(url, { isFirstVisit: true });
const guide = () => screen.findByRole('dialog', { name: '오로라 이용 안내' });
const noGuide = () => {
  expect(screen.queryByRole('dialog', { name: '오로라 이용 안내' })).not.toBeInTheDocument();
};
const title = async () => within(await guide()).getByRole('heading', { level: 2 }).textContent;
/** Long enough for the guide to come, if it did */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)));
const shared = () => {
  const link = encodeTrip({ days: [[stop(1, '탑'), stop(2, '공원')]], notes: {}, date: '' }, false);
  return 'code' in link ? `/city/${link.city}/shared#${link.code}` : '';
};
const reduceMotion = (matches: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches && query.includes('reduced-motion'),
    addEventListener: () => undefined,
  }));

beforeEach(() => {
  mockApi(API);
  // The pictures are there at once, at their results.
  reduceMotion(true);
});

it('goes through its scenes and ends on the page where one chooses a city', async () => {
  const { user, url } = first('/');
  expect(await title()).toBe('도시를 검색하거나 골라 보세요');
  expect(localStorage.getItem(GUIDE_KEY)).not.toBeNull();
  await user.click(screen.getByRole('button', { name: '다음' }));
  expect(await title()).toBe('이유를 보고 일정에 담아 보세요');
  await user.click(screen.getByRole('button', { name: '다음' }));
  expect(await title()).toBe('일정을 짰다면 AI로 점검해 보세요');
  await user.click(screen.getByRole('button', { name: '도시 고르러 가기' }));
  noGuide();
  expect(url()).toBe('/');
  expect(screen.getByRole('heading', { name: '어디로 가세요?' })).toHaveFocus();
});

it('shows only once, whether it is skipped or the page is loaded again', async () => {
  const { user } = first('/');
  await guide();
  cleanup();
  first('/');
  await settle();
  noGuide();
  cleanup();

  localStorage.clear();
  first('/');
  await guide();
  await user.click(screen.getByRole('button', { name: '건너뛰기' }));
  noGuide();
});

it('ends with Escape, which the browser makes a cancel', async () => {
  first('/');
  fireEvent(await guide(), new Event('cancel', { cancelable: true }));
  noGuide();
});

it('turns with the arrow keys, a swipe and the dots, and not past its ends', async () => {
  const { user } = first('/');
  const dialog = await guide();
  const [one, two, three] = [/^도시를/, /^이유를/, /^일정을/];
  await user.keyboard('{ArrowLeft}');
  expect(await title()).toMatch(one);
  await user.keyboard('{ArrowRight}');
  expect(await title()).toMatch(two);
  fireEvent.pointerDown(dialog, { clientX: 200, clientY: 100 });
  fireEvent.pointerUp(dialog, { clientX: 90, clientY: 110 });
  expect(await title()).toMatch(three);
  await user.keyboard('{ArrowRight}');
  expect(await title()).toMatch(three);
  await user.click(screen.getByRole('button', { name: '첫 번째 장면 보기' }));
  expect(await title()).toMatch(one);
  // Up and down is no swipe.
  fireEvent.pointerDown(dialog, { clientX: 200, clientY: 300 });
  fireEvent.pointerUp(dialog, { clientX: 140, clientY: 100 });
  expect(await title()).toMatch(one);
});

it('keeps the focus inside', async () => {
  const { user } = first('/');
  expect(await guide()).toHaveFocus();
  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: '다음' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: '건너뛰기' })).toHaveFocus();
  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: '다음' })).toHaveFocus();
});

it('says to a screen reader what a scene shows', async () => {
  first('/');
  expect(await guide()).toHaveTextContent(/장면 3개 중 첫 번째\. 예시: 검색창에 '파리'를 입력하면/);
});

it('keeps the search field in sight, with the city that was found', async () => {
  first('/');
  const dialog = await guide();
  expect(dialog.querySelector('[data-spot="search"]')).toHaveTextContent(/^파리$/);
  expect(dialog.querySelectorAll('[data-spot="found"]')).toHaveLength(1);
  expect(dialog).toHaveTextContent('파리프랑스');
  expect(dialog).not.toHaveTextContent('타이베이');
});

it('plays a scene once and stops at its result', async () => {
  reduceMotion(false);
  first('/');
  const dialog = await guide();
  const field = () => dialog.querySelector('[data-spot="search"]');
  expect(field()).toHaveTextContent('도시나 나라 이름');
  await waitFor(
    () => {
      expect(field()).toHaveTextContent('파리');
    },
    { timeout: 5000 },
  );
  expect(dialog).not.toHaveTextContent('파타야');
}, 10_000);

it('shows the shared trip first to whoever comes by its link, and ends there', async () => {
  const { user, url } = first(shared());
  const start = url();
  expect(await title()).toBe('공유받은 일정을 가져와 보세요');
  await user.keyboard('{ArrowRight}');
  expect(await title()).toBe('마음에 드는 곳을 더 담아 보세요');
  await user.keyboard('{ArrowRight}');
  await user.click(screen.getByRole('button', { name: '공유받은 일정 보기' }));
  noGuide();
  expect(url()).toBe(start);
  expect(screen.getByRole('heading', { name: '공유받은 가상시 일정' })).toBeVisible();
});

it('leaves a broken link to its error', async () => {
  first(shared().slice(0, -2));
  expect(await screen.findByRole('heading', { name: '일정을 열 수 없는 링크예요' })).toBeVisible();
  await settle();
  noGuide();
  expect(localStorage.getItem(GUIDE_KEY)).toBeNull();
});

it('leaves a link with nothing left in it alone', async () => {
  mockApi({ '/cities': API['/cities'], '/picks': () => picks([]) });
  first(shared());
  expect(await screen.findByText(/없어진 장소 2곳은 뺐어요/)).toBeVisible();
  await settle();
  noGuide();
});

it.each(['/city/가상시/place/9001', '/city/가상시/routes'])(
  'waits for the start page after the link %s',
  async (link) => {
    first(link);
    await waitFor(() => {
      expect(sessionStorage.getItem('aurora-city')).toBe('가상시');
    });
    await settle();
    noGuide();
    cleanup();
    const { url } = first('/');
    await guide();
    expect(url()).toBe('/');
  },
);

it('is not for someone who opened a city or has a trip', async () => {
  first('/city/가상시');
  await waitFor(() => {
    expect(localStorage.getItem('aurora-city')).toBe('가상시');
  });
  cleanup();
  const { url } = first('/');
  await waitFor(() => {
    expect(url()).toBe('/city/가상시');
  });
  cleanup();

  localStorage.clear();
  keepTrips({ days: [[stop(3, '시장')]] });
  first(shared());
  await screen.findByRole('button', { name: '내 일정으로 가져오기' });
  await settle();
  noGuide();
  expect(localStorage.getItem(GUIDE_KEY)).toBeNull();
});

it.each(['getItem', 'setItem'] as const)('does not show when %s fails', async (method) => {
  vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new Error('blocked');
  });
  first('/');
  expect(await screen.findByRole('heading', { name: '어디로 가세요?' })).toBeVisible();
  await settle();
  noGuide();
});

/** What the guide shows in all of its scenes */
async function allScenes(url: string) {
  first(url);
  const dialog = await guide();
  const said = [0, 1, 2].map((i) => {
    fireEvent.click(within(dialog).getAllByRole('button', { name: /번째 장면/ })[i] as HTMLElement);
    return dialog.textContent;
  });
  cleanup();
  localStorage.clear();
  return said;
}

it('has the words of the real pages', async () => {
  const [search, keep, ask] = await allScenes('/');
  const [take] = await allScenes(shared());

  const cities = renderApp('/cities');
  const heading = await screen.findByRole('heading', { level: 1 });
  expect(search).toContain(heading.textContent);
  cleanup();

  const { user } = renderApp('/city/가상시/place/9001');
  await user.click(await screen.findByRole('button', { name: '일정에 담기' }));
  const kept = await screen.findByRole('button', { name: /^바람 언덕, 담았어요/ });
  expect(keep).toContain(kept.textContent);
  expect(screen.getByText(/^내 일정에 담았어요/)).toBeVisible();
  expect(keep).toContain('내 일정에 담았어요');
  cleanup();

  const danang = [[stop(1, '미케비치', { city: '다낭' })]];
  keepTrips({ days: danang });
  const check = renderApp('/city/가상시/check');
  const copy = await screen.findByRole('button', { name: '질문 복사하기' });
  const page = screen.getByRole('heading', { level: 1 });
  expect(ask).toContain(page.textContent);
  expect(ask).toContain(copy.textContent);
  await check.user.click(copy);
  expect(ask).toContain((await screen.findByText('질문을 복사했어요')).textContent);
  cleanup();
  localStorage.clear();
  window.dispatchEvent(new StorageEvent('storage'));

  const trip = renderApp(shared());
  const button = await screen.findByRole('button', { name: '내 일정으로 가져오기' });
  expect(take).toContain(button.textContent);
  expect(take).toContain('공유받은 바르셀로나 일정');
  await trip.user.click(button);
  expect(take).toContain((await screen.findByText('내 일정으로 가져왔어요')).textContent);
  expect(cities.url()).toBe('/cities');
});

it('shows the question that the app writes, and then only its start and the waiting AI', async () => {
  const [, , ask = ''] = await allScenes('/');
  const written = buildQuestion({
    ...(await import('../../lib/trip/types')).EMPTY_TRIP,
    days: [[stop(1, '미케비치', { city: '다낭' })]],
  });
  const lines = written.split('\n');
  expect(ask).toContain(lines.slice(-3).join('\n'));
  expect(ask).toContain(`${lines.slice(0, 2).join('\n')} …답변하는 중…`);
  expect(ask).not.toMatch(/무엇이든 물어보세요|점검해 드릴게요/);
});

it('credits its photo as the page of the place does', () => {
  const { id, ...credit } = JIUFEN_CREDIT;
  expect((credits as Record<string, object | undefined>)[id]).toMatchObject(credit);
});
