import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { picked, picks, pin } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const row = async (name: string) => {
  const item = (await screen.findByText(name)).closest('li');
  return within(item as HTMLElement);
};

it('says in the list until when a place is paused, and still lets one add it', async () => {
  const status = { kind: 'paused', text: '공사 중이에요.', endsOn: '2099-02-20' } as const;
  mockApi({ '/picks': () => picks([picked(1, '낡은 성', { status }), picked(2, '새 탑')]) });
  renderApp('/city/가상시');

  const paused = await row('낡은 성');
  expect(paused.getByText('2099년 2월 20일까지 쉬어요')).toBeVisible();
  expect(paused.getByRole('button', { name: '낡은 성 일정에 담기' })).toBeVisible();
  expect((await row('새 탑')).queryByText(/쉬어요/)).not.toBeInTheDocument();
});

it('finds a closed place, but does not offer to add it', async () => {
  const status = { kind: 'closed', text: '문을 닫았어요.', endsOn: null };
  mockApi({
    '/picks': () => picks([]),
    '/search': () => [
      { ...pin(1, '새 시장'), matchedAlias: null, status: null },
      { ...pin(2, '옛 시장'), matchedAlias: null, status },
    ],
  });
  renderApp('/city/가상시?q=시장');

  const closed = await row('옛 시장');
  expect(closed.getByText('폐업했어요')).toBeVisible();
  expect(closed.getByRole('link')).toBeVisible();
  expect(closed.queryByRole('button')).not.toBeInTheDocument();
  expect((await row('새 시장')).getByRole('button')).toBeVisible();
});
