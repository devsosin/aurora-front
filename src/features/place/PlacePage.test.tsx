import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { picked, picks, place, reason } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { label } from '../../test/seasons';

const URL_9001 = '/city/가상시/place/9001';
const numbered = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) =>
    reason(`이유 ${from + i}`, { articleId: from + i }),
  );

it('shows the reason, companions, nearby places and a Naver search', async () => {
  mockApi({
    '/picks': () => picks([picked(1, '옆 공원', { lat: 1.001 }), picked(2, '먼 섬', { lat: 5 })]),
    '/places/9001': () =>
      place({
        inCity: {
          city: '가상시',
          authorCount: 17,
          companions: [
            { companion: 'kids', authorCount: 3, lift: null },
            { companion: 'parents', authorCount: 9, lift: 1.42 },
          ],
        },
      }),
  });
  renderApp(URL_9001);

  expect(await screen.findByText('바람이 시원해요')).toBeVisible();
  expect(screen.getByText('명소, 17명이 다녀왔어요')).toBeVisible();
  expect(
    screen.getByRole('heading', { name: '부모님과 간 후기에 평균보다 1.4배 자주 나와요' }),
  ).toBeVisible();
  expect(screen.getByRole('link', { name: '블로그 후기 보기' })).toHaveAttribute(
    'href',
    'https://blog.example/1',
  );
  expect(screen.getByRole('link', { name: '네이버에서 찾아보기' })).toHaveAttribute(
    'href',
    `https://search.naver.com/search.naver?${new URLSearchParams({ query: '가상시 바람 언덕' })}`,
  );
  expect(await screen.findByText('옆 공원')).toBeVisible();
  expect(screen.queryByText('먼 섬')).not.toBeInTheDocument();
});

it('pages through the reasons of a server that sends all at once', async () => {
  const requests = mockApi({
    '/picks': () => picks([]),
    '/places/9001': () => place({ reasons: numbered(1, 12) }),
  });
  const { user } = renderApp(URL_9001);

  expect(await screen.findByText('이유 10')).toBeVisible();
  expect(screen.queryByText('이유 11')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '더 보기' }));
  expect(screen.getByText('이유 12')).toBeVisible();
  expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument();
  expect(requests.filter((r) => r.includes('/reasons'))).toEqual([]);
});

it('pages through the reasons of a server that has pages', async () => {
  const all = numbered(1, 25);
  mockApi({
    '/picks': () => picks([]),
    '/reasons': (url) => {
      const page = Number(url.searchParams.get('page'));
      const size = Number(url.searchParams.get('pageSize'));
      const reasons = all.slice(page * size, (page + 1) * size);
      return { reasons, total: 25, hasMore: (page + 1) * size < 25 };
    },
    '/places/9001': () => place({ reasons: all.slice(0, 10), reasonCount: 25 }),
  });
  const { user } = renderApp(URL_9001);

  for (const last of ['이유 20', '이유 25']) {
    await user.click(await screen.findByRole('button', { name: '더 보기' }));
    expect(await screen.findByText(last)).toBeVisible();
  }
  expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument();
});

it('warns a companion, also when the line is only on the last page', async () => {
  const against = reason('유모차로는 추천하지 않음', { articleId: 99, companions: ['kids'] });
  mockApi({
    '/picks': () => picks([]),
    '/reasons': () => ({ reasons: [against], total: 11, hasMore: false }),
    '/places/9001': () => place({ reasons: numbered(1, 10), reasonCount: 11 }),
  });
  renderApp(URL_9001);

  const warning = (await screen.findByRole('heading', { name: '아이와 간다면' })).parentElement;
  expect(within(warning as HTMLElement).getByText('유모차로는 추천하지 않음')).toBeVisible();
});

it('starts with the reason of the companion one came for', async () => {
  const requests = mockApi({
    '/picks': () => picks([]),
    '/places/9001': () =>
      place({
        reasons: [
          reason('야경이 좋음', { articleId: 1 }),
          reason('승강기가 있어 편함', { articleId: 2, companions: ['parents'] }),
        ],
      }),
  });
  renderApp(`${URL_9001}?view=parents`);

  const lead = await screen.findByText('승강기가 있어 편함');
  expect(
    lead.compareDocumentPosition(screen.getByText('야경이 좋음')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(requests).toContain('/v1/places/9001?companion=parents');
});

it('credits the photo', async () => {
  mockApi({
    '/picks': () => picks([]),
    '/places/73': () => place({ id: 73, name: '높은 탑' }),
  });
  renderApp('/city/가상시/place/73');

  expect(await screen.findByRole('img', { name: '높은 탑' })).toBeVisible();
  expect(await screen.findByRole('link', { name: /^사진 / })).toHaveAttribute(
    'href',
    expect.stringContaining('commons.wikimedia.org'),
  );
  expect(screen.getByRole('link', { name: 'CC BY-SA 2.0, 크기 조정' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/2.0/',
  );
});

it('says when a place does not exist, and leads back to the same list', async () => {
  mockApi({ '/picks': () => picks([picked(1, '탑')]) });
  const { user, url } = renderApp(`${URL_9001}?theme=night`);

  expect(await screen.findByText('없는 장소예요')).toBeVisible();
  await user.click(screen.getByRole('link', { name: '목록' }));
  await waitFor(() => {
    expect(url()).toBe('/city/가상시?theme=night');
  });
});

it('starts at the top, and gives the list back where it was', async () => {
  mockApi({ '/picks': () => picks([picked(9001, '바람 언덕')]), '/places/9001': () => place() });
  const { user, back } = renderApp('/city/가상시');
  const panel = await screen.findByRole('main');

  const link = await screen.findByRole('link', { name: /바람 언덕/ });
  panel.scrollTop = 300;
  await user.click(link);
  expect(await screen.findByRole('link', { name: '네이버에서 찾아보기' })).toBeVisible();
  expect(panel.scrollTop).toBe(0);

  back();
  expect(await screen.findByRole('link', { name: /바람 언덕/ })).toBeVisible();
  expect(panel.scrollTop).toBe(300);
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
});

it('has one section per season, with the lines it comes from', async () => {
  const blossoms = reason('연못가 벚꽃이 예뻐요.', { articleId: 1 });
  const market = reason('강가에 마켓이 서요.', { articleId: 2, companions: ['kids'] });
  const lights = reason('밤에 조명이 켜져요.', { articleId: 3 });
  mockApi({
    '/picks': () => picks([]),
    '/places/9001': () =>
      place({
        reasons: [reason('산책하기 좋아요.', { articleId: 9 }), blossoms, market],
        seasons: [
          { ...label('봄', '벚꽃', 1), reasons: [blossoms] },
          { ...label('겨울', '크리스마스 마켓', 3), reasons: [market] },
          { ...label('겨울', '일루미네이션', 2), reasons: [market, lights] },
        ],
      }),
  });
  renderApp(URL_9001);

  const spring = (await screen.findByRole('heading', { name: '봄에 간다면' })).parentElement;
  expect(spring).toHaveTextContent(
    '여행자 1명이 벚꽃 이야기를 남겼어요. 개화 시기는 해마다 다르니',
  );
  const winter = screen.getByRole('heading', { name: '겨울에 간다면' })
    .parentElement as HTMLElement;
  expect(winter).toHaveTextContent(
    '여행자 3명이 크리스마스 마켓, 2명이 겨울 일루미네이션 이야기를 남겼어요. 행사 기간은 해마다 다르니 가기 전에 확인하세요.',
  );
  expect(within(winter).getAllByRole('listitem')).toHaveLength(2);
  expect(within(winter).getByRole('link', { name: '아이와 간 후기 보기' })).toHaveAttribute(
    'href',
    market.sourceUrl,
  );
  // Not a second time among the other lines.
  expect(screen.getAllByText('강가에 마켓이 서요')).toHaveLength(1);
});

it('puts the written line first, without a review as its source', async () => {
  const reviews = [reason('바람이 시원해요.'), reason('노을이 예뻐요.', { articleId: 2 })];
  mockApi({
    '/picks': () => picks([picked(1, '옆 공원', { line: '분수를 보며 쉬기 좋음' })]),
    '/places/9001': () => place({ line: '언덕에서 바다를 보기 좋음', reasons: reviews }),
  });
  const { user } = renderApp(URL_9001);

  const lead = await screen.findByText('언덕에서 바다를 보기 좋음');
  expect(lead.nextElementSibling).toHaveTextContent('일정에 담기');
  // All reviews are below, each with its link.
  const below = screen.getByRole('heading', { name: '다녀온 여행자의 후기' }).parentElement;
  const items = within(below as HTMLElement).getAllByRole('listitem');
  expect(items.map((item) => item.textContent)).toEqual([
    '바람이 시원해요블로그 후기 보기',
    '노을이 예뻐요블로그 후기 보기',
  ]);
  expect(await screen.findByText('분수를 보며 쉬기 좋음')).toBeVisible();

  await user.click(screen.getByRole('button', { name: '일정에 담기' }));
  expect(localStorage.getItem('aurora-trips-v3')).toContain('"reason":"언덕에서 바다를 보기 좋음"');
});

it.each(['theme=night', 'view=parents', 'season=봄 벚꽃'])(
  'keeps the review as the first line with %s',
  async (search) => {
    mockApi({
      '/picks': () => picks([]),
      '/places/9001': () => place({ line: '언덕에서 바다를 보기 좋음' }),
    });
    renderApp(`${URL_9001}?${search}`);
    const lead = await screen.findByText('바람이 시원해요');
    expect(lead.nextElementSibling).toHaveTextContent('블로그 후기 보기');
    expect(screen.queryByText('언덕에서 바다를 보기 좋음')).not.toBeInTheDocument();
  },
);
