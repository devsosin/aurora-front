import type { GeoJSONSource, Map as MapLibre, MapLibreEvent } from 'maplibre-gl';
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
import { use, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, categoryIcon } from '../../components/Icon';
import { colorVar } from '../../components/dayColor';
import { MapBare, MapLoading } from '../../components/MapMessage';
import type { MapPlace, Stage } from '../../components/mapStage';
import { PanelContext } from '../../components/panel';
import { CARD_WIDTH, hasRouteCard, isMotionReduced, isNarrow } from '../../components/screen';
import { cityPhoto } from '../../components/cityPhotos';
import { photoOf } from '../../components/photos';
import type { City, PlacePin } from '../../lib/api/types';
import type { Bounds, Box, View } from '../../lib/area';
import { formatView, waitBefore } from '../../lib/area';
import styles from './MapView.module.css';
import { Signs } from './Signs';
import { nearestLabel } from './label';
import type { Here, Taken } from './neighbours';
import { neighboursOf } from './neighbours';
import type { PinLook } from './pins';
import { cityLooks, inFirstView, pinBoxes, pinLabel, pinLooks, sameLooks } from './pins';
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
const OFFSET = { photo: -24, number: -12, name: -14, dot: -7 };
/** Closer by so much, cities that cover each other are apart. */
const CLOSER = 2;
/** Most of the world, rather than a city that nobody asked for */
const NOWHERE = { center: [100, 25] as [number, number], zoom: 1.5 };
const DOT: PinLook = { kind: 'dot', shift: 0 };
/** On a phone, above the pins of a list: a sign has its place there. */
const SIGN_ROOM = 80;
/** On a wide map, under the button that opens the trip: 16 above it, 44 high, and a gap */
const BELOW_BUTTON = 72;

const moveTime = () => (isMotionReduced() ? 0 : MOVE_MS);
/** On a phone the panel covers so much of the lower end (`covered`). */
const padding = (covered: number, hasCard: boolean, top = 40) =>
  isNarrow()
    ? { top, bottom: 40 + covered, left: 50, right: 50 }
    : { top: 60, bottom: 60, left: 60, right: hasCard ? CARD_WIDTH + 56 : 60 };
/** Around places that must show as a whole: a pin with two lines of name, the buttons and the credit */
const leadPadding = (covered: number, hasCard: boolean) =>
  isNarrow()
    ? { top: 36, bottom: 68 + covered, left: 52, right: 52 }
    : { ...padding(covered, hasCard), top: 50, bottom: 90, left: 100 };

/** From where one looks to the cities close by */
export interface Way {
  here: Here;
  cities: City[];
}

interface MapViewProps {
  stage: Stage;
  /** The user's route, or the one that is looked at */
  lines: DayLine[];
  /** Kept for the trip, without a day */
  undated: MapPlace[];
  /** That a place is in another trip, by its ID */
  others: ReadonlyMap<number, string>;
  /** What of the user's trip lies on a wide map */
  trip: 'nothing' | 'button' | 'card';
  /** The day that was asked for, a new array each time */
  day: PlacePin[] | null;
  hovered: number | null;
  /** The one that is open, or was when one began to choose another */
  city: string | undefined;
  /** Where the map begins when there is nothing to show yet */
  start: City | undefined;
  dark: boolean;
  /** null where the page is not about an area as a whole */
  way: Way | null;
  /** Of the panel on a phone */
  height: string | null;
  onHover: (id: number | null) => void;
  onOpen: (place: MapPlace) => void;
  hrefOf: (place: MapPlace) => string;
  /** Somebody has moved the map, and it rests. null where the page does not follow it */
  onRest: ((view: View) => void) | null;
  /** An area that has no name but maybe on the map */
  asked: { frame: string; bounds: Bounds } | null;
  onLabel: (label: { frame: string; name: string | null }) => void;
  onGo: (city: City) => void;
  hrefOfCity: (city: City) => string;
}

function createMap(
  container: HTMLElement,
  dark: boolean,
  lines: DayLine[],
  first?: Pick<PlacePin, 'lat' | 'lng'>,
): MapLibre {
  const map = new MapLibreMap({
    container,
    style: mapStyle(dark, lines),
    ...(first ? { center: [first.lng, first.lat], zoom: 10 } : NOWHERE),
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
const middle = (covered: number, hasCard = false): [number, number] => [
  hasCard ? -CARD_WIDTH / 2 : 0,
  -covered / 2,
];

function moveToPlace(
  map: MapLibre,
  { lng, lat }: PlacePin,
  offset: [number, number],
  duration: number,
) {
  map.easeTo({
    center: [lng, lat],
    zoom: Math.max(map.getZoom(), PLACE_ZOOM),
    offset,
    duration,
  });
}

/** The map under the pages. It stays while pages change. Without WebGL it throws. */
export default function MapView({
  stage,
  lines,
  undated,
  others,
  trip,
  day,
  hovered,
  city,
  start,
  dark,
  way,
  height,
  onHover,
  onOpen,
  hrefOf,
  onRest,
  asked,
  onLabel,
  onGo,
  hrefOfCity,
}: MapViewProps) {
  const panel = use(PanelContext);
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'bare'>('loading');
  const [looks, setLooks] = useState<ReadonlyMap<number, PinLook>>(new Map());
  const { places, lead, selectedId, frame, view, preview, whole } = stage;
  /** The cities of the map are there to choose from: the card with the route is not. */
  const isChoice = places[0]?.opens !== undefined;
  const hasSigns = way !== null && neighboursOf(way.here, way.cities).length > 0;

  const order = useMemo(() => orderInRoute(lines), [lines]);
  /** With a number or a check on them */
  const marked = useMemo(
    () => new Set([...order.keys(), ...undated.map(({ id }) => id)]),
    [order, undated],
  );
  const hasCard = trip === 'card' && hasRouteCard();
  // Not reactive: the map stays where it is when the card opens or closes.
  const isCardOpen = useEffectEvent(() => hasCard);
  // The route comes before the list: its places keep their photo, or at least their number.
  const pins = useMemo(() => {
    const open = places.filter((place) => place.id === selectedId);
    const all: MapPlace[] = [
      ...open,
      ...places.slice(0, lead),
      ...lines.flatMap((line) => line.places),
      ...undated,
      ...places,
    ];
    return [...new Map(all.map((place) => [place.id, place])).values()];
  }, [places, lead, selectedId, lines, undated]);

  const begin = useEffectEvent((element: HTMLElement) => {
    const created = createMap(element, dark, lines, view ?? (preview ?? places)[0] ?? start);
    setMap(created);
    return created;
  });
  useEffect(() => {
    if (!container.current) return;
    const created = begin(container.current);
    // Not `load`: the map also reports that when no tile could be reached.
    created.on('sourcedata', (event) => {
      if (event.sourceId === TILE_SOURCE && event.tile) setStatus('ready');
    });
    // Before anything was drawn: the tiles cannot be reached. The pins do not need them.
    created.on('error', () => {
      setStatus((now) => (now === 'loading' ? 'bare' : now));
    });
    // The library sees no release over what lies on the map or beside it: the drag would go on.
    const release = (event: MouseEvent) => {
      const inside = created.getCanvasContainer();
      if (!created.dragPan.isActive() || inside.contains(event.target as Node)) return;
      const { button, clientX, clientY } = event;
      inside.dispatchEvent(new MouseEvent('mouseup', { button, clientX, clientY }));
    };
    window.addEventListener('mouseup', release);
    return () => {
      window.removeEventListener('mouseup', release);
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

  const measure = useCallback(
    (map: MapLibre, active: ReadonlySet<number>) => {
      const points = pins.map(({ id, lng, lat }) => {
        const { x, y } = map.project([lng, lat]);
        return { id, x, y };
      });
      const looks = isChoice
        ? cityLooks(points, active)
        : pinLooks(points, active, marked, new Set(places.slice(0, lead).map((place) => place.id)));
      return { points, looks };
    },
    [pins, places, lead, isChoice, marked],
  );

  // How large pins are depends on the zoom, and on what is hovered or open.
  useEffect(() => {
    if (!map) return;
    let request = 0;
    const update = () => {
      const active = new Set([hovered, selectedId].filter((id) => id !== null));
      const next = measure(map, active).looks;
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
  }, [map, measure, hovered, selectedId]);

  // A movement that began where the list did not follow must not end as a move of the list: a fling
  // on the map of all cities would take the chosen city's address with it.
  const follows = onRest !== null;
  useEffect(() => {
    if (follows) map?.stop();
  }, [map, follows]);

  // Moves to where a new list is, to an opened place, and back to where the list was.
  const camera = useRef<{
    /** Of the stage: where the map is, apart from an open place */
    frame: string;
    /** Somebody has moved the map on from this frame, and the stage does not know it yet. */
    left: string | null;
    back: { center: [number, number]; zoom: number } | null;
    selected: number | null;
  }>({ frame: '', left: null, back: null, selected: null });
  useEffect(() => {
    const targets = preview ?? places;
    // Without a height the map is hidden: it moves when a page shows it again.
    if (!map || (!view && targets.length === 0) || !map.getContainer().clientHeight) return;
    const last = camera.current;
    const selected = places.find((place) => place.id === selectedId);
    const duration = last.frame || last.back ? moveTime() : 0;
    const covered = panel.covered();
    if (selected) {
      last.left = null;
      // Once: the places around it change when somebody moves the map on from here.
      if (last.selected === selected.id) return;
      last.selected = selected.id;
      if (last.frame && !last.back) {
        last.back = { center: map.getCenter().toArray(), zoom: map.getZoom() };
      }
      map.resize();
      moveToPlace(map, selected, middle(covered, isCardOpen()), duration);
      return;
    }
    // Its page is open, but where it is has not come yet.
    if (selectedId !== null) return;
    last.selected = null;
    // Where the next list is has not come yet: what is shown now belongs to the last one.
    if (!frame || last.left === frame) return;
    last.left = null;
    if (last.frame !== frame) {
      camera.current = { ...last, frame, back: null };
      // Only here: it ends every movement, and somebody may be dragging the map while a list comes.
      map.resize();
      if (view) {
        map.flyTo({
          center: [view.lng, view.lat],
          zoom: view.zoom,
          offset: middle(covered),
          duration,
        });
        return;
      }
      const bounds = new LngLatBounds();
      const inSight =
        whole || preview
          ? targets
          : lead > 0
            ? places.slice(0, lead)
            : inFirstView(targets, isNarrow());
      inSight.forEach(({ lng, lat }) => bounds.extend([lng, lat]));
      map.fitBounds(bounds, {
        padding:
          lead > 0
            ? leadPadding(covered, !isChoice && isCardOpen())
            : padding(covered, isCardOpen(), hasSigns ? SIGN_ROOM : undefined),
        maxZoom: lead > 1 ? LEAD_ZOOM : LIST_ZOOM,
        duration,
      });
    } else if (last.back) {
      map.easeTo({ ...last.back, duration });
      last.back = null;
    }
  }, [map, panel, places, lead, isChoice, hasSigns, preview, whole, selectedId, frame, view]);

  useEffect(() => {
    if (!map || !day?.length) return;
    const bounds = new LngLatBounds();
    day.forEach(({ lng, lat }) => bounds.extend([lng, lat]));
    map.fitBounds(bounds, {
      padding: padding(panel.covered(), isCardOpen()),
      maxZoom: LIST_ZOOM,
      duration: moveTime(),
    });
  }, [map, panel, day]);

  // The list follows when somebody moves the map and leaves it there, not when the app moves it.
  const sent = useRef<number[]>([]);
  const report = useEffectEvent(() => {
    if (!map || !onRest) return;
    const { clientWidth, clientHeight } = map.getContainer();
    const [right, down] = middle(panel.covered());
    const { lat, lng } = map.unproject([clientWidth / 2 + right, clientHeight / 2 + down]);
    const next = { lat, lng, zoom: map.getZoom() };
    const frameOfNext = `at|${formatView(next)}`;
    if (frameOfNext === camera.current.frame) return;
    sent.current = [...sent.current.filter((time) => performance.now() - time < 60_000)];
    sent.current.push(performance.now());
    // It is there already. An open place stays open, but the way back from it is a new one.
    const left = selectedId === null && frame !== frameOfNext ? frame : null;
    camera.current = { ...camera.current, frame: frameOfNext, left, back: null };
    onRest(next);
  });
  useEffect(() => {
    if (!map || !follows) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      clearTimeout(timer);
    };
    const end = (event: MapLibreEvent) => {
      // Only what someone does has one, not what the app does.
      if (!event.originalEvent) return;
      clearTimeout(timer);
      timer = setTimeout(report, waitBefore(sent.current, performance.now()));
    };
    map.on('movestart', start);
    map.on('moveend', end);
    return () => {
      start();
      map.off('movestart', start);
      map.off('moveend', end);
    };
  }, [map, follows]);

  // The names on the map, where the API has none. They may still be on their way.
  const answer = useEffectEvent(onLabel);
  useEffect(() => {
    if (!map || !asked) return;
    const { frame, bounds } = asked;
    const look = (isLast: boolean) => {
      const name = map.getSource(TILE_SOURCE) ? nearestLabel(map, bounds) : null;
      if (name === null && !isLast) return false;
      answer({ frame, name });
      return true;
    };
    if (look(map.loaded() && !map.isMoving())) return;
    const onIdle = () => {
      look(true);
    };
    void map.once('idle', onIdle);
    return () => {
      map.off('idle', onIdle);
    };
  }, [map, asked]);

  const seen = useCallback((): Box => {
    const { clientWidth, clientHeight } = map?.getContainer() ?? {
      clientWidth: 0,
      clientHeight: 0,
    };
    return isNarrow()
      ? { left: 8, top: 8, right: clientWidth - 8, bottom: clientHeight - panel.covered() - 28 }
      : {
          left: 64, // Next to the buttons
          // Below the button of the trip, or beside its card
          top: trip === 'button' && hasRouteCard() ? BELOW_BUTTON : 16,
          right: clientWidth - 16 - (trip === 'card' && hasRouteCard() ? CARD_WIDTH : 0),
          bottom: clientHeight - 36,
        };
  }, [map, panel, trip]);

  // Measured anew, and not from `looks`: those are drawn a moment later. What is only pointed at does
  // not count: signs would move away under the pointer.
  const taken = useCallback((): Taken => {
    const all: Taken = { photos: [], numbers: [] };
    if (!map) return all;
    const { points, looks } = measure(map, new Set(selectedId === null ? [] : [selectedId]));
    points.forEach((point, i) => {
      const [look, place] = [looks.get(point.id), pins[i]];
      if (!look || !place) return;
      const boxes = pinBoxes(point, look, {
        label: pinLabel(place),
        isNumbered: marked.has(point.id),
        isOpen: point.id === selectedId,
      });
      all[look.kind === 'number' ? 'numbers' : 'photos'].push(...boxes);
    });
    return all;
  }, [map, measure, pins, marked, selectedId]);

  // The credit of the map stays above the panel.
  useEffect(() => {
    const credit = map?.getContainer().querySelector<HTMLElement>('.maplibregl-ctrl-bottom-left');
    return credit ? panel.carry(credit) : undefined;
  }, [map, panel]);

  const open = (place: MapPlace, wasDot: boolean) => {
    // Nobody can tell what they chose: closer up it has a name.
    if (map && place.opens && wasDot) {
      map.easeTo({
        center: place,
        zoom: map.getZoom() + CLOSER,
        offset: middle(panel.covered()),
        duration: moveTime(),
      });
      return;
    }
    onOpen(place);
    if (!map || place.id !== selectedId) return;
    // Its page is open already, so nothing else brings it into view.
    panel.raise();
    moveToPlace(map, place, middle(panel.covered(), hasCard), moveTime());
  };

  return (
    <div className={styles.frame}>
      {status === 'bare' && <MapBare />}
      <div className={styles.area}>
        <div ref={container} className={styles.map} role="region" aria-label="지도" />
        {map && way && (
          <Signs
            map={map}
            here={way.here}
            cities={way.cities}
            seen={seen}
            taken={taken}
            height={height}
            hrefOf={hrefOfCity}
            onGo={onGo}
          />
        )}
      </div>
      {status === 'loading' && pins.length === 0 && <MapLoading />}
      {map &&
        pins.map((place, rank) => (
          <Pin
            key={place.id}
            map={map}
            place={place}
            look={looks.get(place.id) ?? DOT}
            order={order.get(place.id)}
            isKept={marked.has(place.id)}
            mark={others.get(place.id)}
            active={place.id === hovered || place.id === selectedId}
            isHere={place.opens !== undefined && place.opens.city === city}
            // Numbers lie over photos and those over dots, the more important ones on top.
            depth={
              { number: 2, name: 2, photo: 1, dot: 0 }[looks.get(place.id)?.kind ?? 'dot'] *
                pins.length +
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
  /** For the trip, on a day or not */
  isKept: boolean;
  /** That it is in another trip */
  mark?: string;
  active: boolean;
  /** The city that is open */
  isHere: boolean;
  depth: number;
  href: string;
  onHover: (id: number | null) => void;
  /** `wasDot`: a finger met nothing but a dot */
  onOpen: (place: MapPlace, wasDot: boolean) => void;
}

function Pin({
  map,
  place,
  look,
  order,
  isKept,
  mark,
  active,
  isHere,
  depth,
  href,
  onHover,
  onOpen,
}: PinProps) {
  const { id, lng, lat, opens } = place;
  // The focus that comes with a touch makes the pin large before the click.
  const wasDot = useRef(false);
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

  const photo = opens ? cityPhoto(opens.city) : photoOf(id);
  const isClosed = place.status?.kind === 'closed';
  const className = [
    styles.pin,
    kind !== 'photo' && styles[kind === 'name' ? 'nameOnly' : kind],
    active && styles.on,
    isHere && styles.here,
  ]
    .filter(Boolean)
    .join(' ');
  return createPortal(
    <a
      className={className}
      href={href}
      aria-label={[place.name, order ? order.label : isKept ? '담았어요' : mark]
        .filter(Boolean)
        .join(', ')}
      aria-current={isHere || undefined}
      onPointerDown={() => {
        wasDot.current = kind === 'dot';
      }}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        onOpen(place, wasDot.current);
        wasDot.current = false;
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
        {!order && !isKept && mark && (
          <span className={styles.other}>
            <Icon name="bag" />
          </span>
        )}
        {!order && isKept && (
          <span className={`${styles.order} ${styles.kept}`}>
            <Icon name="check" />
          </span>
        )}
      </span>
      <span className={styles.name}>{opens ? opens.city : pinLabel(place)}</span>
    </a>,
    marker.getElement(),
  );
}
