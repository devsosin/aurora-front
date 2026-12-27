import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { city, picked, picks } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const found = (id: number, name: string) => ({
  id,
  name,
  category: '관광명소',
  lat: 25,
  lng: 121,
  matchedAlias: null,
});

const api = () =>
  mockApi({
    '/cities': () => [city('가상시', '일본', ['top', 'parents'])],
    '/picks': () => picks([picked(1, '첫 탑')]),
    '/search': (url) => {
      const name = url.searchParams.get('name') ?? '';
      if (name.startsWith('오류')) return new Response(null, { status: 400 });
      return name.startsWith('없') ? [] : [found(2, `${name} 결과`)];
    },
  });

const field = () => screen.findByRole<HTMLInputElement>('searchbox', { name: '장소 이름 검색' });

it('stays the same focused field while lists load, are empty, fail, and come back', async () => {
  api();
  const { user } = renderApp('/city/가상시');
  const input = await field();
  await user.click(input);
  for (const [name, shown] of [
    ['탑', '탑 결과'],
    ['없음', '맞는 장소가 없어요'],
    ['오류', /검색 결과를/],
    ['', '첫 탑'],
  ] as const) {
    await user.clear(input);
    if (name) await user.type(input, name);
    expect(await screen.findByText(shown)).toBeVisible();
    expect(await field()).toBe(input);
    expect(input).toHaveFocus();
    expect(input).toHaveValue(name);
  }
});

it('keeps the caret, and a space at the end that is not searched', async () => {
  api();
  const { user, url } = renderApp('/city/가상시');
  const input = await field();
  await user.type(input, '큰탑 ');
  await screen.findByText('큰탑 결과');
  expect(input).toHaveValue('큰탑 ');
  await user.type(input, '새', { initialSelectionStart: 1, initialSelectionEnd: 1 });
  await screen.findByText('큰새탑 결과');
  expect(url()).toBe('/city/가상시?q=큰새탑');
  expect(input).toHaveFocus();
  expect(input.selectionStart).toBe(2);
});

it('searches within a syllable that is being composed, and leaves it alone', async () => {
  api();
  renderApp('/city/가상시');
  const input = await field();
  input.focus();
  fireEvent.compositionStart(input);
  fireEvent.input(input, { target: { value: '타' } });
  await screen.findByText('타 결과');
  expect(await field()).toBe(input);
  fireEvent.input(input, { target: { value: '타이' } });
  await screen.findByText('타이 결과');
  fireEvent.compositionEnd(input);
  expect(await field()).toBe(input);
  expect(input).toHaveFocus();
  expect(input).toHaveValue('타이');
});

it('is emptied by another view, also before what was typed is searched', async () => {
  const requests = api();
  const { user, url } = renderApp('/city/가상시?q=탑');
  expect(await field()).toHaveValue('탑');
  await user.click(await screen.findByRole('button', { name: '부모님과' }));
  await waitFor(async () => {
    expect(await field()).toHaveValue('');
  });
  await user.type(await field(), '문');
  await user.click(screen.getByRole('button', { name: '추천' }));
  await waitFor(async () => {
    expect(await field()).toHaveValue('');
  });
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(url()).toBe('/city/가상시');
  expect(requests.some((request) => request.includes('name=문'))).toBe(false);
});

it('follows the address when one goes back', async () => {
  api();
  const { user, back } = renderApp('/city/가상시?q=탑');
  await field();
  await user.click(await screen.findByRole('button', { name: '부모님과' }));
  await waitFor(async () => {
    expect(await field()).toHaveValue('');
  });
  back();
  await waitFor(async () => {
    expect(await field()).toHaveValue('탑');
  });
});
