import { useQuery } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { LegalLinks } from '../../components/LegalLinks';
import { cityPhoto } from '../../components/cityPhotos';
import { cityLink, lastCity } from '../../components/destination';
import { cityPins, useHoveredPlace, useShowOnMap } from '../../components/mapStage';
import { PanelContext, usePanelPage } from '../../components/panel';
import { LoadError, LoadingRows, Notice, tabs } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { cityPicksQuery, citiesQuery } from '../../lib/api/queries';
import type { City } from '../../lib/api/types';
import { hasTyped } from '../../lib/hangul';
import type { ListSearch } from '../../lib/search';
import { useTrip } from '../../lib/trip/store';
import { ASK_CITY, CITY_SEARCH } from '../../lib/words';
import styles from './city.module.css';
import { ALL, countriesOf, inView, isHome, placesOf, regionOf, regionsOf } from './regions';

const ONLY_WITH_REVIEWS = '여행 후기가 모인 도시만 보여 드려요.';
const NONE: City[] = [];

/** So many cities of a region are shown among all of them. The rest open with the region. */
const MAIN = 6;
/** The API is asked for another spelling once the typing pauses. */
const WAIT_MS = 300;
/** As the row of tabs has at its ends */
const TAB_ROOM = 24;
/** A Korean syllable that is not finished */
const LONE_LETTER = /[ㄱ-ㅎㅏ-ㅣ]/;

/** Also what a first visit starts with */
export function CitiesPage(): ReactNode {
  return <CityPicker />;
}

interface CityPickerProps {
  /** The address has a city that we do not have. */
  missing?: string;
}

/** Where to go: on the map, by name, by region. */
export function CityPicker({ missing }: CityPickerProps): ReactNode {
  const search = useSearch({ from: '__root__' });
  const panel = use(PanelContext);
  const cities = useQuery(citiesQuery);
  const [last] = useState(lastCity);
  const [chosen, setChosen] = useState<string>();
  const [name, setName] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const regionTabs = useRef<HTMLDivElement>(null);
  usePageTitle(last || missing ? '도시 고르기' : undefined);
  usePanelPage('cities', { title: ASK_CITY });

  const all = useMemo(
    () => (cities.data ?? NONE).toSorted((a, b) => b.authorCount - a.authorCount),
    [cities.data],
  );
  const open = all.find((city) => city.city === last);
  const region = chosen ?? (open && !missing ? regionOf(open) : ALL);
  const pins = useMemo(() => cityPins(all), [all]);
  const shown = useMemo(() => {
    const near = new Set(inView(all, region));
    // The open city comes first among those of the region, or else right after them: never in the frame.
    const rank = ({ opens }: (typeof pins)[number]) =>
      (near.has(opens) ? 0 : 2) + (opens.city === last ? 0 : 1);
    return { places: pins.toSorted((a, b) => rank(a) - rank(b)), lead: near.size };
  }, [all, pins, region, last]);
  useShowOnMap({ ...shown, shared: NO_DAYS, frame: `cities|${region}` });

  const typed = name.trim();
  const byName = typed
    ? all.filter((city) => [city.city, ...placesOf(city)].some((name) => hasTyped(name, typed)))
    : NONE;
  const spelled = useSpelledCity(typed && byName.length === 0 ? typed : '', all);
  const found = spelled.city ? [spelled.city] : byName;

  const pressed = typed ? ALL : region;
  // The row is wider than a phone, and the open city can be in one of its last regions.
  useEffect(() => {
    const row = regionTabs.current;
    const tab = row?.querySelector('[aria-pressed="true"]');
    if (row && tab) showInRow(row, tab);
  }, [pressed, all]);

  const choose = (one: string) => {
    setChosen(one);
    setName('');
  };
  const list = (own: City[], tells: TileProps['tells']) => (
    <ul>
      {own.map((city) => (
        <CityTile
          key={city.city}
          pinId={pins.find(({ opens }) => opens === city)?.id ?? 0}
          city={city}
          search={search}
          isOpen={city.city === last}
          tells={tells}
        />
      ))}
    </ul>
  );

  return (
    <>
      <div className={styles.head}>
        {missing ? (
          <div role="alert">
            <h1 ref={heading} tabIndex={-1}>
              &apos;{missing}&apos; 후기는 아직 없어요
            </h1>
            <p className={styles.missing}>다른 도시를 찾아보세요.</p>
          </div>
        ) : (
          <div className={styles.ask}>
            <h1 ref={heading} tabIndex={-1}>
              {ASK_CITY}
            </h1>
          </div>
        )}
        <label className={styles.find}>
          <Icon name="search" />
          <input
            type="search"
            placeholder={CITY_SEARCH}
            aria-label={`${CITY_SEARCH} 검색`}
            autoComplete="off"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
      </div>
      {all.length > 0 && (
        <div ref={regionTabs} className={tabs} role="group" aria-label="지역">
          {[ALL, ...regionsOf(all)].map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={one === pressed}
              onClick={() => {
                choose(one);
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
        {typed && found.length === 0 && cities.isSuccess && !spelled.isPending && (
          <Notice title={`'${typed}' 검색 결과가 없어요`}>{ONLY_WITH_REVIEWS}</Notice>
        )}
      </div>
      {typed ? (
        <div className={styles.cities}>{found.length > 0 && list(found, 'country')}</div>
      ) : region === ALL ? (
        regionsOf(all).map((one) => {
          const own = inView(all, one);
          const isCountry = own.every((city) => city.country === one);
          return (
            <section key={one} className={styles.cities}>
              <h2>{one}</h2>
              {list(own.slice(0, MAIN), isCountry ? 'places' : 'country')}
              {own.length > MAIN && (
                <button
                  type="button"
                  className={styles.rest}
                  onClick={() => {
                    choose(one);
                    // The button is gone, and the region starts at the top.
                    heading.current?.focus({ preventScroll: true });
                    panel.toTop();
                  }}
                >
                  {one} 도시 {own.length}곳 모두 보기
                </button>
              )}
            </section>
          );
        })
      ) : (
        <div className={styles.countries}>
          {countriesOf(inView(all, region)).map((country) => (
            <section
              key={country.name}
              className={
                country.cities.length === 1 ? `${styles.cities} ${styles.single}` : styles.cities
              }
            >
              <h2>{country.name || region}</h2>
              {list(country.cities, 'places')}
            </section>
          ))}
        </div>
      )}
      {all.length > 0 && !(typed && found.length === 0) && (
        <p className={styles.foot}>{ONLY_WITH_REVIEWS}</p>
      )}
      <div className={styles.legal}>
        <LegalLinks />
      </div>
    </>
  );
}

/** Scrolls the row alone, not the page or the panel around it, to all of the tab and a bit more. */
function showInRow(row: Element, tab: Element) {
  const around = row.getBoundingClientRect();
  const own = tab.getBoundingClientRect();
  const before = own.left - around.left - TAB_ROOM;
  const after = own.right - around.right + TAB_ROOM;
  if (before < 0) row.scrollLeft += before;
  else if (after > 0) row.scrollLeft += after;
}

/** Nothing in the list has this name. The API knows other spellings: 상해 is 상하이. */
function useSpelledCity(typed: string, cities: City[]) {
  const [asked, setAsked] = useState('');
  const isWhole = typed !== '' && !LONE_LETTER.test(typed);
  useEffect(() => {
    const timer = setTimeout(() => {
      setAsked(isWhole ? typed : '');
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [typed, isWhole]);
  const picks = useQuery({ ...cityPicksQuery(asked), enabled: asked !== '', retry: false });
  const isAnswer = isWhole && asked === typed;
  return {
    city: isAnswer ? cities.find((city) => city.city === picks.data?.city) : undefined,
    isPending: isWhole && (!isAnswer || picks.isLoading),
  };
}

interface TileProps {
  /** On the map */
  pinId: number;
  city: City;
  search: ListSearch;
  isOpen: boolean;
  /** What the heading above does not say */
  tells: 'country' | 'places';
}

function CityTile({ pinId, city, search, isOpen, tells }: TileProps) {
  const [hovered, setHovered] = useHoveredPlace();
  const photo = cityPhoto(city.city);
  const added = useTrip()
    .days.flat()
    .filter((place) => place.city === city.city).length;
  const leave = () => {
    setHovered(null);
  };
  const isCountrySaid = !city.country || city.country === city.city || isHome(city);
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
            {added > 0
              ? `내 일정에 ${added}곳`
              : tells === 'country' && !isCountrySaid
                ? city.country
                : `장소 ${city.placeCount}곳`}
          </small>
        </span>
        {isOpen && <Icon name="check" />}
      </Link>
    </li>
  );
}

const NO_DAYS: never[] = [];
