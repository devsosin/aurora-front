import { screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { mockApi } from '../../test/api';
import { city, keepTrips, stop } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

vi.mock('../map/MapView', () => ({ default: () => null }));

const TEXTS = readFileSync('docs/plans/login-texts.md', 'utf8');
const PAGES = [
  ['/privacy', '개인정보 처리방침'],
  ['/terms', '이용약관'],
] as const;

/** One of the two texts as its page shows it: each row of a table with the names of its columns */
function written(title: string) {
  const text = TEXTS.split(/^## /m).find((part) => part.startsWith(`${title} (`)) ?? '';
  let heads: string[] | null = null;
  const lines = text
    .split('\n')
    .slice(1)
    .map((line) => {
      if (!line.startsWith('|')) {
        heads = null;
        return line.replace(/^(### |- |\d\. )/, '');
      }
      const cells = line.split('|').slice(1, -1);
      if (!heads) {
        heads = cells;
        return '';
      }
      return line.startsWith('| -') ? '' : cells.map((cell, n) => `${heads?.[n]}${cell}`).join('');
    });
  return bare(title + lines.join(''));
}
const bare = (text: string) => text.replace(/\s/g, '');

it.each(PAGES)('opens %s by its address, word for word', async (path, title) => {
  mockApi({ '/cities': () => [] });
  renderApp(path, { isFirstVisit: true });
  const heading = await screen.findByRole('heading', { level: 1, name: title });
  const text = heading.closest('article')?.cloneNode(true) as HTMLElement;
  text.querySelector('nav')?.remove();
  expect(bare(text.textContent)).toBe(written(title));
  expect(text).toHaveTextContent('최재진');
  expect(text).toHaveTextContent('sosincomp@gmail.com');
  expect(text).not.toHaveTextContent('[확인');
  expect(document.title).toBe(`${title} - 오로라`);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: '뒤로' })).toHaveAttribute('href', '/');
});

it('opens without a connection', async () => {
  mockApi({});
  renderApp('/privacy');
  expect(await screen.findByRole('heading', { name: '10. 개인정보 보호책임자' })).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('leads to a section, and back to the cities in one step', async () => {
  mockApi({ '/cities': () => [city('가상시', '일본', ['top'])] });
  const { user, url } = renderApp('/cities');
  await user.click(await screen.findByRole('link', { name: '개인정보 처리방침' }));
  const contents = await screen.findByRole('navigation', { name: '목차' });
  expect(screen.queryByRole('navigation', { name: '메뉴' })).not.toBeInTheDocument();
  await user.click(within(contents).getByRole('link', { name: /^6\. / }));
  await waitFor(() => {
    expect(url()).toBe('/privacy#section-6');
  });
  expect(screen.getByRole('heading', { name: '6. 개인정보의 국외 이전' }).id).toBe('section-6');
  await user.click(screen.getByRole('button', { name: '뒤로' }));
  await waitFor(() => {
    expect(url()).toBe('/cities');
  });
});

it('has the links below the list of trips', async () => {
  keepTrips(
    { days: [[stop(1, '첫 탑', { city: '가상시' })]] },
    { days: [[stop(2, '강', { city: '가상시' })]] },
  );
  mockApi({ '/cities': () => [city('가상시', '일본', ['top'])] });
  const { user, url } = renderApp('/city/가상시/my-route');
  await user.click(await screen.findByRole('button', { name: /일정 목록/ }));
  await user.click(await screen.findByRole('link', { name: '이용약관' }));
  await waitFor(() => {
    expect(url()).toBe('/terms');
  });
});
