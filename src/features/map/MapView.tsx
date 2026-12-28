import type { GeoJSONSource, Map as MapLibre } from 'maplibre-gl';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { use, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, categoryIcon } from '../../components/Icon';
import { colorVar } from '../../components/dayColor';
import { MapBare, MapLoading } from '../../components/MapMessage';
import type { MapPlace, Stage } from '../../components/mapStage';
import { PanelContext } from '../../components/panel';
import { hasRouteCard, isMotionReduced, isNarrow } from '../../components/screen';
import { photoOf } from '../../components/photos';
import type { PlacePin } from '../../lib/api/types';
import styles from './MapView.module.css';
import type { PinLook } from './pins';
import { inFirstView, pinLabel, pinLooks, sameLooks } from './pins';
import type { DayLine } from './ribbon';
import { ribbons } from './ribbon';
import { ROUTE_SOURCE, TILE_SOURCE, mapStyle } from './style';

setWorkerUrl(workerUrl);

const PLACE_ZOOM = 12.6;
/** Closest that the map moves for a list, and for several places that lead it: they need the room */
const LIST_ZOOM = 14;
const LEAD_ZOOM = 16;
const MOVE_MS = 600;
/** Marker offsets that put the middle of a pin on its place */
const OFFSET = { photo: -24, number: -12, dot: -7 };
const DOT: PinLook = { kind: 'dot', shift: 0 };
/** Of the route card and its margins */
const CARD_WIDTH = 344;

const moveTime = () => (isMotionReduced() ? 0 : MOVE_MS);
/** On a phone the panel covers so much of the lower end (`covered`). */
const padding = (covered: number) =>
  isNarrow()
    ? { top: 40, bottom: 40 + covered, left: 50, right: 50 }
    : { top: 60, bottom: 60, left: 60, right: hasRouteCard() ? CARD_WIDTH + 56 : 60 };
/** Around places that must show as a whole: a pin with two lines of name, the buttons and the credit */
const leadPadding = (covered: number) =>
  isNarrow()
    ? { top: 36, bottom: 68 + covered, left: 52, right: 52 }
    : { ...padding(covered), top: 50, bottom: 90, left: 100 };

interface MapViewProps {
  stage: Stage;
  /** The user's route, or the one that is looked at */
  lines: DayLine[];
  /** The day that was asked for, a new array each time */
  day: PlacePin[] | null;
  hovered: number | null;
  dark: boolean;
  onHover: (id: number | null) => void;
  onOpen: (place: MapPlace) => void;
  hrefOf: (place: MapPlace) => string;
}

function createMap(
  container: HTMLElement,
  dark: boolean,
  lines: DayLine[],
  first?: PlacePin,
): MapLibre {
  const map = new MapLibreMap({
    container,
    style: mapStyle(dark, lines),
    center: first ? [first.lng, first.lat] : [121.56, 25.06],
    zoom: 10,
    maxZoom: 18,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    localIdeographFontFamily: '"Pretendard Variable", Pretendard, sans-serif',
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new AttributionControl({ compact: false }), 'bottom-left');
  map.addControl(new NavigationControl({ showCompass: false }), 'top-left');
  return map;
}

/** From the middle of the map to the middle of what can be seen of it */
const middle = (covered: number): [number, number] => [
  hasRouteCard() ? -CARD_WIDTH / 2 : 0,
  -covered / 2,
];

function moveToPlace(map: MapLibre, { lng, lat }: PlacePin, covered: number, duration: number) {
  map.easeTo({
    center: [lng, lat],
    zoom: Math.max(map.getZoom(), PLACE_ZOOM),
    offset: middle(covered),
    duration,
  });
}

/** The map under the pages. It stays while pages change. Without WebGL it throws. */
export default function MapView({
  stage,
  lines,
  day,
  hovered,
  dark,
  onHover,
  onOpen,
  hrefOf,
}: MapViewProps) {
  const panel = use(PanelContext);
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'bare'>('loading');
  const [looks, setLooks] = useState<ReadonlyMap<number, PinLook>>(new Map());
  const { places, lead, selectedId, frame, preview, whole } = stage;

  const order = useMemo(() => orderInRoute(lines), [lines]);
  // The route comes before the list: its places keep their photo, or at least their number.
  const pins = useMemo(() => {
    const open = places.filter((place) => place.id === selectedId);
    const all: MapPlace[] = [
      ...open,
      ...places.slice(0, lead),
      ...lines.flatMap((line) => line.places),
      ...places,
    ];
    return [...new Map(all.map((place) => [place.id, place])).values()];
  }, [places, lead, selectedId, lines]);

  const start = useEffectEvent((element: HTMLElement) => {
    const created = createMap(element, dark, lines, (preview ?? places)[0]);
    setMap(created);
    return created;
  });
  useEffect(() => {
    if (!container.current) return;
    const created = start(container.current);
    // Not `load`: the map also reports that when no tile could be reached.
    created.on('sourcedata', (event) => {
      if (event.sourceId === TILE_SOURCE && event.tile) setStatus('ready');
    });
    // Before anything was drawn: the tiles cannot be reached. The pins do not need them.
    created.on('error', () => {
      setStatus((now) => (now === 'loading' ? 'bare' : now));
    });
    return () => {
      created.remove();
    };
  }, []);

  const styledDark = useRef(dark);
  useEffect(() => {
    if (!map || styledDark.current === dark) return;
    styledDark.current = dark;
    map.setStyle(mapStyle(dark, lines));
  }, [map, dark, lines]);

  useEffect(() => {
    if (!map) return;
    const draw = () => {
      const source = map.getSource<GeoJSONSource>(ROUTE_SOURCE);
      void source?.setData(ribbons(lines));
      return source !== undefined;
    };
    if (draw()) return;
    void map.once('style.load', draw);
    return () => {
      map.off('style.load', draw);
    };
  }, [map, lines]);

  // How large pins are depends on the zoom, and on what is hovered or open.
  useEffect(() => {
    if (!map) return;
    let request = 0;
    const update = () => {
      const active = new Set([hovered, selectedId].filter((id) => id !== null));
      const points = pins.map(({ id, lng, lat }) => {
        const { x, y } = map.project([lng, lat]);
        return { id, x, y };
      });
      const next = pinLooks(
        points,
        active,
        new Set(order.keys()),
        new Set(places.slice(0, lead).map((place) => place.id)),
      );
      setLooks((old) => (sameLooks(old, next) ? old : next));
    };
    const schedule = () => {
      request ||= requestAnimationFrame(() => {
        request = 0;
        update();
      });
    };
    schedule();
    map.on('zoom', schedule);
    return () => {
      map.off('zoom', schedule);
      cancelAnimationFrame(request);
    };
  }, [map, pins, places, lead, order, hovered, selectedId]);

  // Moves to all places of a new list, to an opened place, and back to where the list was.
  const camera = useRef<{ frame: string; back: { center: [number, number]; zoom: number } | null }>(
    {
      frame: '',
      back: null,
    },
  );
  useEffect(() => {
    const targets = preview ?? places;
    // Without a height the map is hidden: it moves when a page shows it again.
    if (!map || targets.length === 0 || !map.getContainer().clientHeight) return;
    map.resize();
    const last = camera.current;
    const selected = places.find((place) => place.id === selectedId);
    const duration = last.frame || last.back ? moveTime() : 0;
    const covered = panel.covered();
    if (selected) {
      if (last.frame && !last.back) {
        last.back = { center: map.getCenter().toArray(), zoom: map.getZoom() };
      }
      moveToPlace(map, selected, covered, duration);
    } else if (last.frame !== frame) {
      const bounds = new LngLatBounds();
      const inSight =
        whole || preview
          ? targets
          : lead > 0
            ? places.slice(0, lead)
            : inFirstView(targets, isNarrow());
      inSight.forEach(({ lng, lat }) => bounds.extend([lng, lat]));
      map.fitBounds(bounds, {
        padding: lead > 0 ? leadPadding(covered) : padding(covered),
        maxZoom: lead > 1 ? LEAD_ZOOM : LIST_ZOOM,
        duration,
      });
      camera.current = { frame, back: null };
    } else if (last.back) {
      map.easeTo({ ...last.back, duration });
      last.back = null;
    }
  }, [map, panel, places, lead, preview, whole, selectedId, frame]);

  useEffect(() => {
    if (!map || !day) return;
    const bounds = new LngLatBounds();
    day.forEach(({ lng, lat }) => bounds.extend([lng, lat]));
    map.fitBounds(bounds, {
      padding: padding(panel.covered()),
      maxZoom: LIST_ZOOM,
      duration: moveTime(),
    });
  }, [map, panel, day]);

  // The credit of the map stays above the panel.
  useEffect(() => {
    const credit = map?.getContainer().querySelector<HTMLElement>('.maplibregl-ctrl-bottom-left');
    return credit ? panel.carry(credit) : undefined;
  }, [map, panel]);

  const open = (place: MapPlace) => {
    onOpen(place);
    if (!map || place.id !== selectedId) return;
    // Its page is open already, so nothing else brings it into view.
    panel.raise();
    moveToPlace(map, place, panel.covered(), moveTime());
  };

  return (
    <div className={styles.frame}>
      {status === 'bare' && <MapBare />}
      <div ref={container} className={styles.map} role="region" aria-label="지도" />
      {status === 'loading' && pins.length === 0 && <MapLoading />}
      {map &&
        pins.map((place, rank) => (
          <Pin
            key={place.id}
            map={map}
            place={place}
            look={looks.get(place.id) ?? DOT}
            order={order.get(place.id)}
            active={place.id === hovered || place.id === selectedId}
            // Numbers lie over photos and those over dots, the more important ones on top.
            depth={
              { number: 2, photo: 1, dot: 0 }[looks.get(place.id)?.kind ?? 'dot'] * pins.length +
              pins.length -
              rank
            }
            href={hrefOf(place)}
            onHover={onHover}
            onOpen={open}
          />
        ))}
    </div>
  );
}

interface Order {
  number: number;
  color: string;
  label: string;
}

const orderInRoute = (lines: DayLine[]) =>
  new Map<number, Order>(
    lines.flatMap(({ places, color }, day) =>
      places.map(({ id }, i) => {
        const label = `${lines.length > 1 ? `${day + 1}일차 ` : ''}${i + 1}번째`;
        return [id, { number: i + 1, color, label }] as const;
      }),
    ),
  );

interface PinProps {
  map: MapLibre;
  place: MapPlace;
  look: PinLook;
  /** In the route, if it is there */
  order?: Order;
  active: boolean;
  depth: number;
  href: string;
  onHover: (id: number | null) => void;
  onOpen: (place: MapPlace) => void;
}

function Pin({ map, place, look, order, active, depth, href, onHover, onOpen }: PinProps) {
  const { id, lng, lat } = place;
  const { kind, shift } = look;
  const [marker] = useState(
    () =>
      new Marker({
        element: document.createElement('div'),
        anchor: 'top',
        offset: [0, OFFSET.photo],
      }),
  );
  useEffect(() => {
    marker.setLngLat([lng, lat]).addTo(map);
    return () => {
      marker.remove();
    };
  }, [marker, map, lng, lat]);
  useEffect(() => {
    marker.setOffset([shift, OFFSET[kind]]);
    marker.getElement().style.zIndex = String(active ? 1000 : depth);
  }, [marker, kind, shift, active, depth]);

  const photo = photoOf(id);
  const isClosed = place.status?.kind === 'closed';
  const className = [styles.pin, kind !== 'photo' && styles[kind], active && styles.on]
    .filter(Boolean)
    .join(' ');
  return createPortal(
    <a
      className={className}
      href={href}
      aria-label={order ? `${place.name}, ${order.label}` : place.name}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        onOpen(place);
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') onHover(id);
      }}
      onPointerLeave={() => {
        onHover(null);
      }}
      onFocus={() => {
        onHover(id);
      }}
      onBlur={() => {
        onHover(null);
      }}
    >
      <span
        className={isClosed ? `${styles.photo} ${styles.closed}` : styles.photo}
        style={photo && { backgroundImage: `url(${photo.small})` }}
      >
        {!photo && <Icon name={categoryIcon(place.category)} />}
        {order && (
          <span className={styles.order} style={colorVar(order.color)}>
            {order.number}
          </span>
        )}
      </span>
      <span className={styles.name}>{pinLabel(place)}</span>
    </a>,
    marker.getElement(),
  );
}
