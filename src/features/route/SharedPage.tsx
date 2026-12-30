import { Link, useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { use, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PlaceRow } from '../../components/PlaceRow';
import { FirstVisit } from '../../components/guide/FirstVisit';
import { colorVar, dayColor } from '../../components/dayColor';
import { useCity } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { PanelContext, usePanelPage } from '../../components/panel';
import { importTrip, openTrip } from '../../components/tripActions';
import { hasRouteCard } from '../../components/screen';
import { Button, LoadError, LoadingRows, Notice, primaryButton } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import type { PlacePin } from '../../lib/api/types';
import { citiesOf, cityList } from '../../lib/trip/cities';
import type { LinkProblem, SharedTrip } from '../../lib/trip/link';
import { decodeTrip } from '../../lib/trip/link';
import { dayLabel } from '../../lib/trip/dates';
import { useTrips } from '../../lib/trip/store';
import type { Trip, TripPlace } from '../../lib/trip/types';
import { TAKE_TRIP, countLabel, placeMeta, sharedTitle } from '../../lib/words';
import styles from './route.module.css';
import { useSharedRoute } from './sharedPlaces';

/** A route that someone sent as a link, to look at and to take over. */
export function SharedPage(): ReactNode {
  const city = useCity();
  const code = useLocation({ select: (location) => location.hash });
  const trip = useMemo(() => decodeTrip(city, code), [city, code]);
  const title = sharedTitle(typeof trip === 'string' ? city : cityList(trip.days.flat()));
  usePageTitle(title);
  usePanelPage(`shared|${city}|${code}`, { title, restores: true });
  return typeof trip === 'string' ? (
    <BadLink problem={trip} city={city} />
  ) : (
    <SharedRouteView key={code} city={city} code={code} title={title} trip={trip} />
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
  title: string;
  trip: SharedTrip;
}

function SharedRouteView({ city, code, title, trip }: SharedRouteViewProps) {
  const search = useSearch({ from: '__root__' });
  const { lists, isPending, isRetrying, retry, route } = useSharedRoute(trip);
  const isLoading = lists.isPending || isPending;
  const pins = useStable(isLoading ? NO_DAYS : route.days.map((day) => day.map((p) => p.pin)));
  const places = useMemo(() => pins.flat(), [pins]);
  useShowOnMap({ places, shared: pins, frame: `shared|${city}|${code}`, whole: true });

  if (lists.isUnknown) {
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
  if (lists.isError) return <LoadError what="일정을" onRetry={lists.retry} />;
  const isOneCity = citiesOf(pins.flat()).length < 2;

  const { days, notes, gone, failed } = route;
  return (
    <>
      <FirstVisit way="shared" isReady={!isLoading && places.length > 0} />
      <div className={styles.sharedHead}>
        <h1 tabIndex={-1}>{title}</h1>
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
                {!isOneCity && day.length > 0 && <b>{cityList(day.map((place) => place.pin))}</b>}
                {trip.date && <span>{dayLabel(trip.date, dayIndex)}</span>}
              </h2>
              {day.length === 0 && <p className={styles.sharedEmpty}>아직 장소가 없어요</p>}
              <ol>
                {day.map(({ pin, authorCount, reason }, i) => (
                  <PlaceRow
                    key={pin.id}
                    place={pin}
                    city={pin.city}
                    search={pin.city === city ? search : {}}
                    reason={reason}
                    meta={[
                      citiesOf(day.map((place) => place.pin)).length > 1 && pin.city,
                      placeMeta(pin.category, authorCount),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    order={i + 1}
                    note={notes[pin.id]}
                  />
                ))}
              </ol>
            </section>
          ))}
          {places.length > 0 ? (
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
  const { trips } = useTrips();
  const own = trips.find((trip) => hasAll(trip, shared));

  return (
    <div ref={bar} className={styles.bar}>
      <Button
        primary
        onClick={() => {
          if (own) openTrip(own.id);
          else importTrip(shared, `공유받은 ${cityList(shared.days.flat())}`);
          void navigate({
            // Whoever asked to see it is led there. Otherwise the map shows it.
            to: !own && hasRouteCard() ? '/city/$city' : '/city/$city/my-route',
            params: { city },
          });
        }}
      >
        {own ? '내 일정에서 보기' : missing > 0 ? `${missing}곳 빼고 ${TAKE_TRIP}` : TAKE_TRIP}
      </Button>
      {!own && trips.length > 0 && (
        <p className={styles.fixed}>새 일정으로 추가돼요. 지금 있는 일정은 바뀌지 않아요.</p>
      )}
    </div>
  );
}

const NO_DAYS: TripPlace[][] = [];

/** The same array while it has the same places: the map draws again for a new one. */
function useStable(days: TripPlace[][]) {
  const [kept, setKept] = useState(days);
  if (idsOf(kept) === idsOf(days)) return kept;
  setKept(days);
  return days;
}
