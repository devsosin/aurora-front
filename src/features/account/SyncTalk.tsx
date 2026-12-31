// What the exchange with the account has to say or to ask, one thing after the other, and only while
// no window is open and nothing is being typed. Also that the server has ended the login.
import { useEffect, useRef, useState } from 'react';
import { login } from '../../components/install/login';
import type { Toast } from '../../components/toast';
import { hideToast, showNews, showToast, useToast } from '../../components/toast';
import { isBusy } from '../../lib/trip/busy';
import { tripName } from '../../lib/trip/cities';
import { deviceTrips, takeLoginEnd } from '../../lib/trip/slots';
import { saveUnsaved } from '../../lib/trip/storage';
import { getTrips, useAccount } from '../../lib/trip/store';
import type { News } from '../../lib/trip/receive';
import { bringBack, dismiss, useSync } from '../../lib/trip/sync';
import type { Trip } from '../../lib/trip/types';
import { ConflictDialog } from './ConflictDialog';
import { LOGIN_ENDED, LOGIN_ENDED_UNKEPT } from './messages';
import { askToPick, donePicking, useAskedToPick } from './pick';
import { PickDialog } from './PickDialog';

/** Nothing says when a window has closed or the typing has ended. */
const LOOK_AGAIN_MS = 500;

/** `isAway` on a screen of the login: it all waits until one has left it. */
export function SyncTalk({ isAway }: { isAway: boolean }) {
  const account = useAccount();
  const { conflicts, news } = useSync();
  const asked = useAskedToPick();
  const toast = useToast();
  const [look, setLook] = useState(0);
  /** The window that is open: a conflict, or the choice of trips. It stays until answered. */
  const [open, setOpen] = useState<object | 'pick' | null>(null);
  /** The news in the toast, to be dismissed when that has gone */
  const told = useRef<{ news: News; toast: Toast | null } | null>(null);
  const isOn = login.isAvailable() && !isAway && account?.isLoggedIn === true;
  const isPicking = asked !== null && asked === account?.accountId;
  const conflict = conflicts.find((one) => one === open);
  const isOpen = conflict !== undefined || (open === 'pick' && isPicking);
  const hasEnded = login.isAvailable() && !isAway && account?.isUntold === true;
  const isWaiting =
    hasEnded || (isOn && (news.length > 0 || (!isOpen && (conflicts.length > 0 || isPicking))));

  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(() => {
      setLook((count) => count + 1);
    }, LOOK_AGAIN_MS);
    return () => {
      clearInterval(timer);
    };
  }, [isWaiting]);

  useEffect(() => {
    // On the way to the next login, or back already: it has done its job.
    const isSaid = toast?.text === LOGIN_ENDED || toast?.text === LOGIN_ENDED_UNKEPT;
    if (isSaid && (isAway || account?.isLoggedIn)) hideToast();
    // A tab that is not looked at leaves it to one that is.
    if (!hasEnded || toast || isBusy() || document.visibilityState === 'hidden') return;
    if (!takeLoginEnd()) return;
    showNews(saveUnsaved() ? LOGIN_ENDED : LOGIN_ENDED_UNKEPT, {
      label: '로그인',
      run: () => {
        login.open(() => undefined);
      },
    });
  }, [hasEnded, isAway, toast, look, account]);

  useEffect(() => {
    const shown = told.current;
    if (shown) {
      // The first time it is seen here
      shown.toast ??= toast;
      if (toast && toast === shown.toast) return;
      told.current = null;
      dismiss(shown.news);
      return;
    }
    const next = news[0];
    if (!isOn || !next) return;
    if (next.kind === 'opened') {
      // Nothing to press: it is said after whatever is there.
      if (next.waiting > 0 && deviceTrips(account.accountId).length > 0) {
        askToPick(account.accountId);
      }
      if (next.moved === 0) {
        dismiss(next);
        return;
      }
    }
    if (toast || isBusy()) return;
    told.current = { news: next, toast: null };
    tell(next);
  }, [isOn, news, toast, look, account]);

  useEffect(() => {
    const next = conflicts[0] ?? (isPicking ? 'pick' : null);
    if (!isOn || isOpen || !next) return;
    // After the windows of this moment are in the page
    const timer = setTimeout(() => {
      if (!isBusy()) setOpen(next);
    });
    return () => {
      clearTimeout(timer);
    };
  }, [isOn, isOpen, isPicking, conflicts, look]);

  if (!isOn) return null;
  if (conflict) return <ConflictDialog conflict={conflict} />;
  if (open !== 'pick' || !isPicking) return null;
  return (
    <PickDialog
      accountId={asked}
      onDone={() => {
        setOpen(null);
        donePicking();
      }}
    />
  );
}

/** `'파리' 일정` or `일정 2개` */
function namesOf(trips: (Trip | undefined)[]) {
  const all = getTrips().trips;
  const [first] = trips;
  return trips.length === 1 && first ? `'${tripName(first, all)}' 일정` : `일정 ${trips.length}개`;
}

const here = (ids: string[]) => ids.map((id) => getTrips().trips.find((trip) => trip.id === id));

/** 은 or 는 after what `namesOf` says */
const topic = (names: string) => `${names}${names.endsWith('개') ? '는' : '은'}`;

/** 을 or 를 likewise */
const object = (names: string) => `${names}${names.endsWith('개') ? '를' : '을'}`;

function tell(news: News) {
  switch (news.kind) {
    case 'removed':
      showToast(`다른 기기에서 지운 ${object(namesOf(news.trips))} 여기서도 뺐어요.`, () => {
        bringBack(news);
      });
      break;
    case 'saved again':
      showNews(
        `${topic(namesOf(here(news.ids)))} 다른 기기에서 지웠지만, 여기서 고친 내용이 있어 계정에 다시 저장했어요.`,
      );
      break;
    case 'kept':
      showNews(
        `${topic(namesOf(here(news.ids)))} 여기서 지웠지만, 다른 기기에서 고친 내용이 있어 남겨 뒀어요.`,
      );
      break;
    case 'opened':
      showNews(`이 기기의 일정 ${news.moved}개를 계정에 저장했어요.`);
      break;
  }
}
