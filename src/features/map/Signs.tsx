import type { Map as MapLibre } from 'maplibre-gl';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { cityPhoto } from '../../components/cityPhotos';
import type { City } from '../../lib/api/types';
import styles from './MapView.module.css';
import type { Box } from '../../lib/area';
import type { Here, Taken } from './neighbours';
import { neighboursOf, placeSigns, signAt } from './neighbours';

/** Farther away the signs would lie on the open city, and on each other. */
const SHOWN_FROM = 8;

/** From where a sign belongs to where it has room */
interface Offset {
  x: number;
  y: number;
  isSmall: boolean;
}

const within = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

interface SignsProps {
  map: MapLibre;
  here: Here;
  cities: City[];
  /** The part of the map that is seen */
  seen: () => Box;
  /** What lies on the map now. Another function when that changes without a move */
  taken: () => Taken;
  /** Of the panel: with it changes what is seen */
  height: string | null;
  hrefOf: (city: City) => string;
  onGo: (city: City) => void;
}

/** The way to the cities close by: at the edge of the map, or on them once they are in sight. */
export function Signs({ map, here, cities, seen, taken, height, hrefOf, onGo }: SignsProps) {
  const nav = useRef<HTMLElement>(null);
  const signs = useRef(new Map<string, HTMLAnchorElement>());
  const neighbours = useMemo(() => neighboursOf(here, cities), [here, cities]);

  // Without React: they move with every frame of the map.
  const offsets = useRef(new Map<string, Offset | null>());
  useLayoutEffect(() => {
    const shownSigns = () =>
      neighbours.flatMap(({ city }) => {
        const sign = signs.current.get(city.city);
        return sign ? [{ city, sign }] : [];
      });
    /** At their edge, as far aside as they were when the map came to rest */
    const follow = () => {
      const box = seen();
      const isFar = map.getZoom() < SHOWN_FROM;
      for (const { city, sign } of shownSigns()) {
        const offset = offsets.current.get(city.city);
        sign.hidden = isFar || offset === null;
        if (sign.hidden) continue;
        const { offsetWidth: width, offsetHeight: height } = sign;
        const at = map.project(city);
        const base = signAt(at, box, { width, height });
        const x = within(base.x + (offset?.x ?? 0), box.left + width / 2, box.right - width / 2);
        const y = within(base.y + (offset?.y ?? 0), box.top + height / 2, box.bottom - height / 2);
        sign.style.transform = `translate(${Math.round(x - width / 2)}px, ${Math.round(y - height / 2)}px)`;
        sign.classList.toggle(styles.reached ?? '', base.angle === null);
        sign.style.setProperty('--way', `${Math.atan2(at.y - y, at.x - x)}rad`);
      }
    };
    /** Only at rest they give way to the pins: on the way there they would jump about. */
    const settle = () => {
      const box = seen();
      const found = shownSigns();
      const wishes = found.map(({ city, sign }) => {
        const before = offsets.current.get(city.city);
        const at = map.project(city);
        sign.hidden = false;
        const sizeOf = (isSmall: boolean) => {
          sign.classList.toggle(styles.small ?? '', isSmall);
          return { width: sign.offsetWidth, height: sign.offsetHeight };
        };
        const [full, small] = [sizeOf(false), sizeOf(true)];
        const base = signAt(at, box, before?.isSmall ? small : full);
        const now = before
          ? { x: base.x + before.x, y: base.y + before.y, isSmall: before.isSmall }
          : undefined;
        return { city: at, full, small, now };
      });
      placeSigns(wishes, box, taken()).forEach((spot, i) => {
        const [one, wish] = [found[i], wishes[i]];
        if (!one || !wish) return;
        one.sign.classList.toggle(styles.small ?? '', spot?.isSmall);
        const base = signAt(wish.city, box, spot?.isSmall ? wish.small : wish.full);
        offsets.current.set(
          one.city.city,
          spot && { x: spot.x - base.x, y: spot.y - base.y, isSmall: spot.isSmall },
        );
      });
      follow();
    };
    const start = () => {
      nav.current?.classList.remove(styles.settling ?? '');
    };
    const end = () => {
      nav.current?.classList.add(styles.settling ?? '');
      settle();
    };
    if (map.isMoving()) follow();
    else settle();
    map.on('movestart', start);
    map.on('move', follow);
    map.on('moveend', end);
    map.on('resize', settle);
    return () => {
      map.off('movestart', start);
      map.off('move', follow);
      map.off('moveend', end);
      map.off('resize', settle);
    };
  }, [map, neighbours, seen, taken, height]);

  if (neighbours.length === 0) return null;
  return (
    <nav ref={nav} className={styles.signs} aria-label="가까운 도시">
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
