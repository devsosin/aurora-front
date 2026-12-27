import { screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { mockApi } from '../../test/api';
import { city, picked, picks, place, status } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { FUKUOKA, KYOTO, KYOTO_MORE } from '../../test/seasons';

const CITIES = [
  city('교토', '일본', ['top', 'parents']),
  city('후쿠오카', '일본', ['top']),
  city('방콕', '태국', ['top']),
];
const NIGHT = { ...KYOTO, places: KYOTO.places.slice(1), seasonal: KYOTO.seasonal?.slice(1) };

/** 교토 has less at night: no cherry blossoms. */
const api = () =>
  mockApi({
    '/cities': () => CITIES,
    '/교토/picks': (url) => {
      if (url.searchParams.get('view') !== 'top') return picks([], { view: status('parents') });
      if (url.searchParams.get('page') !== '0') return KYOTO_MORE;
      return url.searchParams.has('themes') ? NIGHT : KYOTO;
    },
    '/후쿠오카/picks': () => FUKUOKA,
    '/방콕/picks': () => picks([picked(1, '왓 포')], { seasonal: [] }),
    '/places/12592': () => place({ id: 12592, name: '도후쿠지' }),
  });

const button = (name: string) => screen.findByRole('button', { name });
/** Places in order, with the headings between them */
const listed = () =>
  within(screen.getByRole('main'))
    .getAllByText(
      (_, element) =>
        element?.matches('h2:not(#themes), li a > span:last-child > span:first-child') ?? false,
    )
    .map((element) => element.textContent);
const ALL = ['니시키 시장', '기요미즈데라', '헤이안 신사', '에이칸도'];

it('puts the places of a season on top, each once, and back', async () => {
  api();
  const { user, url } = renderApp('/city/교토');
  const group = within(await screen.findByRole('group', { name: '특별 시즌' }));
  expect(group.getAllByRole('button').map((b) => b.textContent)).toEqual(['벚꽃 2곳', '단풍 3곳']);
  expect(listed()).toEqual(ALL);
  expect(screen.getByText('4명이 단풍 이야기를 남겼어요')).toBeVisible();

  (await button('벚꽃 2곳')).focus();
  await user.keyboard('{Enter}');
  expect(await button('벚꽃 2곳')).toHaveAttribute('aria-pressed', 'true');
  expect(await button('벚꽃 2곳')).toHaveFocus();
  expect(new URL(url(), 'http://test').searchParams.get('season')).toBe('봄 벚꽃');
  const inSpring = [
    '벚꽃 보기 좋은 곳',
    '마루야마 공원',
    '헤이안 신사',
    '그 밖에 많이 찾는 곳',
    '니시키 시장',
    '기요미즈데라',
    '에이칸도',
  ];
  expect(listed()).toEqual(inSpring);
  expect(screen.getAllByText('봄에 벚꽃 보기 좋음')).toHaveLength(2);
  expect(screen.getByText('개화 시기는 해마다 다르니 가기 전에 확인하세요.')).toBeVisible();

  // The next page has 마루야마 공원 too.
  await user.click(await button('더 보기'));
  await waitFor(() => {
    expect(listed()).toEqual([...inSpring, '도후쿠지']);
  });

  await user.click(await button('벚꽃 2곳'));
  expect(url()).toBe('/city/교토');
  expect(listed()).toEqual([...ALL, '마루야마 공원', '도후쿠지']);
});

it('keeps the season with a theme, which narrows both groups', async () => {
  api();
  const { user } = renderApp('/city/교토?season=가을 단풍');
  await user.click(await button('야경'));
  await waitFor(() => {
    expect(listed()).toEqual([
      '단풍 보기 좋은 곳',
      '에이칸도',
      '기요미즈데라',
      '도후쿠지',
      '그 밖의 추천 장소',
      '헤이안 신사',
    ]);
  });
});

it('can turn a season off that has no place with the theme', async () => {
  api();
  const { user, url } = renderApp('/city/교토?theme=night&season=봄 벚꽃');
  expect(await screen.findByText('고른 테마에는 벚꽃 보기 좋은 곳이 없어요.')).toBeVisible();
  expect(listed()).toEqual(['기요미즈데라', '헤이안 신사', '에이칸도']);
  await user.click(await button('벚꽃 0곳'));
  expect(url()).toBe('/city/교토?theme=night');
  expect(screen.queryByRole('button', { name: /벚꽃/ })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
});

it('belongs to the recommended places only', async () => {
  api();
  const { user, url } = renderApp('/city/교토?season=봄 벚꽃');
  await button('벚꽃 2곳');
  await user.click(await button('부모님과'));
  expect(url()).toBe('/city/교토?view=parents');
  await waitFor(() => {
    expect(screen.queryByText('특별 시즌')).not.toBeInTheDocument();
  });
});

it('comes back to the same list from a place', async () => {
  api();
  const { user, url } = renderApp('/city/교토?season=가을 단풍');
  await user.click(await screen.findByRole('link', { name: /도후쿠지/ }));
  await user.click(await screen.findByRole('link', { name: '목록' }));
  await waitFor(() => {
    expect(new URL(url(), 'http://test').searchParams.get('season')).toBe('가을 단풍');
  });
  expect(await button('단풍 3곳')).toHaveAttribute('aria-pressed', 'true');
});

it('shows several labels of a place in one line', async () => {
  api();
  const { user } = renderApp('/city/후쿠오카');
  expect(await screen.findByText('벚꽃 3명, 단풍 2명')).toBeVisible();
  await user.click(await button('크리스마스 마켓 1곳'));
  expect(await screen.findByText('크리스마스 마켓 3명, 겨울 일루미네이션 2명')).toBeVisible();
  expect(screen.getByText('겨울에 크리스마스 마켓 보기 좋음')).toBeVisible();
});

it.each([
  ['a city without labels', '방콕', []],
  ['an older server', '후쿠오카', undefined],
])('changes nothing for %s', async (_, name, seasonal) => {
  mockApi({
    '/cities': () => CITIES,
    '/picks': () => picks([picked(1, '탑'), picked(2, '강')], { city: name, seasonal }),
  });
  renderApp(`/city/${name}?season=봄 벚꽃`);
  expect(await screen.findByText('탑에 가는 이유')).toBeVisible();
  expect(listed()).toEqual(['탑', '강']);
  expect(screen.queryByText('특별 시즌')).not.toBeInTheDocument();
  expect(screen.queryByText(/이야기를 남겼어요/)).not.toBeInTheDocument();
});

it.each([
  ['a phone', 390, false, { top: 500, behavior: 'smooth' }],
  ['a phone with reduced motion', 390, true, { top: 500, behavior: 'auto' }],
  ['a desktop', 1280, false, undefined],
])('shows the places of a chosen season on %s', async (_, width, isReduced, expected) => {
  api();
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: isReduced && query.includes('reduced-motion'),
    addEventListener: () => undefined,
  }));
  const { user } = renderApp('/city/교토');
  const autumn = await button('단풍 3곳');
  const panel = screen.getByRole('main');
  panel.scrollTop = 200;
  const row = screen.getByRole('group', { name: '특별 시즌' });
  vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 300, 390, 60));
  const scroll = vi.spyOn(panel, 'scrollTo');

  await user.click(autumn);
  expect(await screen.findByText('단풍 보기 좋은 곳')).toBeVisible();
  expect(scroll.mock.calls).toEqual(expected ? [[expected]] : []);
  expect(autumn).toHaveFocus();

  scroll.mockClear();
  await user.click(autumn);
  await waitFor(() => {
    expect(autumn).toHaveAttribute('aria-pressed', 'false');
  });
  expect(scroll).not.toHaveBeenCalled();
  expect(autumn).toHaveFocus();
});

it('does not scroll for a season that was in the address', async () => {
  api();
  vi.stubGlobal('innerWidth', 390);
  renderApp('/city/교토?season=가을 단풍');
  const scroll = vi.spyOn(await screen.findByRole('main'), 'scrollTo');
  expect(await button('단풍 3곳')).toHaveAttribute('aria-pressed', 'true');
  expect(scroll).not.toHaveBeenCalled();
});

it('keeps the line of the season, and reviews below it', async () => {
  const line = '글 하나에서 온 것이 아닌 줄';
  const written = (page: typeof KYOTO) => ({
    ...page,
    places: page.places.map((p) => ({ ...p, line })),
    seasonal: page.seasonal?.map((g) => ({ ...g, places: g.places.map((p) => ({ ...p, line })) })),
  });
  mockApi({ '/cities': () => CITIES, '/picks': () => written(KYOTO) });
  const { user } = renderApp('/city/교토');
  expect(await screen.findAllByText(line)).toHaveLength(4);
  await user.click(await button('벚꽃 2곳'));
  expect(await screen.findAllByText('봄에 벚꽃 보기 좋음')).toHaveLength(2);
  expect(screen.getByText('니시키 시장에 가는 이유')).toBeVisible();
  expect(screen.queryByText(line)).not.toBeInTheDocument();
});
