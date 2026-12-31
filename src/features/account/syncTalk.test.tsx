import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '../../components/install/login';
import { hideToast } from '../../components/toast';
import { ToastView } from '../../components/ToastView';
import { saveDevice, writeAccount, writeSlot, hashOf } from '../../lib/trip/storage';
import { getTrips, updateTrip, updateTrips } from '../../lib/trip/store';
import { startSync } from '../../lib/trip/sync';
import type { Trip } from '../../lib/trip/types';
import { EMPTY_TRIP } from '../../lib/trip/types';
import { stop } from '../../test/fixtures';
import { startServer } from '../../test/tripServer';
import { askToPick, donePicking } from './pick';
import { SyncTalk } from './SyncTalk';

type Server = ReturnType<typeof startServer>;

const trip = (id: string, over: Partial<Trip> = {}): Trip => ({
  ...EMPTY_TRIP,
  id,
  name: id,
  days: [[stop(1, 'a')]],
  ...over,
});
/** What another device or an earlier login has changed reaches the open tab. */
const tellStorage = () => window.dispatchEvent(new StorageEvent('storage'));
const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
let end = () => {};

/** Logged in, with these trips here and on the server */
function logIn(server: Server, ...trips: Trip[]) {
  trips.forEach(server.save);
  writeAccount({ accountId: 1, isLoggedIn: true });
  const synced = trips.map((t) => {
    const { rev = 0 } = server.docs.get(t.id) ?? {};
    return [t.id, { rev, hash: hashOf(t) }] as const;
  });
  writeSlot(1, { trips, currentId: trips[0]?.id ?? '', synced: Object.fromEntries(synced) });
  tellStorage();
}

async function begin() {
  end = startSync();
  render(
    <>
      <SyncTalk isAway={false} />
      <ToastView />
    </>,
  );
  await wait(600);
}

/** After more than a minute in another app */
async function comeBack() {
  const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  fireEvent(document, new Event('visibilitychange'));
  await wait(61_000);
  state.mockReturnValue('visible');
  fireEvent(document, new Event('visibilitychange'));
  await wait(600);
}

const change = (id: string, over: Partial<Trip>) => {
  act(() => {
    updateTrip(
      over,
      getTrips().trips.find((t) => t.id === id),
    );
  });
};
const names = () =>
  getTrips()
    .trips.map(({ name }) => name)
    .sort();
const dialog = () => screen.queryByRole('dialog');
const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await wait(600);
};
const choose = (name: RegExp) => {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name }));
};
const said = () => screen.getByRole('status').textContent;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  tellStorage();
  vi.spyOn(login, 'isAvailable').mockReturnValue(true);
});
afterEach(() => {
  act(() => {
    end();
    hideToast();
    donePicking();
    localStorage.clear();
    tellStorage();
  });
  end = () => {};
});

const HERE = '오사카 (이 기기에서 고침)';

/** One trip, changed on another device and here before this one has heard of it */
async function clash() {
  const server = startServer();
  logIn(server, trip('o', { name: '오사카' }));
  await begin();
  server.save(trip('o', { name: '오사카', days: [[stop(1, 'a'), stop(2, 'b')]] }));
  change('o', { days: [[stop(1, 'a'), stop(3, 'c'), stop(4, 'd')]] });
  await wait(4000);
  return server;
}
const places = () => getTrips().trips.map((t) => [t.name, t.days.flat().length]);

describe('the question after a conflict', () => {
  it('names the trip and tells the two apart', async () => {
    await clash();
    expect(
      screen.getByRole('heading', { name: "'오사카' 일정을 두 기기에서 다르게 고쳤어요" }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /둘 다 남기기/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /이 기기에서 고친.*3곳/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /다른 기기에서 고친.*2곳/ })).toBeInTheDocument();
    expect(screen.getByText(/^여기에만 있는 곳: c, d$/)).toBeInTheDocument();
    expect(screen.getByText(/^여기에만 있는 곳: b$/)).toBeInTheDocument();
  });

  it.each([
    [
      /둘 다/,
      '둘 다 남겼어요',
      [
        ['오사카', 2],
        [HERE, 3],
      ],
    ],
    [/이 기기에서/, '고른 일정을 남겼어요', [['오사카', 3]]],
    [/다른 기기에서/, '고른 일정을 남겼어요', [['오사카', 2]]],
  ] as const)('keeps what is chosen with %s, and can take it back', async (name, text, left) => {
    const server = await clash();
    choose(name);
    await press('이대로 남기기');
    expect(dialog()).toBeNull();
    expect(said()).toContain(text);
    expect(places()).toEqual(left);
    await wait(4000);
    expect(server.docs.size).toBe(left.length);
    await press('되돌리기');
    expect(places()).toEqual([
      ['오사카', 2],
      ['오사카', 3],
    ]);
    expect(dialog()).toBeInTheDocument();
    await wait(4000);
    expect(server.docs.size).toBe(2);
  });

  it('keeps both when it is closed', async () => {
    await clash();
    await press('닫기');
    expect(dialog()).toBeNull();
    expect(names()).toEqual(['오사카', HERE]);
  });

  it('waits until another window has closed', async () => {
    const other = document.body.appendChild(document.createElement('dialog'));
    other.setAttribute('open', '');
    const server = startServer();
    logIn(server, trip('o', { name: '오사카' }));
    await begin();
    server.save(trip('o', { name: '오사카', days: [[stop(2, 'b')]] }));
    change('o', { days: [[stop(3, 'c')]] });
    await wait(4000);
    expect(screen.queryByRole('heading')).toBeNull();
    other.remove();
    // The exchange takes what it has put off, and the question follows.
    await wait(4000);
    await wait(600);
    expect(screen.getByRole('heading')).toBeInTheDocument();
  });
});

describe('news of the exchange', () => {
  it.each([
    [['a'], "다른 기기에서 지운 'b' 일정을 여기서도 뺐어요."],
    [[], '다른 기기에서 지운 일정 2개를 여기서도 뺐어요.'],
  ])('brings back what was deleted there', async (kept, text) => {
    const server = startServer();
    logIn(server, ...[...kept, 'b', ...(kept.length ? [] : ['c'])].map((id) => trip(id)));
    await begin();
    const all = names();
    act(() => {
      server.remove('b');
      server.remove('c');
    });
    await comeBack();
    expect(said()).toContain(text);
    await press('되돌리기');
    await wait(4000);
    expect(names()).toEqual(all);
    expect(server.names()).toEqual(all);
  });

  it('says that a change here has saved a trip that was deleted there', async () => {
    const server = startServer();
    logIn(server, trip('a'));
    await begin();
    server.remove('a');
    change('a', { answer: '여기' });
    await comeBack();
    expect(said()).toContain(
      "'a' 일정은 다른 기기에서 지웠지만, 여기서 고친 내용이 있어 계정에 다시 저장했어요.",
    );
    await press('확인');
    expect(said()).toBe('');
  });

  it('says that a trip deleted here was changed there', async () => {
    const server = startServer();
    logIn(server, trip('a'), trip('b'));
    await begin();
    server.save(trip('b', { answer: '저기' }));
    act(() => {
      updateTrips({ trips: [trip('a')] });
    });
    await wait(4000);
    await comeBack();
    expect(said()).toContain(
      "'b' 일정은 여기서 지웠지만, 다른 기기에서 고친 내용이 있어 남겨 뒀어요.",
    );
    expect(names()).toEqual(['a', 'b']);
  });

  /** Logged in, but the trips of the account have not come yet */
  async function comeLate(server: Server) {
    saveDevice({ trips: [trip('여기')], currentId: '여기' });
    writeAccount({ accountId: 1, isLoggedIn: true });
    tellStorage();
    await begin();
    await wait(4000);
    return server;
  }

  it('says how many trips the empty account took', async () => {
    await comeLate(startServer());
    expect(said()).toContain('이 기기의 일정 1개를 계정에 저장했어요.');
    expect(dialog()).toBeNull();
  });

  it('asks about the trips of this device if the account has some', async () => {
    const server = startServer();
    server.save(trip('저기'));
    await comeLate(server);
    expect(
      screen.getByRole('heading', { name: '이 기기의 일정도 계정에 저장할까요?' }),
    ).toBeInTheDocument();
  });
});

describe('choosing the trips of this device', () => {
  async function ask() {
    const server = startServer();
    saveDevice({ trips: [trip('파리'), trip('봄', { days: [] })], currentId: '파리' });
    logIn(server, trip('교토'));
    await begin();
    act(() => {
      askToPick(1);
    });
    await wait(600);
    return server;
  }

  it('has all of them chosen at first', async () => {
    const server = await ask();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    boxes.forEach((box) => {
      expect(box).toBeChecked();
    });
    await press('2개 저장하기');
    expect(said()).toContain('일정 2개를 계정에 저장했어요');
    await wait(4000);
    expect(server.names()).toEqual(['교토', '봄', '파리']);
  });

  it('takes only the chosen ones', async () => {
    const server = await ask();
    fireEvent.click(screen.getByRole('checkbox', { name: /파리/ }));
    await press('1개 저장하기');
    await wait(4000);
    expect(server.names()).toEqual(['교토', '봄']);
    expect(localStorage.getItem('aurora-trips-v3')).toContain('파리');
  });

  it('cannot take none', async () => {
    await ask();
    screen.getAllByRole('checkbox').forEach((box) => fireEvent.click(box));
    expect(screen.getByRole('button', { name: '저장하기' })).toBeDisabled();
  });

  it.each(['저장하지 않기', '닫기'])('leaves them on the device with %s', async (name) => {
    const server = await ask();
    await press(name);
    expect(dialog()).toBeNull();
    expect(said()).toContain('이 기기의 일정은 계정 메뉴에서 볼 수 있어요');
    await wait(4000);
    expect(server.names()).toEqual(['교토']);
  });
});
