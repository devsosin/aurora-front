import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { city, picks, place } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { BLOSSOMS, KYOTO } from '../../test/seasons';

const CITIES = [city('교토', '일본', ['top', 'parents']), city('후쿠오카', '일본', ['top'])];
const inKyoto = { center: { name: '교토', city: '교토' } };

const api = () =>
  mockApi({
    '/cities': () => CITIES,
    '/map/picks': (url) =>
      url.searchParams.get('season') === '봄'
        ? // 에이칸도 has another label: the API only knows the season.
          picks([...BLOSSOMS, ...KYOTO.places.slice(-1)], inKyoto)
        : url.searchParams.has('season')
          ? picks([], inKyoto)
          : picks(KYOTO.places, inKyoto),
    '/교토/picks': () => KYOTO,
    '/후쿠오카/picks': () => picks(KYOTO.places, { city: '후쿠오카', seasonal: [] }),
    '/places/12446': () => place({ id: 12446, name: '마루야마 공원' }),
  });

const button = (name: string) => screen.findByRole('button', { name });
const listed = () =>
  within(screen.getByRole('main'))
    .getAllByText(
      (_, element) => element?.matches('li a > span:last-child > span:first-child') ?? false,
    )
    .map((element) => element.textContent);
const ALL = ['니시키 시장', '기요미즈데라', '헤이안 신사', '에이칸도'];
const season = (url: string) => new URL(url, 'http://test').searchParams.get('season');

it('shows only the places of a season, and all of them again', async () => {
  const requests = api();
  const { user, url } = renderApp('/city/교토');
  const group = within(await screen.findByRole('group', { name: '특별 시즌' }));
  expect(group.getAllByRole('button').map((b) => b.textContent)).toEqual(['벚꽃', '단풍']);
  expect(listed()).toEqual(ALL);
  expect(screen.getByText('4명이 단풍 이야기를 남겼어요')).toBeVisible();

  await user.click(await button('벚꽃'));
  expect(season(url())).toBe('봄 벚꽃');
  await waitFor(() => {
    expect(listed()).toEqual(['마루야마 공원', '헤이안 신사']);
  });
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('벚꽃 보기 좋은 곳, 2곳');
  expect(screen.getAllByText('봄에 벚꽃 보기 좋음')).toHaveLength(2);
  expect(screen.getByText('개화 시기는 해마다 다르니 가기 전에 확인하세요.')).toBeVisible();
  expect(requests.some((request) => request.includes('season=봄&'))).toBe(true);

  await user.click(await button('벚꽃'));
  expect(url()).toBe('/city/교토');
  await waitFor(() => {
    expect(listed()).toEqual(ALL);
  });
});

it('stays chosen in a city that has none, and can be turned off there', async () => {
  api();
  const { user, url } = renderApp('/city/후쿠오카?season=가을 단풍');
  expect(
    await screen.findByText('이 지역에서는 아직 단풍 보기 좋은 곳을 찾지 못했어요'),
  ).toBeVisible();
  expect(await button('단풍')).toHaveAttribute('aria-pressed', 'true');
  await user.click(await button('다른 시즌 장소도 보기'));
  expect(url()).toBe('/city/후쿠오카');
  await waitFor(() => {
    expect(listed()).toEqual(ALL);
  });
  expect(screen.queryByText('특별 시즌')).not.toBeInTheDocument();
});

it('belongs to the recommended places only', async () => {
  api();
  const { user, url } = renderApp('/city/교토?season=봄 벚꽃');
  await button('벚꽃');
  await user.click(await button('부모님과'));
  expect(url()).toBe('/city/교토?view=parents');
  await waitFor(() => {
    expect(screen.queryByText('특별 시즌')).not.toBeInTheDocument();
  });
});

it('comes back to the same list from a place', async () => {
  api();
  const { user, url } = renderApp('/city/교토?season=봄 벚꽃');
  await user.click(await screen.findByRole('link', { name: /마루야마 공원/ }));
  await user.click(await screen.findByRole('link', { name: '목록' }));
  await waitFor(() => {
    expect(season(url())).toBe('봄 벚꽃');
  });
  expect(await button('벚꽃')).toHaveAttribute('aria-pressed', 'true');
});

it('changes nothing with an older server', async () => {
  mockApi({ '/cities': () => CITIES, '/picks': () => picks(BLOSSOMS, inKyoto) });
  renderApp('/city/교토');
  expect(await screen.findByText('마루야마 공원')).toBeVisible();
  expect(screen.queryByText('특별 시즌')).not.toBeInTheDocument();
});
