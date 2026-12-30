import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { isTouch } from '../../components/screen';
import { showToast } from '../../components/toast';
import { Button, field } from '../../components/ui';
import { cityList, tripName } from '../../lib/trip/cities';
import { MAX_PLACES, encodeTrip } from '../../lib/trip/link';
import { hasSeveral } from '../../lib/trip/kept';
import { currentTrip, useTrips } from '../../lib/trip/store';
import { UNDATED } from '../../lib/words';
import styles from './route.module.css';

/**
 * Makes a link that has all days in it. Notes are private: they go along only when ticked. Places
 * without a day stay here, and it says so.
 */
export function ShareButton() {
  const router = useRouter();
  const data = useTrips();
  const trip = currentTrip(data);
  const [isAsking, setIsAsking] = useState(false);
  const [withNotes, setWithNotes] = useState(false);
  /** For copying by hand, when the browser does not do it */
  const [link, setLink] = useState('');
  const noteCount = Object.keys(trip.notes).length;
  const undatedCount = trip.places.length;

  const share = async (notes: boolean) => {
    const result = encodeTrip(trip, notes);
    if ('limit' in result) {
      showToast(`링크에는 ${MAX_PLACES}곳까지 담을 수 있어요. 장소를 줄여 주세요.`);
      return;
    }
    // After the `#`: the browser does not send it to the server.
    const { href } = router.buildLocation({
      to: '/city/$city/shared',
      params: { city: result.city },
      search: {},
      hash: result.code,
    });
    const url = new URL(href, window.location.origin).href;
    if (isTouch() && 'share' in navigator) {
      try {
        await navigator.share({ title: `${cityList(trip.days.flat())} 여행 일정`, url });
        return;
      } catch (error) {
        // The user closed it.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('링크를 복사했어요');
    } catch {
      setLink(url);
    }
  };

  return (
    <>
      <button
        type="button"
        className={styles.share}
        onClick={() => {
          setWithNotes(false);
          if (noteCount + undatedCount > 0) setIsAsking(true);
          else void share(false);
        }}
      >
        <Icon name="share" />
        공유
      </button>
      {isAsking && (
        <Dialog
          title={`${hasSeveral(data) ? tripName(trip, data.trips) : '내'} 일정 공유`}
          onClose={() => {
            setIsAsking(false);
          }}
        >
          {undatedCount > 0 && (
            <p>
              날짜를 정한 {trip.days.flat().length}곳을 공유해요. &apos;{UNDATED}&apos;{' '}
              {undatedCount}
              곳은 링크에 들어가지 않아요.
            </p>
          )}
          {noteCount > 0 && (
            <NotesChoice
              count={noteCount}
              fits={!isTooLong(encodeTrip(trip, true))}
              checked={withNotes}
              onChange={setWithNotes}
            />
          )}
          <div className={dialogActions}>
            <Button
              onClick={() => {
                setIsAsking(false);
              }}
            >
              취소
            </Button>
            <Button
              primary
              onClick={() => {
                setIsAsking(false);
                void share(withNotes);
              }}
            >
              공유하기
            </Button>
          </div>
        </Dialog>
      )}
      {link && (
        <Dialog
          title="링크를 직접 복사해 주세요"
          onClose={() => {
            setLink('');
          }}
        >
          <input
            className={`${field} ${styles.link}`}
            aria-label="공유 링크"
            readOnly
            value={link}
            onFocus={(event) => {
              event.target.select();
            }}
          />
          <div className={styles.close}>
            <Button
              onClick={() => {
                setLink('');
              }}
            >
              닫기
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const isTooLong = (result: ReturnType<typeof encodeTrip>) =>
  'limit' in result && result.limit === 'notes';

interface NotesChoiceProps {
  count: number;
  fits: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function NotesChoice({ count, fits, checked, onChange }: NotesChoiceProps) {
  return (
    <>
      <label className={styles.choice}>
        <input
          type="checkbox"
          checked={checked}
          disabled={!fits}
          aria-describedby="notes-hint"
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        메모 {count}개도 함께 보내기
      </label>
      <p id="notes-hint">
        {fits
          ? '메모를 넣으면 링크가 있는 사람은 누구나 읽을 수 있어요.'
          : '메모가 길어서 링크에 담을 수 없어요. 메모 없이 공유돼요.'}
      </p>
    </>
  );
}
