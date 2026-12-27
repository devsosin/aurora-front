import { Link, useLocation, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { use, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Dialog, dialogActions } from '../../components/Dialog';
import { PlaceRow } from '../../components/PlaceRow';
import { colorVar, dayColor } from '../../components/dayColor';
import { useShowOnMap } from '../../components/mapStage';
import { PanelContext, usePanelPage } from '../../components/panel';
import { importRoute } from '../../components/routeActions';
import { hasRouteCard } from '../../components/screen';
import { Button, LoadError, LoadingRows, Notice, primaryButton } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { isNotFound } from '../../lib/api/client';
import type { PlacePin } from '../../lib/api/types';
import type { LinkProblem, SharedTrip } from '../../lib/trip/link';
import { decodeTrip } from '../../lib/trip/link';
import { dayLabel } from '../../lib/trip/question';
import { useTrip } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { placeMeta } from '../../lib/words';
import styles from './route.module.css';
import { useSharedRoute } from './sharedPlaces';
import { countLabel } from './words';

/** A route that someone sent as a link, to look at and to take over. */
export function SharedPage(): ReactNode {
  const { city } = useParams({ from: '/city/$city/shared' });
  const code = useLocation({ select: (location) => location.hash });
  const trip = useMemo(() => decodeTrip(city, code), [city, code]);
  usePageTitle(`공유받은 ${city} 일정`);
  usePanelPage(`shared|${city}|${code}`, { title: `공유받은 ${city} 일정`, restores: true });
  return typeof trip === 'string' ? (
    <BadLink problem={trip} city={city} />
  ) : (
    <SharedRouteView key={code} city={city} code={code} trip={trip} />
  );
}

function BadLink({ problem, city }: { problem: LinkProblem; city: string }) {
  useShowOnMap({ frame: 'shared', shared: NO_DAYS });
  return problem === 'newer' ? (
    <Notice
      alert
      title="새 버전에서 만든 링크예요"
      actions={
        <Button
          primary
          onClick={() => {
            window.location.reload();
          }}
        >
          새로고침
        </Button>
      }
    >
      새로고침하면 열려요. 그래도 안 열리면 잠시 뒤에 다시 열어 주세요.
    </Notice>
  ) : (
    <Notice alert title="일정을 열 수 없는 링크예요" actions={<SeePlaces city={city} />}>
      링크가 잘렸거나 바뀌었어요. 보낸 사람에게 링크를 다시 받아 주세요.
    </Notice>
  );
}

const SeePlaces = ({ city }: { city: string }) => (
  <Link className={primaryButton} to="/city/$city" params={{ city }}>
    장소 보러 가기
  </Link>
);

interface SharedRouteViewProps {
  city: string;
  code: string;
  trip: SharedTrip;
}

function SharedRouteView({ city, code, trip }: SharedRouteViewProps) {
  const search = useSearch({ from: '__root__' });
  const { popular, isPending, isRetrying, retry, route } = useSharedRoute(city, trip);
  const isLoading = popular.isPending || isPending;
  const pins = useStable(isLoading ? NO_DAYS : route.days.map((day) => day.map((p) => p.pin)));
  const places = useMemo(() => pins.flat(), [pins]);
  useShowOnMap({ places, shared: pins, frame: `shared|${city}|${code}`, whole: true });

  if (isNotFound(popular.error)) {
    return (
      <Notice
        alert
        title={`${city} 후기는 아직 없어요`}
        actions={
          <Link className={primaryButton} to="/cities">
            다른 도시 고르기
          </Link>
        }
      />
    );
  }
  if (popular.isError) return <LoadError what="일정을" onRetry={() => void popular.refetch()} />;

  const { days, notes, gone, failed } = route;
  return (
    <>
      <div className={styles.sharedHead}>
        <h1 tabIndex={-1}>공유받은 {city} 일정</h1>
        <p className={styles.summary}>{isLoading ? '\u00a0' : countLabel(pins)}</p>
        <p className={styles.fixed}>보낸 사람이 나중에 바꾼 내용은 여기에 나오지 않아요.</p>
        {!isLoading && gone > 0 && (
          <p className={styles.fixed}>오로라에서 없어진 장소 {gone}곳은 뺐어요.</p>
        )}
      </div>
      {isLoading ? (
        <LoadingRows />
      ) : (
        <>
          {failed > 0 && (
            <Notice
              alert
              title={`${failed}곳을 불러오지 못했어요`}
              actions={
                <Button onClick={retry} disabled={isRetrying}>
                  {isRetrying ? '불러오는 중이에요' : '다시 시도'}
                </Button>
              }
            >
              잠시 뒤에 다시 시도해 주세요.
            </Notice>
          )}
          {days.map((day, dayIndex) => (
            <section
              key={dayIndex}
              className={styles.sharedDay}
              style={colorVar(dayColor(dayIndex))}
            >
              <h2 className={styles.day}>
                {dayIndex + 1}일차
                {trip.date && <span>{dayLabel(trip.date, dayIndex)}</span>}
              </h2>
              <ol>
                {day.map(({ pin, authorCount, reason }, i) => (
                  <PlaceRow
                    key={pin.id}
                    place={pin}
                    city={city}
                    search={search}
                    reason={reason}
                    meta={placeMeta(pin.category, authorCount)}
                    order={i + 1}
                    note={notes[pin.id]}
                  />
                ))}
              </ol>
            </section>
          ))}
          {days.length > 0 ? (
            <ImportBar
              city={city}
              shared={{ days: pins, notes, date: trip.date }}
              missing={failed}
            />
          ) : (
            failed === 0 && (
              <div className={styles.sharedHead}>
                <SeePlaces city={city} />
              </div>
            )
          )}
        </>
      )}
    </>
  );
}

type Shared = Pick<Trip, 'days' | 'notes' | 'date'>;

const idsOf = (days: PlacePin[][]) =>
  days.map((day) => day.map((place) => place.id).join()).join('|');

/** Nothing of the shared route is new to the user's own */
const hasAll = (own: Trip, { days, notes, date }: Shared) =>
  idsOf(own.days) === idsOf(days) &&
  (!date || date === own.date) &&
  Object.entries(notes).every(([id, note]) => own.notes[id] === note);

function ImportBar({ city, shared, missing }: { city: string; shared: Shared; missing: number }) {
  const navigate = useNavigate();
  const panel = use(PanelContext);
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (bar.current ? panel.keep(bar.current) : undefined), [panel]);
  const own = useTrip(city);
  const [isAsking, setIsAsking] = useState(false);
  const noteCount = Object.keys(own.notes).length;

  const openRoute = () =>
    void navigate({
      to: hasRouteCard() ? '/city/$city' : '/city/$city/my-route',
      params: { city },
    });
  const take = () => {
    importRoute(city, shared);
    openRoute();
  };

  return (
    <div ref={bar} className={styles.bar}>
      {hasAll(own, shared) ? (
        <Button primary onClick={openRoute}>
          내 일정에서 보기
        </Button>
      ) : (
        <Button
          primary
          onClick={() => {
            if (own.days.length > 0) setIsAsking(true);
            else take();
          }}
        >
          {missing > 0 ? `${missing}곳 빼고 내 일정으로 가져오기` : '내 일정으로 가져오기'}
        </Button>
      )}
      {isAsking && (
        <Dialog
          title={`지금 ${city} 일정을 바꿀까요?`}
          onClose={() => {
            setIsAsking(false);
          }}
        >
          <p>
            일정은 도시마다 하나만 만들 수 있어요. 가져오면 지금 일정({countLabel(own.days)})
            {noteCount > 0 ? `과 메모 ${noteCount}개가` : '이'} 지워져요.
          </p>
          <div className={dialogActions}>
            <Button
              onClick={() => {
                setIsAsking(false);
              }}
            >
              지금 일정 유지
            </Button>
            <Button primary onClick={take}>
              바꾸기
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const NO_DAYS: PlacePin[][] = [];

/** The same array while it has the same places: the map draws again for a new one. */
function useStable(days: PlacePin[][]) {
  const [kept, setKept] = useState(days);
  if (idsOf(kept) === idsOf(days)) return kept;
  setKept(days);
  return days;
}
