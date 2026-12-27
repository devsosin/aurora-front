import type { Map as MapLibre } from 'maplibre-gl';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { cityPhoto } from '../../components/cityPhotos';
import type { City } from '../../lib/api/types';
import styles from './MapView.module.css';
import type { Box } from './neighbours';
import { neighboursOf, signAt } from './neighbours';

/** Farther away the signs would lie on the open city, and on each other. */
const SHOWN_FROM = 8;

interface SignsProps {
  map: MapLibre;
  here: City;
  cities: City[];
  /** The part of the map that is seen */
  seen: () => Box;
  /** Of the panel: with it changes what is seen */
  height: string | null;
  hrefOf: (city: City) => string;
  onGo: (city: City) => void;
}

/** The way to the cities close by: at the edge of the map, or on them once they are in sight. */
export function Signs({ map, here, cities, seen, height, hrefOf, onGo }: SignsProps) {
  const signs = useRef(new Map<string, HTMLAnchorElement>());
  const neighbours = useMemo(() => neighboursOf(here, cities), [here, cities]);

  // Without React: they move with every frame of the map.
  useLayoutEffect(() => {
    const place = () => {
      const box = seen();
      for (const { city } of neighbours) {
        const sign = signs.current.get(city.city);
        if (!sign) continue;
        sign.hidden = map.getZoom() < SHOWN_FROM;
        const { offsetWidth: width, offsetHeight: height } = sign;
        const { x, y, angle } = signAt(map.project(city), box, { width, height });
        sign.style.transform = `translate(${Math.round(x - width / 2)}px, ${Math.round(y - height / 2)}px)`;
        sign.classList.toggle(styles.reached ?? '', angle === null);
        sign.style.setProperty('--way', `${angle ?? 0}rad`);
      }
    };
    place();
    map.on('move', place);
    map.on('resize', place);
    return () => {
      map.off('move', place);
      map.off('resize', place);
    };
  }, [map, neighbours, seen, height]);

  if (neighbours.length === 0) return null;
  return (
    <nav className={styles.signs} aria-label="가까운 도시">
      {neighbours.map(({ city, km }) => {
        const photo = cityPhoto(city.city);
        return (
          <a
            key={city.city}
            ref={(element) => {
              if (element) signs.current.set(city.city, element);
              else signs.current.delete(city.city);
            }}
            className={styles.sign}
            href={hrefOf(city)}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              onGo(city);
            }}
          >
            {photo && <img src={photo.small} alt="" />}
            <span>
              {city.city} <small>{Math.round(km)}km</small>
            </span>
            <Icon name="go" />
          </a>
        );
      })}
    </nav>
  );
}
