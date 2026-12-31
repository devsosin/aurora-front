import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stop } from '../../test/fixtures';
import {
  beginAccount,
  changeAccountTrips,
  deviceTrips,
  endLogin,
  leaveAccount,
  moveToAccount,
  openAccount,
  readAccountTrips,
  readDoc,
  unsentTrips,
  whyStay,
} from './slots';
import { docOf, hashOf, loadTrips, readAccount, saveTrips } from './storage';
import { getTrips, undoTo, updateTrip, updateTrips } from './store';
import type { Slot } from './storage';
import type { Trip } from './types';
import { EMPTY_TRIP } from './types';

const DEVICE = 'aurora-trips-v3';
const SLOT = 'aurora-account-trips:1';
const trip = (id: string, over: Partial<Trip> = {}): Trip => ({
  ...EMPTY_TRIP,
  id,
  days: [[stop(1, 'a')]],
  ...over,
});
const onServer = (...trips: Trip[]) => trips.map((t) => ({ id: t.id, rev: 4, doc: docOf(t) }));
const names = (trips: Trip[]) => trips.map(({ name, id }) => name || id).sort();
const shown = () => names(getTrips().trips);
const stored = (key: string) => localStorage.getItem(key) ?? '';
const slotOf = (accountId: number) => {
  const slot = readAccountTrips(accountId);
  if (!slot) throw new Error('no place');
  return slot;
};
/** Every trip in this browser, wherever it is */
const everywhere = () =>
  Object.keys(localStorage)
    .map((key) => stored(key))
    .join();
const otherTab = (key: string) => window.dispatchEvent(new StorageEvent('storage', { key }));
const fullFor = (isFull: (key: string) => boolean) => {
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const setItem = Storage.prototype.setItem;
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key: string,
    value: string,
  ) {
    if (isFull(key)) throw new Error('full');
    setItem.call(this, key, value);
  });
};
const allSent = (accountId: number) =>
  changeAccountTrips(accountId, (slot) => ({
    ...slot,
    synced: Object.fromEntries(slot.trips.map((t) => [t.id, { rev: 1, hash: hashOf(t) }])),
  }));

beforeEach(() => {
  updateTrips({ trips: [trip('a'), trip('b')], currentId: 'a' });
});

it('leaves no trace without a login', () => {
  expect(Object.keys(localStorage)).toEqual([DEVICE]);
  expect(stored(DEVICE)).toBe(JSON.stringify({ version: 3, ...getTrips() }));
});

describe('the first login', () => {
  it('moves all trips into an empty account', () => {
    expect(beginAccount(1)).toEqual({ unsentOfOther: 0 });
    expect(shown()).toEqual(['a', 'b']); // Those of the device, until the list has come
    expect(openAccount(1, [])).toEqual({ moved: 2, waiting: 0 });
    expect(shown()).toEqual(['a', 'b']);
    expect(getTrips().currentId).toBe('a');
    expect(deviceTrips(1)).toEqual([]);
    expect(unsentTrips(slotOf(1))).toHaveLength(2);
  });

  it('lets the user choose if the account has trips', () => {
    beginAccount(1);
    expect(openAccount(1, onServer(trip('x')))).toEqual({ moved: 0, waiting: 2 });
    expect(shown()).toEqual(['x']);
    expect(unsentTrips(slotOf(1))).toEqual([]);
    expect(moveToAccount(1, ['b'])).toBe(1);
    expect(shown()).toEqual(['b', 'x']);
    expect(names(deviceTrips(1))).toEqual(['a']);
  });

  it('keeps both of two trips with one ID, and one of two that are the same', () => {
    beginAccount(1);
    const server = onServer(trip('a', { opened: 9 }), trip('b', { name: 'other b' }));
    expect(openAccount(1, server)).toEqual({ moved: 0, waiting: 1 });
    expect(moveToAccount(1, ['a', 'b'])).toBe(2);
    expect(getTrips().trips.map((t) => t.name || t.id)).toEqual([
      'a',
      'other b',
      expect.stringMatching(/^[0-9a-f]{24}$/),
    ]);
    expect(deviceTrips(1)).toEqual([]);
  });

  it('leaves the trips where they are when there is no room', () => {
    beginAccount(1);
    const before = stored(DEVICE);
    const full = fullFor((key) => key === SLOT);
    expect(openAccount(1, [])).toBeNull();
    full.mockRestore();
    expect(stored(DEVICE)).toBe(before);
    expect(shown()).toEqual(['a', 'b']);
    expect(openAccount(1, [])).toEqual({ moved: 2, waiting: 0 });
  });

  it('first keeps what was only in the memory', () => {
    const full = fullFor(() => true);
    expect(updateTrip({ name: 'new', days: [[stop(2, 'b')]] }, EMPTY_TRIP)).toBe(false);
    expect(beginAccount(1)).toBeNull();
    full.mockRestore();
    expect(beginAccount(1)).not.toBeNull();
    expect(openAccount(1, [])?.moved).toBe(3);
    expect(shown()).toEqual(['a', 'b', 'new']);
  });

  it('does nothing without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    fullFor(() => true);
    expect(beginAccount(1)).toBeNull();
    expect(openAccount(1, [])).toBeNull();
    expect(shown()).toEqual(['a', 'b']);
  });

  it('does not touch what a newer app has written', () => {
    const newer = '{"version":4,"trips":[{"id":"n"}]}';
    localStorage.setItem(DEVICE, newer);
    localStorage.setItem('aurora-trips-v2', JSON.stringify({ version: 2, trips: [trip('old')] }));
    otherTab(DEVICE);
    beginAccount(1);
    openAccount(1, []);
    expect(stored(DEVICE)).toBe(newer);
    localStorage.setItem(SLOT, newer);
    expect(openAccount(1, [])).toBeNull();
    expect(whyStay(1, 'forget')).toBe('unsent');
    expect(stored(SLOT)).toBe(newer);
  });
});

describe('the end of a login', () => {
  beforeEach(() => {
    beginAccount(1);
    openAccount(1, []);
  });

  it('keeps nothing of the account here once everything is sent', () => {
    allSent(1);
    expect(leaveAccount(1, 'forget')).toBe(true);
    expect(shown()).toEqual([]);
    expect(everywhere()).not.toContain('"id":"a"');
    expect(readAccount()).toBeNull();
  });

  it('does not forget what the server does not have', () => {
    allSent(1);
    updateTrip({ name: 'changed' });
    expect(whyStay(1, 'forget')).toBe('unsent');
    expect(leaveAccount(1, 'forget')).toBe(false);
    expect(shown()).toEqual(['b', 'changed']);
    expect(leaveAccount(1, 'forget unsent')).toBe(true);
    expect(shown()).toEqual([]);
  });

  it('moves the trips to the device, and asks before they go into another account', () => {
    expect(leaveAccount(1, 'keep')).toBe(true);
    expect(shown()).toEqual(['a', 'b']);
    expect(localStorage.getItem(SLOT)).toBeNull();
    beginAccount(2);
    expect(openAccount(2, [])).toEqual({ moved: 0, waiting: 2 });
    expect(shown()).toEqual([]);
    expect(names(deviceTrips(2))).toEqual(['a', 'b']);
  });

  it('keeps both if the device has another one with the same ID', () => {
    // A tab with the old app
    const old = { version: 3, trips: [trip('a', { name: 'old a' }), trip('b')], currentId: 'a' };
    localStorage.setItem(DEVICE, JSON.stringify(old));
    updateTrip({ name: 'new a' });
    expect(leaveAccount(1, 'keep')).toBe(true);
    expect(shown()).toEqual(['b', 'new a', 'old a']);
    beginAccount(2);
    expect(openAccount(2, [])).toEqual({ moved: 0, waiting: 3 });
  });

  it.each(['aurora-account-trips:copy', 'aurora-trips-from', DEVICE])(
    'stays when there is no room for %s',
    (key) => {
      const full = fullFor((k) => k === key);
      expect(leaveAccount(1, 'keep')).toBe(false);
      full.mockRestore();
      expect(shown()).toEqual(['a', 'b']);
      expect(readAccount()).toEqual({ accountId: 1, isLoggedIn: true });
      expect(localStorage.getItem('aurora-account-trips:copy')).toBeNull();
    },
  );

  it('changes nothing for the user when it ends by itself', () => {
    endLogin(1);
    expect(readAccount()).toEqual({ accountId: 1, isLoggedIn: false, isUntold: true });
    updateTrip({ name: 'later' });
    expect(shown()).toEqual(['b', 'later']);
    beginAccount(1);
    expect(shown()).toEqual(['b', 'later']);
    expect(openAccount(1, onServer(trip('x')))).toEqual({ moved: 0, waiting: 0 });
    expect(shown()).toEqual(['b', 'later']);
  });

  it('hides the trips from another account and brings them back', () => {
    allSent(1);
    updateTrip({ name: 'unsent' });
    endLogin(1);
    expect(beginAccount(2)).toEqual({ unsentOfOther: 1 });
    expect(shown()).toEqual([]);
    expect(openAccount(2, [])).toEqual({ moved: 0, waiting: 0 });
    updateTrip({ name: 'of 2', days: [[stop(5, 'e')]] });
    allSent(2);
    expect(leaveAccount(1, 'forget unsent')).toBe(false); // Not the one that is logged in
    expect(leaveAccount(2, 'forget')).toBe(true);
    expect(shown()).toEqual([]);
    beginAccount(1);
    expect(shown()).toEqual(['b', 'unsent']);
  });
});

describe('another tab', () => {
  it('that has not heard of the login writes to the device', () => {
    const before = getTrips();
    localStorage.setItem('aurora-account', '{"accountId":1,"isLoggedIn":true}');
    localStorage.setItem(SLOT, JSON.stringify({ version: 3, trips: [trip('x')], currentId: '' }));
    expect(saveTrips(before)).toBe(true);
    expect(stored(SLOT)).not.toContain('"id":"a"');
    otherTab(SLOT);
    expect(shown()).toEqual(['x']);
  });

  it('that has not heard of the logout writes nothing to the device', () => {
    beginAccount(1);
    openAccount(1, []);
    localStorage.removeItem('aurora-account');
    localStorage.removeItem(SLOT);
    expect(updateTrip({ name: 'late' })).toBe(false);
    expect(stored(DEVICE)).not.toContain('late');
    otherTab(SLOT);
    expect(shown()).toEqual([]);
  });
});

describe('an old list', () => {
  /** What the exchange with the server does in another tab */
  const elsewhere = (change: (slot: Slot) => Slot) => {
    localStorage.setItem(SLOT, JSON.stringify({ version: 3, ...change(slotOf(1)) }));
  };
  const received = (slot: Slot, ...trips: Trip[]): Slot => ({
    ...slot,
    trips: [...slot.trips.filter(({ id }) => !trips.some((t) => t.id === id)), ...trips],
    synced: {
      ...slot.synced,
      ...Object.fromEntries(trips.map((t) => [t.id, { rev: 9, hash: hashOf(t) }])),
    },
  });
  beforeEach(() => {
    beginAccount(1);
    openAccount(1, onServer(trip('x'), trip('y')));
  });

  it('does not delete or revert what has come since', () => {
    elsewhere((slot) => received(slot, trip('y', { name: 'new y' }), trip('z')));
    expect(updateTrip({ name: 'my x' }, trip('x'))).toBe(true);
    expect(shown()).toEqual(['my x', 'new y', 'z']);
    expect(updateTrip({ name: 'my x 2' }, trip('x'))).toBe(true);
    expect(shown()).toEqual(['my x 2', 'new y', 'z']);
    expect(unsentTrips(slotOf(1)).map(({ id }) => id)).toEqual(['x']);
  });

  it('keeps the old revision of a trip that both have changed', () => {
    elsewhere((slot) => received(slot, trip('x', { name: 'their x' })));
    updateTrip({ name: 'my x' }, trip('x'));
    expect(shown()).toEqual(['my x', 'y']);
    expect(slotOf(1).synced.x?.rev).toBe(4);
  });

  it('keeps both when the server has neither', () => {
    elsewhere((slot) => ({ ...slot, trips: [trip('x', { name: 'their x' }), trip('y')] }));
    updateTrip({ name: 'my x' }, trip('x'));
    expect(shown()).toEqual(['my x', 'their x', 'y']);
  });

  it('deletes only what has not changed since', () => {
    elsewhere((slot) => received(slot, trip('x', { name: 'their x' })));
    updateTrips({ trips: [], currentId: '' });
    expect(shown()).toEqual(['their x']);
    expect(Object.keys(slotOf(1).synced).sort()).toEqual(['x', 'y']);
  });

  it('from a full browser is merged when there is room, and stays in sight until then', () => {
    const full = fullFor((key) => key === SLOT);
    expect(updateTrip({ name: 'my x' }, trip('x'))).toBe(false);
    endLogin(1);
    otherTab(SLOT);
    expect(shown()).toEqual(['my x', 'y']);
    full.mockRestore();
    elsewhere((slot) => received(slot, trip('z')));
    otherTab(SLOT);
    expect(shown()).toEqual(['my x', 'y', 'z']);
    expect(names(slotOf(1).trips)).toEqual(['my x', 'y', 'z']);
  });

  it('comes back with undo only for the trip that was changed', () => {
    const old = getTrips();
    updateTrip({ name: 'my x' }, trip('x'));
    const undo = undoTo(old);
    changeAccountTrips(1, (slot) => received(slot, trip('y', { name: 'new y' }), trip('z')));
    undo();
    expect(shown()).toEqual(['new y', 'x', 'z']);
  });

  it('brings a deleted trip back, but not over a newer one', () => {
    const old = getTrips();
    updateTrips({ trips: [], currentId: '' });
    const undo = undoTo(old);
    changeAccountTrips(1, (slot) => received(slot, trip('y', { name: 'new y' })));
    undo();
    expect(shown()).toEqual(['new y', 'x']);
  });

  it('does not come back into another place', () => {
    const old = getTrips();
    updateTrip({ name: 'my x' }, trip('x'));
    const undo = undoTo(old);
    leaveAccount(1, 'forget unsent');
    undo();
    expect(shown()).toEqual(['a', 'b']);
  });
});

it.each(['login', 'logout'])('asks for trips made before a place opened, after a %s', (next) => {
  beginAccount(1); // The list of the server does not come.
  updateTrip({ name: 'of 1' });
  if (next === 'logout') expect(leaveAccount(1, 'forget')).toBe(true);
  beginAccount(2);
  expect(openAccount(2, [])).toEqual({ moved: 0, waiting: 2 });
});

it('sets a broken place aside, and shows the device until the server has answered', () => {
  beginAccount(1);
  openAccount(1, []);
  localStorage.setItem(SLOT, '{cut off');
  otherTab(SLOT);
  expect(shown()).toEqual([]);
  expect(whyStay(1, 'forget')).toBe('unsent');
  const full = fullFor((key) => key.includes('unread'));
  expect(openAccount(1, onServer(trip('x')))).toBeNull();
  full.mockRestore();
  expect(openAccount(1, onServer(trip('x')))).toEqual({ moved: 0, waiting: 0 });
  expect(shown()).toEqual(['x']);
  expect(stored('aurora-trips-v3-unread:1')).toBe('{cut off');
});

it('does not take a broken trip for a deleted one', () => {
  beginAccount(1);
  openAccount(1, onServer(trip('x'), trip('y'), trip('z')));
  changeAccountTrips(1, (slot) => ({ ...slot, trips: slot.trips.slice(1) }));
  expect(Object.keys(slotOf(1).synced)).toEqual(['x', 'y', 'z']);
  localStorage.setItem(SLOT, stored(SLOT).replace(/\{"id":"y".*?"opened":0\}/, '7'));
  expect(names(slotOf(1).trips)).toEqual(['z']);
  expect(Object.keys(slotOf(1).synced)).toEqual(['z']);
});

it('keeps what the server had of a trip while the user changes it', () => {
  beginAccount(1);
  openAccount(1, onServer(trip('x')));
  updateTrip({ name: 'changed' }, trip('x'));
  const slot = slotOf(1);
  expect(slot.synced.x).toEqual({ rev: 4, hash: hashOf(trip('x')) });
  expect(unsentTrips(slot)).toHaveLength(1);
});

it('sees the same trip in a document with other keys first, and when it was only opened', () => {
  const full = trip('x', { notes: { 1: 'n' }, date: '2027-01-02', name: '봄' });
  const mixed = Object.fromEntries(Object.entries(docOf(full)).reverse());
  expect(hashOf(readDoc({ id: 'x', doc: mixed }) ?? trip('y'))).toBe(hashOf(full));
  expect(hashOf({ ...full, opened: 77 })).toBe(hashOf(full));
  expect(hashOf({ ...full, name: '봄날' })).not.toBe(hashOf(full));
  expect(docOf(full)).not.toHaveProperty('opened');
});

it.each([null, [], { v: 4, days: [] }, { days: [] }])('does not read %j as a trip', (doc) => {
  expect(readDoc({ id: 'x', doc })).toBeNull();
  // It counts as a trip of the account all the same.
  beginAccount(1);
  expect(openAccount(1, [{ id: 'x', rev: 1, doc }])).toEqual({ moved: 0, waiting: 2 });
  expect(loadTrips().trips).toEqual([]);
  expect(readAccountTrips(1)?.synced).toEqual({});
});
