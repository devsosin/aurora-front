import { useQuery } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { cityPhoto } from '../../components/cityPhotos';
import { cityLink, lastCity } from '../../components/destination';
import { cityPins, useHoveredPlace, useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { LoadError, LoadingRows, Notice, tabs } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { citiesQuery } from '../../lib/api/queries';
import type { City } from '../../lib/api/types';
import { hasTyped } from '../../lib/hangul';
import type { ListSearch } from '../../lib/search';
import { DEFAULT_CITY } from '../../lib/search';
import { useTrip } from '../../lib/trip/store';
import styles from './city.module.css';
import { ALL, inView, regionOf, regionsOf } from './regions';

const ONLY_WITH_REVIEWS = '후기가 충분히 모인 도시만 보여 드려요.';
const NONE: City[] = [];

/** Where to go: on the map, by name, by region. It is also what a first visit starts with. */
export function CitiesPage(): ReactNode {
  const search = useSearch({ from: '__root__' });
  const cities = useQuery(citiesQuery);
  const [last] = useState(lastCity);
  const [chosen, setChosen] = useState<string>();
  const [name, setName] = useState('');
  usePageTitle(last ? '도시 고르기' : undefined);
  usePanelPage('cities', { title: '어디로 가세요?' });

  const all = cities.data ?? NONE;
  const open = all.find((city) => city.city === last);
  const region = chosen ?? (open ? regionOf(open) : ALL);
  const pins = useMemo(() => cityPins(all), [all]);
  const shown = useMemo(() => {
    const near = new Set(inView(all, region));
    const rank = ({ opens }: (typeof pins)[number]) =>
      opens.city === last ? 0 : near.has(opens) ? 1 : 2;
    return {
      places: pins.toSorted((a, b) => rank(a) - rank(b)),
      lead: near.size + Number(open !== undefined && !near.has(open)),
    };
  }, [all, pins, region, last, open]);
  useShowOnMap({ ...shown, shared: NO_DAYS, frame: `cities|${region}` });

  const typed = name.trim();
  const listed = typed
    ? all.filter((city) => hasTyped(city.city, typed) || hasTyped(city.country ?? '', typed))
    : region === ALL
      ? all
      : inView(all, region);

  return (
    <>
      <div className={styles.head}>
        <div className={styles.ask}>
          <h1 tabIndex={-1}>어디로 가세요?</h1>
          {!last && (
            <Link to="/city/$city" params={{ city: DEFAULT_CITY }} search={search} replace>
              {DEFAULT_CITY}부터 보기
            </Link>
          )}
        </div>
        <label className={styles.find}>
          <Icon name="search" />
          <input
            type="search"
            placeholder="도시나 나라 이름"
            aria-label="도시나 나라 이름 검색"
            autoComplete="off"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
      </div>
      {all.length > 0 && (
        <div className={tabs} role="group" aria-label="지역">
          {[ALL, ...regionsOf(all)].map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={typed ? one === ALL : one === region}
              onClick={() => {
                setChosen(one);
                setName('');
              }}
            >
              {one}
            </button>
          ))}
        </div>
      )}
      {cities.isPending && <LoadingRows />}
      {cities.isError && <LoadError what="도시를" onRetry={() => void cities.refetch()} />}
      <div aria-live="polite">
        {typed && listed.length === 0 && cities.isSuccess && (
          <Notice title={`'${typed}' 검색 결과가 없어요`}>{ONLY_WITH_REVIEWS}</Notice>
        )}
      </div>
      {regionsOf(listed).map((one) => (
        <section key={one} className={styles.region}>
          <h2>{one}</h2>
          <ul>
            {pins
              .filter(({ opens }) => listed.includes(opens) && regionOf(opens) === one)
              .map(({ id, opens }) => (
                <CityRow
                  key={opens.city}
                  pinId={id}
                  city={opens}
                  search={search}
                  isOpen={opens.city === last}
                />
              ))}
          </ul>
        </section>
      ))}
      {listed.length > 0 && <p className={styles.foot}>{ONLY_WITH_REVIEWS}</p>}
    </>
  );
}

interface CityRowProps {
  /** On the map */
  pinId: number;
  city: City;
  search: ListSearch;
  isOpen: boolean;
}

function CityRow({ pinId, city, search, isOpen }: CityRowProps) {
  const [hovered, setHovered] = useHoveredPlace();
  const photo = cityPhoto(city.city);
  const added = useTrip()
    .days.flat()
    .filter((place) => place.city === city.city).length;
  const leave = () => {
    setHovered(null);
  };
  return (
    <li>
      <Link
        {...cityLink(city, search)}
        replace
        className={hovered === pinId ? styles.on : undefined}
        aria-current={isOpen || undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setHovered(pinId);
        }}
        onPointerLeave={leave}
        onFocus={() => {
          setHovered(pinId);
        }}
        onBlur={leave}
      >
        {photo ? (
          <img src={photo.small} alt="" loading="lazy" />
        ) : (
          <span className={styles.noPhoto}>
            <Icon name="place" />
          </span>
        )}
        <span>
          <b>{city.city}</b>{' '}
          <small>
            {city.country && city.country !== city.city && `${city.country}, `}
            {added > 0 ? `내 일정에 ${added}곳` : `장소 ${city.placeCount}곳`}
          </small>
        </span>
        {isOpen && <Icon name="check" />}
      </Link>
    </li>
  );
}

const NO_DAYS: never[] = [];
