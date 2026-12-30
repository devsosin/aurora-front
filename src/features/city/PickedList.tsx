import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect } from 'react';
import { PlaceRow } from '../../components/PlaceRow';
import type { Listed } from '../../components/area';
import { useMapList } from '../../components/area';
import { cityLink } from '../../components/destination';
import { Button, LoadError, LoadingRows, Notice, secondaryButton } from '../../components/ui';
import type { View } from '../../lib/area';
import { formatView } from '../../lib/area';
import { citiesQuery } from '../../lib/api/queries';
import type { MapPickedPlace } from '../../lib/api/types';
import { distanceKm } from '../../lib/geo';
import type { ListSearch } from '../../lib/search';
import { writtenLine } from '../../lib/search';
import { cityAt } from '../../lib/trip/cities';
import { seasonKey, seasonNote } from '../../lib/seasons';
import { themeLabel } from '../../lib/themes';
import { VIEW_LABEL, placeMeta } from '../../lib/words';
import styles from './city.module.css';
import { isOfFew } from './few';

interface PickedListProps {
  /** In the address */
  city: string;
  search: ListSearch;
  /** These are left out: the user has them in another trip. */
  without?: ReadonlyMap<number, unknown>;
  onChange: (search: ListSearch) => void;
}

/** A list that got shorter than this without them goes on with the next page. */
const ENOUGH = 10;
/** Fewer places than this in a view: the recommended ones with the theme are worth a look. */
const FEW = 5;
/** Nothing here: so many cities are offered, and the map can go so much farther away. */
const OFFERED = 3;
/** A city with few places names others that are not farther than this, in kilometres. */
const NEAR_KM = 300;
const FARTHER = 2;
const MIN_ZOOM = 4;

/** The places of the visible map, page by page. The last ones stay until the next are there. */
export function PickedList({ city, search, without, onChange }: PickedListProps) {
  const { listed, isFailed, retry, more, view, where } = useMapList();
  const { data: cities } = useQuery(citiesQuery);
  const shown = without ? listed?.places.filter(({ id }) => !without.has(id)) : listed?.places;
  const isShort =
    without !== undefined && listed?.hasMore === true && (shown?.length ?? 0) < ENOUGH;
  const { load, isLoading, isFailed: isMoreFailed } = more;
  useEffect(() => {
    if (isShort && !isLoading && !isMoreFailed) load();
  }, [isShort, isLoading, isMoreFailed, load]);
  if (!listed || !shown)
    return isFailed ? <LoadError what="장소를" onRetry={retry} /> : <LoadingRows />;

  const { choice, places, total, hasMore, isInstead } = listed;
  const { themes, season } = choice;
  const isFew = isOfFew(listed, where, cities);
  const top = { ...search, view: undefined };
  const isOneArea = places.every((place) => (place.city ?? place.region) === where?.name);
  const reasonOf = (place: MapPickedPlace) =>
    place.seasons?.find((label) => seasonKey(label) === season)?.line ??
    writtenLine(place, search) ??
    place.reason?.text;

  return (
    <>
      {isFailed && (
        <div className={styles.failed} role="alert">
          <p>장소를 새로 불러오지 못했어요. 아래는 조금 전에 보던 목록이에요.</p>
          <Button onClick={retry}>다시 시도</Button>
        </div>
      )}
      {isInstead && places.length > 0 && (
        <p className={styles.note}>
          이 지역의 &apos;{VIEW_LABEL[choice.view]}&apos; 추천은 아직 없어요. 대신 많이 찾는 곳을
          보여 드려요.
        </p>
      )}
      {isFew && !season && themes.length === 0 && (
        <p className={styles.note}>아직 후기가 적어서 소개할 곳이 많지 않아요.</p>
      )}
      {season && places.length > 0 && <p className={styles.note}>{seasonNote(season)}</p>}
      {places.length > 0 && shown.length === 0 && !isShort && (
        <Notice title="여기 있는 곳은 모두 다른 일정에 담았어요" />
      )}
      {places.length === 0 ? (
        <Nothing listed={listed} view={view} search={search} onChange={onChange} />
      ) : (
        <ul className={styles.list}>
          {shown.map((place) => (
            <PlaceRow
              key={place.id}
              place={place}
              city={place.city ?? city}
              home={
                place.dayTrip
                  ? cityAt(place, cities ?? [], place.city ?? city)
                  : (place.city ?? place.region ?? city)
              }
              search={search}
              reason={reasonOf(place)}
              seasons={place.seasons}
              dayTrip={place.dayTrip}
              meta={placeMeta(
                place.category,
                place.authorCount,
                isOneArea ? undefined : (place.city ?? place.region),
              )}
            />
          ))}
        </ul>
      )}
      {themes.length > 0 && choice.view !== 'top' && !isInstead && total < FEW && (
        <div className={styles.more}>
          <Button
            onClick={() => {
              onChange(top);
            }}
          >
            추천 탭에서 &apos;{themeLabel(themes)}&apos; 더 보기
          </Button>
        </div>
      )}
      {more.isFailed ? (
        <LoadError what="다음 장소를" onRetry={more.load} />
      ) : (
        hasMore && (
          <div className={styles.more}>
            <Button onClick={more.load} disabled={more.isLoading}>
              {more.isLoading ? '불러오는 중이에요' : '더 보기'}
            </Button>
          </div>
        )
      )}
      {isFew && <NearCities view={view} search={search} except={where?.city} within={NEAR_KM} />}
      {places.length > 0 && (
        <p className={styles.foot}>지도를 옮기면 그 지역의 장소를 보여 드려요.</p>
      )}
    </>
  );
}

interface NothingProps extends Pick<PickedListProps, 'search' | 'onChange'> {
  listed: Listed;
  view: View | null;
}

/** The ways on: without what was chosen, farther away, or to the nearest cities */
function Nothing({ listed, view, search, onChange }: NothingProps) {
  const { themes, season } = listed.choice;
  return (
    <>
      <Notice
        title="지도를 옮기거나 가까운 도시를 골라 보세요"
        actions={
          <>
            {themes.length > 0 && (
              <Button
                onClick={() => {
                  onChange({ ...search, theme: undefined });
                }}
              >
                모든 테마 보기
              </Button>
            )}
            {season && (
              <Button
                onClick={() => {
                  onChange({ ...search, season: undefined });
                }}
              >
                다른 시즌 장소도 보기
              </Button>
            )}
            {view && view.zoom > MIN_ZOOM && (
              <Button
                onClick={() => {
                  const zoom = Math.max(MIN_ZOOM, view.zoom - FARTHER);
                  onChange({ ...search, at: formatView({ ...view, zoom }) });
                }}
              >
                더 넓은 지역 보기
              </Button>
            )}
          </>
        }
      />
      <NearCities view={view} search={search} />
    </>
  );
}

interface NearCitiesProps {
  /** Looked at from its middle */
  view: View | null;
  search: ListSearch;
  /** The city one is in */
  except?: string | null;
  /** Kilometres */
  within?: number;
}

function NearCities({ view, search, except, within = Infinity }: NearCitiesProps) {
  const { data: cities = [] } = useQuery(citiesQuery);
  const nearest = view
    ? cities
        .map((city) => ({ city, km: distanceKm(view, city) }))
        .filter(({ city, km }) => city.city !== except && km <= within)
        .sort((a, b) => a.km - b.km)
        .slice(0, OFFERED)
    : [];
  if (nearest.length === 0) return null;
  return (
    <nav className={styles.nearest} aria-labelledby="nearest">
      <h2 id="nearest">가까운 도시</h2>
      {nearest.map(({ city, km }) => (
        <Link key={city.city} className={secondaryButton} {...cityLink(city, search)}>
          {city.city} {Math.round(km)}km
        </Link>
      ))}
    </nav>
  );
}
