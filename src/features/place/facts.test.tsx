import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../../test/api';
import { fact, picked, picks, place, reason } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import type { PlaceDetail } from '../../lib/api/types';

const URL_9001 = '/city/가상시/place/9001';
const isBefore = (a: HTMLElement, b: HTMLElement) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const button = (name: string) => screen.getByRole('button', { name });

function open(over: Partial<PlaceDetail>, report: () => unknown = noContent) {
  const sent: unknown[] = [];
  mockApi({
    '/picks': () => picks([picked(1, '옆 공원')]),
    '/places/9001/reports': (_url, body) => {
      sent.push(body);
      return report();
    },
    '/places/9001': () => place({ line: '바다가 보이는 언덕', ...over }),
  });
  return { ...renderApp(URL_9001), sent };
}
const noContent = () => new Response(null, { status: 204 });

it('asks about a paused place right after the notice, before the line and the button', async () => {
  const { user, sent } = open({ facts: [fact({ endsOn: '2099-02-20' })] });

  const title = await screen.findByRole('heading', { name: '2099년 2월 20일까지 쉬어요' });
  const question = screen.getByText('벌써 다시 열었나요?');
  const line = screen.getByText('바다가 보이는 언덕');
  expect(title.closest('section')).toContainElement(question);
  expect(isBefore(question, line)).toBe(true);
  expect(isBefore(line, button('일정에 담기'))).toBe(true);
  const source = screen.getByRole('link', { name: '휴관 기사 보기' });
  expect(source).toHaveAttribute('href', 'https://news.example/1');
  expect(source).toHaveAttribute('rel', 'noopener');

  await user.click(button('다시 열었어요'));
  expect(await screen.findByText(/알려 주셔서 고마워요/)).toHaveFocus();
  expect(sent).toEqual([{ answer: 'open' }]);
  expect(screen.queryByText('벌써 다시 열었나요?')).not.toBeInTheDocument();
});

it('keeps a closed place out of the route, and says who went before', async () => {
  const { user, sent } = open({
    facts: [fact({ kind: 'closed' }), fact({ kind: 'fee', text: '어른 10원' })],
    reasons: [reason('노을이 예뻐요.')],
  });

  expect(await screen.findByRole('heading', { name: '폐업했어요' })).toBeVisible();
  expect(screen.queryByRole('button', { name: '일정에 담기' })).not.toBeInTheDocument();
  // What it cost no longer helps; where else to go does.
  expect(screen.queryByText('어른 10원')).not.toBeInTheDocument();
  const reviews = screen.getByRole('heading', { name: '폐업 전에 다녀온 여행자의 후기' });
  expect(isBefore(await screen.findByRole('heading', { name: '가까운 곳' }), reviews)).toBe(true);

  expect(screen.getByText('혹시 지금 영업하고 있나요?')).toBeVisible();
  await user.click(button('영업하고 있어요'));
  await waitFor(() => {
    expect(sent).toEqual([{ answer: 'open' }]);
  });
});

it('lets one take a place out of the route that has closed since', async () => {
  const facts = [fact()];
  const { user } = open({ facts });
  await user.click(await screen.findByRole('button', { name: '일정에 담기' }));
  facts[0] = fact({ kind: 'closed' });
  cleanup();
  renderApp(URL_9001);

  await user.click(await screen.findByRole('button', { name: /^(바람 언덕, )?담았어요/ }));
  expect(screen.queryByRole('button', { name: '일정에 담기' })).not.toBeInTheDocument();
});

it('shows what to know about an open place, and asks there', async () => {
  const { user, sent } = open({
    facts: [
      fact({ kind: 'fee', text: '어른 10원', sourceLabel: '공식 안내 보기' }),
      fact({ kind: 'hours', text: '월요일은 쉬어요.', sourceLabel: '공식 안내 보기' }),
    ],
  });

  const heading = await screen.findByRole('heading', { name: '가기 전에 알아 두세요' });
  const section = within(heading.parentElement as HTMLElement);
  expect(section.getAllByRole('term').map((term) => term.textContent)).toEqual([
    '요금',
    '운영 시간',
  ]);
  expect(section.getAllByRole('link')).toHaveLength(1);
  expect(isBefore(button('일정에 담기'), heading)).toBe(true);
  expect(section.getByText('이 정보가 지금도 맞나요?')).toBeVisible();
  await user.click(section.getByRole('button', { name: '달라요' }));
  expect(await section.findByText(/알려 주셔서 고마워요/)).toBeVisible();
  expect(sent).toEqual([{ answer: 'differs' }]);
});

it.each([429, 500])('says that a report failed with %i, and takes it again', async (status) => {
  let answer = new Response(null, { status });
  const { user, sent } = open({ facts: [fact()] }, () => answer);

  await user.click(await screen.findByRole('button', { name: '아직 쉬고 있어요' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('보내지 못했어요');
  answer = noContent();
  await user.click(button('아직 쉬고 있어요'));
  expect(await screen.findByText(/알려 주셔서 고마워요/)).toBeVisible();
  expect(sent).toEqual([{ answer: 'same' }, { answer: 'same' }]);
});

it('does not link to a source that is no web page', async () => {
  open({ facts: [fact({ sourceUrl: 'javascript:alert(1)' })] });
  expect(await screen.findByText('휴관 기사 보기')).toBeVisible();
  expect(screen.queryByRole('link', { name: '휴관 기사 보기' })).not.toBeInTheDocument();
});

it('asks quietly below the reviews when nothing is known', async () => {
  const { user, sent } = open({ facts: [], reasons: [reason('노을이 예뻐요.')] });

  const question = await screen.findByText('이곳에 달라진 점이 있나요?');
  expect(screen.queryByRole('heading', { name: /달라진/ })).not.toBeInTheDocument();
  expect(screen.queryByText('가기 전에 알아 두세요')).not.toBeInTheDocument();
  expect(isBefore(screen.getByText('노을이 예뻐요'), question)).toBe(true);
  expect(isBefore(question, await screen.findByRole('heading', { name: '가까운 곳' }))).toBe(true);
  expect(button('폐업했어요')).toBeVisible();
  await user.click(button('달라졌어요'));
  expect(await screen.findByText(/알려 주셔서 고마워요/)).toHaveFocus();
  expect(sent).toEqual([{ answer: 'differs' }]);
});

it('reports a partly open place as open once all of it is', async () => {
  const { user, sent } = open({ facts: [fact({ kind: 'partial' })] });
  await user.click(await screen.findByRole('button', { name: '전부 열었어요' }));
  await waitFor(() => {
    expect(sent).toEqual([{ answer: 'open' }]);
  });
});

it('asks nothing of a server from before the facts', async () => {
  open({});
  expect(await screen.findByRole('button', { name: '일정에 담기' })).toBeVisible();
  expect(screen.queryByText(/나요\?/)).not.toBeInTheDocument();
  expect(screen.queryByText('가기 전에 알아 두세요')).not.toBeInTheDocument();
});

const UNCONFIRMED = '영업하는지 아직 확인하지 못했어요. 가기 전에 한 번 확인해 주세요.';

it.each(['식당', '카페'])(
  'says of a %s that no one looked up that it may not run',
  async (category) => {
    const { user } = open({ category, facts: [] });

    const line = await screen.findByText(UNCONFIRMED);
    expect(isBefore(line, button('폐업했어요'))).toBe(true);
    await user.click(button('폐업했어요'));
    expect(await screen.findByText(/알려 주셔서 고마워요/)).toBeVisible();
    expect(screen.getByText(UNCONFIRMED)).toBeVisible();
  },
);

it('says it too when only the hours are known, above the button there', async () => {
  open({ category: '식당', facts: [fact({ kind: 'hours', text: '월요일은 쉬어요.' })] });

  const line = await screen.findByText(UNCONFIRMED);
  expect(isBefore(screen.getByText(/월요일은 쉬어요/), line)).toBe(true);
  expect(isBefore(line, button('폐업했어요'))).toBe(true);
});

it.each(['open', 'closed', 'paused', 'partial'] as const)(
  'does not say it of a restaurant that is known to be %s',
  async (kind) => {
    open({ category: '식당', facts: [fact({ kind })] });

    await screen.findByText('바다가 보이는 언덕');
    expect(screen.queryByText(UNCONFIRMED)).not.toBeInTheDocument();
  },
);

it.each([
  ['a sight', { category: '관광명소', facts: [] }],
  ['a server from before the facts', { category: '식당' }],
])('does not say it of %s', async (_name, over) => {
  open(over);

  await screen.findByText('바다가 보이는 언덕');
  expect(screen.queryByText(UNCONFIRMED)).not.toBeInTheDocument();
});
