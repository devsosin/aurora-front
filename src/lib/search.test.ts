import { expect, it } from 'vitest';
import { parseSearch, stringifySearch } from './search';

const roundTrip = (text: string) => stringifySearch(parseSearch(text));

it.each([
  ['?theme=night,food&view=parents', '?theme=food,night&view=parents'],
  ['?q=101', '?q=101'],
  ['?view=top&theme=', ''],
  ['?theme=nope,night,night&view=nope&other=1', '?theme=night'],
])('reads %s as %s', (given, expected) => {
  expect(roundTrip(given)).toBe(expected);
});
