import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { mockApi } from '../../test/api';
import { keepOld, pin } from '../../test/fixtures';
import { chooseDates, setToday } from '../../test/dates';
import { renderApp } from '../../test/renderApp';

const [tower, park] = [pin(1, '탑'), pin(2, '공원')];

function store(days: unknown) {
  keepOld({ 가상시: { days } });
}

beforeEach(() => {
  mockApi({});
  store([[tower, park]]);
});

const question = () => screen.findByRole('region', { name: '질문' });

it('builds the question from what is chosen, and copies it', async () => {
  setToday('2026-12-30');
  const { user } = renderApp('/city/가상시/check');
  await user.click(await screen.findByRole('button', { name: '여행 날짜 정하기' }));
  await chooseDates(user, '2027-03-01', '2027-03-02');
  await user.selectOptions(screen.getByLabelText('동행'), '혼자');
  await user.click(screen.getByRole('checkbox', { name: '비가 올 때 대신 갈 곳' }));
  const text = (await question()).textContent;
  expect(text).toContain('2027년 3월 1일부터 2일 동안 가상시에서 여행해요. 혼자 가요.');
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
  expect(await screen.findByText('질문을 선택했어요. 직접 복사해 주세요.')).toBeVisible();
  expect(getSelection()?.toString()).toBe(text);
});

it('turns the answer into notes of the places that were asked about', async () => {
  const { user, url } = renderApp('/city/가상시/check');
  await user.click(await screen.findByRole('button', { name: '질문 복사하기' }));
  await screen.findByText('질문을 복사했어요');
  // The order changes after the question was copied.
  await user.click(screen.getByRole('button', { name: /^내 일정 1일/ }));
  screen.getByRole('slider', { name: '탑 순서' }).focus();
  await user.keyboard('{ArrowDown}');
  await user.click(screen.getByLabelText('AI 답변'));
  await user.paste('[1] 9시부터, https://tower.example\n[2] 월요일 휴무');
  await user.click(screen.getByRole('button', { name: '메모로 저장하기' }));

  expect(url()).toBe('/city/가상시/my-route');
  const link = await screen.findByRole('link', { name: 'https://tower.example' });
  expect(link.closest('li')).toHaveTextContent('탑');
  expect(screen.getByText('월요일 휴무').closest('li')).toHaveTextContent('공원');
});

it('says what an answer without numbers lacks', async () => {
  const { user } = renderApp('/city/가상시/check');
  await user.type(await screen.findByLabelText('AI 답변'), '좋은 일정이에요');
  await user.click(screen.getByRole('button', { name: '메모로 저장하기' }));
  expect(
    screen.getByText('답변에 [1] 같은 장소 번호가 없어요. 번호까지 함께 붙여 넣어 주세요.'),
  ).toBeVisible();
});

it('needs a route', async () => {
  store([]);
  renderApp('/city/가상시/check');
  expect(await screen.findByRole('heading', { name: '점검할 일정이 없어요' })).toBeVisible();
});
