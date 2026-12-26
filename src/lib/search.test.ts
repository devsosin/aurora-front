import { expect, it } from 'vitest';
import { parseSearch, stringifySearch } from './search';

const roundTrip = (text: string) => stringifySearch(parseSearch(text));

it.each([
  ['?theme=night,food&view=parents', '?theme=food,night&view=parents'],
  ['?q=101', '?q=101'],
  ['?view=top&theme=', ''],
  [
    '?season=봄 벚꽃&theme=night',
    `?theme=night&season=${encodeURIComponent('봄')}+${encodeURIComponent('벚꽃')}`,
  ],
  ['?season=아무 때', ''],
  ['?season=봄 벚꽃&view=parents', '?view=parents'],
  ['?theme=nope,night,night&view=nope&other=1', '?theme=night'],
])('reads %s as %s', (given, expected) => {
  expect(roundTrip(given)).toBe(expected);
});
