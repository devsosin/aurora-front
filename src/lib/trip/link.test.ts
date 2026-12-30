import { describe, expect, it } from 'vitest';
import { stop } from '../../test/fixtures';
import { MAX_PLACES, decodeTrip, encodeTrip } from './link';
import type { Trip } from './types';
import { EMPTY_TRIP } from './types';

const CITY = '가상시';
const trip: Trip = {
  ...EMPTY_TRIP,
  days: [[stop(73, '탑'), stop(3636, '공원')], [stop(5, '시장')]],
  date: '2026-12-30',
  notes: { 73: '9시부터 <b>예약</b>\nhttps://tower.example', 5: '무료 🎟' },
  companion: 'parents',
  answer: '받은 답',
};
const encode = (of: Trip = trip, withNotes = false) => {
  const result = encodeTrip(of, withNotes);
  if ('limit' in result) throw new Error(result.limit);
  return result.code;
};
const at = (days: number[][], city = CITY) => days.map((day) => day.map((id) => ({ id, city })));
/** As someone would who knows how the check is made */
function forge(date: string, places: string, notes = '0', cities?: string) {
  const start = `${date}.${places}.${notes}`;
  const body = cities === undefined ? `1.${start}` : `2.${start}.${cities}`;
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(CITY + body)) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return `${body}.${(hash >>> 0).toString(36)}`;
}

describe('the link of a route', () => {
  it('has the days, the places and the date, and notes only when asked', () => {
    const shared = { days: at([[73, 3636], [5]]), date: '2026-12-30' };
    expect(encode()).toMatch(/^1\.20261230\.21-2t0_5\.0\.[0-9a-z]+$/);
    expect(decodeTrip(CITY, encode())).toEqual({ ...shared, notes: {} });
    expect(decodeTrip(CITY, encode(trip, true))).toEqual({ ...shared, notes: trip.notes });
    const bare = { ...trip, date: '', notes: {} };
    expect(decodeTrip(CITY, encode(bare, true))).toEqual({
      days: shared.days,
      date: '',
      notes: {},
    });
  });

  it('is short for 5 days with 30 places', () => {
    const days = [0, 1, 2, 3, 4].map((day) =>
      [1, 2, 3, 4, 5, 6].map((n) => stop(3000 + day * 10 + n, 'x')),
    );
    expect(encode({ ...trip, days }).length).toBeLessThan(150);
  });

  it('says what is too much for it', () => {
    const places = Array.from({ length: MAX_PLACES + 1 }, (_, i) => stop(i + 1, 'x'));
    expect(encodeTrip({ ...trip, days: [places] }, false)).toEqual({ limit: 'places' });
    const most = encode({ ...trip, days: [places.slice(1)] });
    expect(decodeTrip(CITY, most)).toMatchObject({ days: at([places.slice(1).map((p) => p.id)]) });
    const long = { ...trip, notes: { 73: '가'.repeat(2000) } };
    expect(encodeTrip(long, true)).toEqual({ limit: 'notes' });
    expect(encodeTrip(long, false)).toHaveProperty('code');
  });

  it('is broken wherever it was cut off, and for another city', () => {
    const code = encode(trip, true);
    for (let end = 0; end < code.length; end++) {
      expect(decodeTrip(CITY, code.slice(0, end))).toBe('broken');
    }
    expect(decodeTrip(CITY, code.replace('21-', '22-'))).toBe('broken');
    expect(decodeTrip('다른시', code)).toBe('broken');
  });

  it('tells a later format from a broken one', () => {
    expect(decodeTrip(CITY, '4.whatever~comes')).toBe('newer');
    expect(decodeTrip(CITY, '<script>')).toBe('broken');
  });

  it.each([
    ['no place', forge('0', '')],
    ['an empty day', forge('0', '1__2')],
    ['a place twice', forge('0', '1-2_1')],
    ['an ID that is none', forge('0', '1-<b>')],
    ['an ID beyond those of the API', forge('0', 'zzzzzz')],
    ['a prototype key', forge('0', '__proto__')],
    [
      'too many places',
      forge('0', Array.from({ length: 81 }, (_, i) => (i + 1).toString(36)).join('-')),
    ],
    ['a day that does not exist', forge('20270230', '1')],
    ['notes that are no list', forge('0', '1', btoa('{"a":1}').replaceAll('=', ''))],
    ['notes that are no JSON', forge('0', '1', '!!!')],
    ['more parts', `${forge('0', '1')}.1`],
  ])('is not read with %s, even when the check fits', (_, code) => {
    expect(decodeTrip(CITY, code)).toBe('broken');
  });

  it('takes from the notes what is hidden, and leaves out what is no text', () => {
    const notes = btoa(JSON.stringify(['a\u0000b', 3])).replaceAll('=', '');
    expect(decodeTrip(CITY, forge('0', '1-2-3', notes))).toMatchObject({ notes: { 1: 'ab' } });
    const turned = { ...trip, notes: { 73: 'x\u202egpj', 5: ' ' } };
    expect(decodeTrip(CITY, encode(turned, true))).toMatchObject({ notes: { 73: 'xgpj' } });
  });

  it('keeps the days that have no place yet, in a version of its own', () => {
    const [first = [], second = []] = trip.days;
    const code = encode({ ...trip, days: [[], first, [], second, []] }, true);
    expect(code).toMatch(/^3\.20261230\.0_21-2t0_0_5_0\.[\w-]+\.[\w-]+\.[0-9a-z]+$/);
    expect(decodeTrip(CITY, code)).toEqual({
      days: at([[], [73, 3636], [], [5], []]),
      date: '2026-12-30',
      notes: trip.notes,
    });
    for (let end = 0; end < code.length; end++) {
      expect(decodeTrip(CITY, code.slice(0, end))).toBe('broken');
    }
    // Neither in the versions before nor without a date
    expect(decodeTrip(CITY, forge('20261230', '1_0_2'))).toBe('broken');
  });

  const several: Trip = {
    ...trip,
    days: [[stop(1, '성'), stop(2, '절', { city: '교토' }), stop(3, '역')], [stop(4, '섬')]],
    notes: { 2: '9시' },
  };

  it('says where the places are when they are in several cities', () => {
    const result = encodeTrip(several, true);
    expect(result).toMatchObject({ city: CITY });
    const code = encode(several, true);
    expect(code).toMatch(/^2\.20261230\.1-2-3_4\.[\w-]+\.[\w-]+\.[0-9a-z]+$/);
    expect(decodeTrip(CITY, code)).toEqual({
      days: [
        [
          { id: 1, city: CITY },
          { id: 2, city: '교토' },
          { id: 3, city: CITY },
        ],
        [{ id: 4, city: CITY }],
      ],
      date: '2026-12-30',
      notes: { 2: '9시' },
    });
    for (let end = 0; end < code.length; end++) {
      expect(decodeTrip(CITY, code.slice(0, end))).toBe('broken');
    }
  });

  it('opens a link that was sent before trips had several cities', () => {
    // Made by the version before: never change it.
    expect(decodeTrip('오사카', '1.20270301.w-9x_k.0.au9fmj')).toMatchObject({
      days: at([[32, 357], [20]], '오사카'),
      date: '2027-03-01',
    });
  });

  const runs = (value: unknown) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '');

  it.each([
    ['too few cities', runs([['a', 1]])],
    ['too many', runs([['a', 3]])],
    [
      'a count that is none',
      runs([
        ['a', 1.5],
        ['b', 0.5],
      ]),
    ],
    [
      'a negative count',
      runs([
        ['a', 3],
        ['b', -1],
      ]),
    ],
    ['no name', runs([[' ', 2]])],
    ['a name that is no text', runs([[7, 2]])],
    ['a hidden character', runs([['a\u202e', 2]])],
    ['an endless name', runs([['a'.repeat(41), 2]])],
    ['no list', runs({ a: 2 })],
    ['nothing', ''],
  ])('is not read with %s for the cities', (_, cities) => {
    expect(decodeTrip(CITY, forge('0', '1-2', '0', runs([['a', 2]])))).toMatchObject({
      days: at([[1, 2]], 'a'),
    });
    expect(decodeTrip(CITY, forge('0', '1-2', '0', cities))).toBe('broken');
  });
});
