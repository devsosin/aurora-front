import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { BackToTrip } from '../../components/BackToTrip';
import { Icon } from '../../components/Icon';
import { PlaceRow } from '../../components/PlaceRow';
import { TargetTrip } from '../../components/TargetTrip';
import { KeepButton } from '../../components/routeButtons';
import { useIsFromTrip } from '../../components/tripSteps';
import { NO_PLACES, useMapList } from '../../components/area';
import { useCity } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { creditQuery, licenceLabel, licenceUrl, photoOf } from '../../components/photos';
import {
  Button,
  ButtonLink,
  LoadError,
  LoadingRows,
  Notice,
  SourceLink,
  backLink,
  sourceLink,
} from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { isNotFound } from '../../lib/api/client';
import { cityPicksQuery, placeQuery } from '../../lib/api/queries';
import type {
  Companion,
  CompanionStat,
  MapPickedPlace,
  PlaceDetail,
  Reason,
} from '../../lib/api/types';
import { formatView } from '../../lib/area';
import { isUnconfirmed, stateOf } from '../../lib/facts';
import { distanceKm, distanceLabel } from '../../lib/geo';
import { bySeason, seasonKey, seasonName, seasonNote } from '../../lib/seasons';
import type { ListSearch } from '../../lib/search';
import { writtenLine } from '../../lib/search';
import { positionOf, toPin } from '../../lib/trip/days';
import { tripName } from '../../lib/trip/cities';
import { isPast } from '../../lib/trip/dates';
import { isPlanned, othersWith } from '../../lib/trip/marks';
import { isInTrip } from '../../lib/trip/move';
import { useTrip, useTrips } from '../../lib/trip/store';
import { WITH, companionOf, dayTripBy, dayTripLabel, line, placeMeta } from '../../lib/words';
import { Facts, StateNotice } from './Facts';
import { Report } from './Report';
import styles from './place.module.css';
import { usePlaceReasons } from './usePlaceReasons';

/** From here on a companion names the place clearly more often: the rule of the API's views. */
const OFTEN = 1.3;
const NEARBY_COUNT = 3;
const NEARBY_KM = 10;

export function PlacePage(): ReactNode {
  const city = useCity();
  const isFromTrip = useIsFromTrip();
  const { placeId } = useParams({ from: '/city/$city/place/$placeId' });
  const search = useSearch({ from: '__root__' });
  const { view = 'top' } = search;
  const companion = companionOf(view);
  const id = Number(placeId);
  const place = useQuery({ ...placeQuery(id, companion), enabled: Number.isInteger(id) });

  // The list that was left stays on the map, and follows it from here too.
  const { listed, frame, view: mapView, isRegion } = useMapList();
  const around = listed?.places ?? NO_PLACES;
  const missing = !Number.isInteger(id) || isNotFound(place.error);

  const pins = useMemo(() => {
    const others = around.filter((p) => p.id !== place.data?.id);
    if (!place.data) return others;
    return [{ ...place.data, status: stateOf(place.data.facts ?? []) }, ...others];
  }, [place.data, around]);
  useShowOnMap({
    places: pins,
    lead: place.data ? 1 : 0,
    selectedId: missing ? null : id,
    frame,
    view: mapView,
  });
  usePageTitle(place.data?.name ?? city);
  usePanelPage(`place|${placeId}`, { title: place.data?.name ?? '장소' });

  // A region has no list of its own: back to the one around the place.
  const back = isRegion && mapView ? { ...search, at: formatView(mapView) } : search;
  return (
    <>
      {isFromTrip ? (
        <BackToTrip city={city} search={search} />
      ) : (
        <Link className={backLink} to="/city/$city" params={{ city }} search={back}>
          <Icon name="back" />
          목록
        </Link>
      )}
      {missing ? (
        <Notice alert title="없는 장소예요">
          주소가 바뀌었거나 지워졌을 수 있어요. 목록에서 다시 찾아보세요.
        </Notice>
      ) : place.isError ? (
        <LoadError what="장소를" onRetry={() => void place.refetch()} />
      ) : place.data ? (
        <PlaceBody
          key={`${place.data.id}|${companion ?? ''}`}
          place={place.data}
          city={city}
          search={search}
          companion={companion}
          around={around}
        />
      ) : (
        <LoadingRows count={3} />
      )}
    </>
  );
}

interface PlaceBodyProps {
  place: PlaceDetail;
  city: string;
  search: ListSearch;
  companion?: Companion;
  around: MapPickedPlace[];
}

function PlaceBody({ place, city, search, companion, around }: PlaceBodyProps) {
  const { reasons, warnings, hasMore, isLoadingMore, isMoreError, loadMore } = usePlaceReasons(
    place,
    companion,
  );
  const { data: credit, isError: isCreditMissing } = useQuery(creditQuery(place.id));
  // The licence asks for the credit: without it the photo goes too.
  const photo = isCreditMissing ? undefined : photoOf(place.id);
  // The written line has no source: every review then stays in the list below with its own.
  const written = writtenLine(place, search);
  const lead = written ? undefined : reasons[0];
  const others = lead ? reasons.slice(1) : reasons;
  const leadText = written ?? lead?.text;
  const warned = warnings.map((warning) => warning.reason);
  const seasons = place.seasons ?? [];
  const told = [...warned, ...seasons.flatMap((label) => label.reasons ?? [])];
  const quotes = others.filter((r) => !told.some((t) => isSame(t, r)));
  // The list knows the region of a place without a city.
  const inList = around.find(({ id }) => id === place.id);
  // Of the list that the map starts with. It stays when the map moves on, and nothing is asked for it.
  const { data: ofCity } = useQuery({ ...cityPicksQuery(city), enabled: false });
  const dayTrip = inList?.dayTrip ?? ofCity?.places.find(({ id }) => id === place.id)?.dayTrip;
  const by = dayTrip && dayTripBy(dayTrip);
  const home = place.inCity?.city ?? inList?.city ?? inList?.region ?? city;
  const naver = new URLSearchParams({ query: `${home} ${place.name}` });

  // Servers from before the facts take no reports: without the field nothing is asked.
  const facts = place.facts ?? [];
  const state = stateOf(facts);
  const isClosed = state?.kind === 'closed';
  const unconfirmed = isUnconfirmed(place.category, facts);
  const trip = useTrip();
  const isKept = isPlanned(trip) && isInTrip(trip, place.id);
  const nearby = <Nearby place={place} city={city} search={search} around={around} />;
  const findMore = (
    <ButtonLink href={`https://search.naver.com/search.naver?${naver}`}>
      네이버에서 찾아보기
    </ButtonLink>
  );

  return (
    <>
      {photo && (
        <img
          className={isClosed ? `${styles.hero} ${styles.closed}` : styles.hero}
          src={photo.url}
          alt={place.name}
        />
      )}
      <div className={styles.head}>
        {photo && (
          <p className={styles.credit}>
            {credit && (
              <>
                <a className={sourceLink} href={credit.source} target="_blank" rel="noopener">
                  사진 {credit.author}
                </a>
                <a
                  className={sourceLink}
                  href={licenceUrl(credit.licence)}
                  target="_blank"
                  rel="noopener"
                >
                  {licenceLabel(credit.licence)}, {credit.changes}
                </a>
              </>
            )}
          </p>
        )}
        <h1 tabIndex={-1}>{place.name}</h1>
        <p className={styles.meta}>
          {placeMeta(place.category, place.inCity?.authorCount ?? place.authorCount)}
        </p>
        {dayTrip && (
          <p className={styles.trip}>
            {dayTripLabel(dayTrip, city)}
            {by && <span className={styles.by}>{by}</span>}
          </p>
        )}
        {state && <StateNotice placeId={place.id} state={state} />}
        {leadText && <p className={styles.lead}>{line(leadText)}</p>}
        {lead && <SourceLink reason={lead} wanted={companion} />}
        {!isClosed && <TargetTrip />}
        <div className={styles.action}>
          {isClosed && !isKept ? (
            findMore
          ) : (
            <KeepButton
              isWide
              isClosed={isClosed}
              place={{
                ...toPin(place),
                city: home,
                authorCount: place.inCity?.authorCount ?? place.authorCount,
                reason: leadText ?? null,
              }}
            />
          )}
        </div>
        <OtherTrips placeId={place.id} />
        {(!isClosed || isKept) && <div className={styles.search}>{findMore}</div>}
      </div>
      {isClosed ? (
        nearby
      ) : (
        <Facts
          placeId={place.id}
          facts={facts.filter((fact) => fact !== state)}
          asks={!state}
          isUnconfirmed={unconfirmed}
        />
      )}
      {warnings.map((warning) => (
        <section key={warning.companion} className={styles.warning}>
          <h2>{WITH[warning.companion]} 간다면</h2>
          <p>{line(warning.reason.text)}</p>
          <SourceLink reason={warning.reason} wanted={warning.companion} />
        </section>
      ))}
      <Seasons labels={seasons} companion={companion} />
      <Companions stats={place.inCity?.companions ?? []} />
      {(quotes.length > 0 || hasMore) && (
        <section className={styles.section}>
          <h2>{isClosed ? '폐업 전에 다녀온 여행자의 후기' : '다녀온 여행자의 후기'}</h2>
          <ul className={styles.quotes}>
            {quotes.map((reason) => (
              <li key={`${reason.articleId}|${reason.text}`}>
                <p>{line(reason.text)}</p>
                <SourceLink reason={reason} wanted={companion} />
              </li>
            ))}
          </ul>
          {isMoreError && <p role="alert">더 불러오지 못했어요. 다시 눌러 주세요.</p>}
          {hasMore && (
            <div className={styles.more}>
              <Button onClick={loadMore} disabled={isLoadingMore}>
                {isLoadingMore ? '불러오는 중이에요' : '더 보기'}
              </Button>
            </div>
          )}
        </section>
      )}
      {reasons.length === 0 && place.articles.length > 0 && (
        <section className={styles.section}>
          <h2>이곳이 나온 후기</h2>
          <ul className={styles.quotes}>
            {place.articles.slice(0, 10).map((article) => (
              <li key={article.id}>
                <a href={article.sourceUrl} target="_blank" rel="noopener">
                  {article.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {place.facts?.length === 0 && (
        <Report placeId={place.id} about="unknown" isUnconfirmed={unconfirmed} />
      )}
      {!isClosed && nearby}
    </>
  );
}

/** Where else the place is. More of them would push the reviews down. */
const OTHERS = 2;

function OtherTrips({ placeId }: { placeId: number }) {
  const data = useTrips();
  const others = othersWith(data, placeId).slice(0, OTHERS);
  if (others.length === 0) return null;
  return (
    <ul className={styles.others}>
      {others.map((trip) => {
        const at = positionOf(trip.days, placeId);
        return (
          <li key={trip.id}>
            <Icon name="bag" />
            <span>
              {isPast(trip) ? '지난' : '다른'} &apos;<b>{tripName(trip, data.trips)}</b>&apos; 일정
              {at ? ` ${at.day + 1}일차에 담았어요` : '에 담았어요'}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const isSame = (a: Reason, b: Reason) => a.articleId === b.articleId && a.text === b.text;

interface SeasonsProps {
  labels: NonNullable<PlaceDetail['seasons']>;
  companion?: Companion;
}

/** One section per season, whatever number of labels it has. */
function Seasons({ labels, companion }: SeasonsProps) {
  return bySeason(labels).map(({ when, labels: inSeason }) => {
    const all = inSeason.flatMap((label) => label.reasons ?? []);
    const reasons = all.filter((reason, i) => all.findIndex((r) => isSame(r, reason)) === i);
    const said = inSeason
      .map((label) => `${label.authorCount}명이 ${seasonName(seasonKey(label))}`)
      .join(', ');
    const notes = [...new Set(inSeason.map(({ what }) => seasonNote(what)))].join(' ');
    return (
      <section key={when} className={styles.section}>
        <h2>{when}에 간다면</h2>
        <p>
          여행자 {said} 이야기를 남겼어요. {notes}
        </p>
        <ul className={styles.quotes}>
          {reasons.length === 0 &&
            inSeason.map((label) => <li key={label.what}>{line(label.line)}</li>)}
          {reasons.map((reason) => (
            <li key={`${reason.articleId}|${reason.text}`}>
              <p>{line(reason.text)}</p>
              <SourceLink reason={reason} wanted={companion} />
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

function Companions({ stats }: { stats: CompanionStat[] }) {
  const known = stats
    .filter((stat) => stat.authorCount > 0)
    .toSorted((a, b) => b.authorCount - a.authorCount);
  if (known.length === 0) return null;
  const most = known.toSorted((a, b) => (b.lift ?? 0) - (a.lift ?? 0))[0];
  const often = most?.lift && most.lift >= OFTEN ? most : undefined;
  return (
    <section className={styles.section}>
      <h2>
        {often
          ? `${WITH[often.companion]} 간 후기에 평균보다 ${often.lift?.toFixed(1)}배 자주 나와요`
          : '여행자들은 누구와 갔을까요?'}
      </h2>
      <ul>
        {known.map((stat) => (
          <li
            key={stat.companion}
            className={stat === often ? `${styles.companion} ${styles.often}` : styles.companion}
          >
            <span>{WITH[stat.companion]}</span>
            <span>{stat.authorCount}명</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Nearby({ place, city, search, around }: Omit<PlaceBodyProps, 'companion'>) {
  const nearest = around
    .filter((other) => other.id !== place.id)
    .map((other) => ({ other, km: distanceKm(place, other) }))
    .filter(({ km }) => km <= NEARBY_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, NEARBY_COUNT);
  if (nearest.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2>가까운 곳</h2>
      <ul className={styles.nearby}>
        {nearest.map(({ other, km }) => (
          <PlaceRow
            key={other.id}
            place={other}
            city={other.city ?? city}
            home={other.city ?? other.region ?? city}
            search={search}
            reason={writtenLine(other, search) ?? other.reason?.text}
            seasons={other.seasons}
            meta={`직선거리 ${distanceLabel(km)}`}
          />
        ))}
      </ul>
    </section>
  );
}
