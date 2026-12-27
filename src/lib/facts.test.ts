import { expect, it } from 'vitest';
import { fact } from '../test/fixtures';
import { bySource, dateText, sourceHref, stateOf, statusLine } from './facts';

const today = new Date(2026, 11, 27);

it('names the year only when it is another one', () => {
  expect(dateText('2026-12-31', today)).toBe('12월 31일');
  expect(dateText('2027-02-05', today)).toBe('2027년 2월 5일');
});

it('says in one line what is wrong', () => {
  const endsOn = '2027-02-20';
  expect(statusLine({ kind: 'closed', endsOn: null }, today)).toBe('폐업했어요');
  expect(statusLine({ kind: 'paused', endsOn }, today)).toBe('2027년 2월 20일까지 쉬어요');
  expect(statusLine({ kind: 'paused', endsOn: null }, today)).toBe('지금은 쉬고 있어요');
  expect(statusLine({ kind: 'partial', endsOn }, today)).toBe('2027년 2월 20일까지 일부만 열어요');
  expect(statusLine({ kind: 'partial', endsOn: null }, today)).toBe('지금은 일부만 열어요');
});

it('takes the most serious state, whatever the order', () => {
  const [partial, paused] = [fact({ kind: 'partial' }), fact()];
  expect(stateOf([fact({ kind: 'fee' }), partial, paused])).toBe(paused);
  expect(stateOf([fact({ kind: 'fee' }), fact({ kind: 'open' })])).toBeUndefined();
});

it('puts facts of one source and day together', () => {
  const [fee, hours] = [fact({ kind: 'fee' }), fact({ kind: 'hours' })];
  const later = fact({ kind: 'booking', checkedOn: '2026-12-28' });
  expect(bySource([fee, later, hours])).toEqual([[fee, hours], [later]]);
});

it('links only to web pages', () => {
  expect(sourceHref('https://news.example/1')).toBe('https://news.example/1');
  for (const url of ['javascript:alert(1)', 'data:text/html,x', '/local', '', null]) {
    expect(sourceHref(url)).toBeUndefined();
  }
});
