import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { mockApi } from '../../test/api';
import { pin } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const [tower, park] = [pin(1, '탑'), pin(2, '공원')];

function store(days: unknown) {
  localStorage.setItem('aurora-trips', JSON.stringify({ version: 1, trips: { 가상시: { days } } }));
  window.dispatchEvent(new StorageEvent('storage'));
}

beforeEach(() => {
  mockApi({});
  store([[tower, park]]);
});

const question = () => screen.findByRole('region', { name: '질문' });

it('builds the question from what is chosen, and copies it', async () => {
  const { user } = renderApp('/city/가상시/check');
  fireEvent.change(await screen.findByLabelText('첫날'), { target: { value: '2027-03-01' } });
  await user.selectOptions(screen.getByLabelText('누구와'), '혼자');
  await user.click(screen.getByRole('checkbox', { name: '비가 올 때 대신 갈 곳' }));
  const text = (await question()).textContent;
  expect(text).toContain('2027-03-01부터 가상시에서 1일 동안 여행해요. 혼자 가요.');
  expect(text).toContain('- 비가 올 때 대신 갈 곳');

  await user.click(screen.getByRole('button', { name: '질문 복사하기' }));
  expect(await screen.findByText('질문을 복사했어요')).toBeVisible();
  expect(await navigator.clipboard.readText()).toBe(text);
});

it('selects the question when the browser does not copy', async () => {
  const { user } = renderApp('/city/가상시/check');
  const text = (await question()).textContent;
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
  await user.click(screen.getByRole('button', { name: '질문 복사하기' }));
  expect(await screen.findByText('질문을 선택했어요. 직접 복사하세요')).toBeVisible();
  expect(getSelection()?.toString()).toBe(text);
});

it('turns the answer into notes of the places that were asked about', async () => {
  const { user, url } = renderApp('/city/가상시/check');
  await user.click(await screen.findByRole('button', { name: '질문 복사하기' }));
  await screen.findByText('질문을 복사했어요');
  // The order changes after the question was copied.
  await user.click(screen.getByRole('button', { name: '탑 뒤로' }));
  await user.click(screen.getByLabelText('받은 답'));
  await user.paste('[1] 9시부터, https://tower.example\n[2] 월요일 휴무');
  await user.click(screen.getByRole('button', { name: '메모로 남기기' }));

  expect(url()).toBe('/city/가상시/my-route');
  const link = await screen.findByRole('link', { name: 'https://tower.example' });
  expect(link.closest('li')).toHaveTextContent('탑');
  expect(screen.getByText('월요일 휴무').closest('li')).toHaveTextContent('공원');
});

it('says what an answer without numbers lacks', async () => {
  const { user } = renderApp('/city/가상시/check');
  await user.type(await screen.findByLabelText('받은 답'), '좋은 경로예요');
  await user.click(screen.getByRole('button', { name: '메모로 남기기' }));
  expect(screen.getByText('[1]처럼 번호로 시작하는 줄을 찾지 못했어요')).toBeVisible();
});

it('needs a route', async () => {
  store([]);
  renderApp('/city/가상시/check');
  expect(await screen.findByRole('heading', { name: '확인할 경로가 없어요' })).toBeVisible();
});
