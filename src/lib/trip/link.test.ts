import { describe, expect, it } from 'vitest';
import { pin } from '../../test/fixtures';
import { MAX_PLACES, decodeTrip, encodeTrip } from './link';
import type { Trip } from './types';
import { EMPTY_TRIP } from './types';

const CITY = '가상시';
const trip: Trip = {
  ...EMPTY_TRIP,
  days: [[pin(73, '탑'), pin(3636, '공원')], [pin(5, '시장')]],
  date: '2026-12-30',
  notes: { 73: '9시부터 <b>예약</b>\nhttps://tower.example', 5: '무료 🎟' },
  companion: 'parents',
  answer: '받은 답',
};
const encode = (of: Trip = trip, withNotes = false) => {
  const result = encodeTrip(CITY, of, withNotes);
  if ('limit' in result) throw new Error(result.limit);
  return result.code;
};
/** As someone would who knows how the check is made */
function forge(date: string, places: string, notes = '0') {
  const body = `1.${date}.${places}.${notes}`;
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(CITY + body)) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return `${body}.${(hash >>> 0).toString(36)}`;
}

describe('the link of a route', () => {
  it('has the days, the places and the date, and notes only when asked', () => {
    const shared = { days: [[73, 3636], [5]], date: '2026-12-30' };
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
      [1, 2, 3, 4, 5, 6].map((n) => pin(3000 + day * 10 + n, 'x')),
    );
    expect(encode({ ...trip, days }).length).toBeLessThan(150);
  });

  it('says what is too much for it', () => {
    const places = Array.from({ length: MAX_PLACES + 1 }, (_, i) => pin(i + 1, 'x'));
    expect(encodeTrip(CITY, { ...trip, days: [places] }, false)).toEqual({ limit: 'places' });
    const most = encode({ ...trip, days: [places.slice(1)] });
    expect(decodeTrip(CITY, most)).toMatchObject({ days: [places.slice(1).map((p) => p.id)] });
    const long = { ...trip, notes: { 73: '가'.repeat(2000) } };
    expect(encodeTrip(CITY, long, true)).toEqual({ limit: 'notes' });
    expect(encodeTrip(CITY, long, false)).toHaveProperty('code');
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
    expect(decodeTrip(CITY, '2.whatever~comes')).toBe('newer');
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
});
