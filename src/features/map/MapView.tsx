import type { Map as MapLibre } from 'maplibre-gl';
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
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, categoryIcon } from '../../components/Icon';
import type { Stage } from '../../components/mapStage';
import { photoOf } from '../../components/photos';
import type { PlacePin } from '../../lib/api/types';
import styles from './MapView.module.css';
import { largePins, pinLabel } from './pins';
import { mapStyle } from './style';

setWorkerUrl(workerUrl);

const PLACE_ZOOM = 12.6;
const MOVE_MS = 600;
/** Marker offsets that put the middle of a photo or a dot on its place */
const PHOTO_OFFSET = -24;
const DOT_OFFSET = -7;

const moveTime = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : MOVE_MS;
const padding = () => (window.innerWidth < 900 ? { top: 40, bottom: 56, left: 50, right: 50 } : 60);

interface MapViewProps {
  stage: Stage;
  hovered: number | null;
  dark: boolean;
  onHover: (id: number | null) => void;
  onOpen: (id: number) => void;
  hrefOf: (id: number) => string;
}

function createMap(container: HTMLElement, dark: boolean, stage: Stage): MapLibre | null {
  const first = stage.places[0];
  try {
    const map = new MapLibreMap({
      container,
      style: mapStyle(dark),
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
  } catch (error) {
    console.error(error); // No WebGL
    return null;
  }
}

/** The map under the pages. It stays while pages change. */
export default function MapView({ stage, hovered, dark, onHover, onOpen, hrefOf }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [large, setLarge] = useState<ReadonlySet<number>>(new Set());
  const { places, selectedId, frame } = stage;

  const start = useEffectEvent((element: HTMLElement) => {
    const created = createMap(element, dark, stage);
    if (!created) setStatus('failed');
    setMap(created);
    return created;
  });
  useEffect(() => {
    if (!container.current) return;
    const created = start(container.current);
    void created?.once('load', () => {
      setStatus('ready');
    });
    return () => {
      created?.remove();
    };
  }, []);

  const styledDark = useRef(dark);
  useEffect(() => {
    if (!map || styledDark.current === dark) return;
    styledDark.current = dark;
    map.setStyle(mapStyle(dark));
  }, [map, dark]);

  // Which pins are large depends on the zoom, and on what is hovered or open.
  useEffect(() => {
    if (!map) return;
    let request = 0;
    const update = () => {
      const active = new Set([hovered, selectedId].filter((id) => id !== null));
      const points = places.map(({ id, lng, lat }) => {
        const { x, y } = map.project([lng, lat]);
        return { id, x, y };
      });
      const next = largePins(points, active);
      setLarge((old) =>
        old.size === next.size && [...old].every((id) => next.has(id)) ? old : next,
      );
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
  }, [map, places, hovered, selectedId]);

  // Moves to all places of a new list, to an opened place, and back to where the list was.
  const camera = useRef<{ frame: string; back: { center: [number, number]; zoom: number } | null }>(
    {
      frame: '',
      back: null,
    },
  );
  useEffect(() => {
    if (!map || places.length === 0) return;
    const last = camera.current;
    const selected = places.find((place) => place.id === selectedId);
    const duration = last.frame || last.back ? moveTime() : 0;
    if (selected) {
      if (last.frame && !last.back) {
        last.back = { center: map.getCenter().toArray(), zoom: map.getZoom() };
      }
      map.easeTo({
        center: [selected.lng, selected.lat],
        zoom: Math.max(map.getZoom(), PLACE_ZOOM),
        duration,
      });
    } else if (last.frame !== frame) {
      const bounds = new LngLatBounds();
      places.forEach(({ lng, lat }) => bounds.extend([lng, lat]));
      map.fitBounds(bounds, { padding: padding(), maxZoom: 14, duration });
      camera.current = { frame, back: null };
    } else if (last.back) {
      map.easeTo({ ...last.back, duration });
      last.back = null;
    }
  }, [map, places, selectedId, frame]);

  return (
    <>
      <div ref={container} className={styles.map} role="region" aria-label="지도" />
      {status === 'loading' && <p className={styles.message}>지도를 불러오는 중이에요.</p>}
      {status === 'failed' && (
        <p className={styles.message}>이 브라우저에서는 지도를 그릴 수 없어요.</p>
      )}
      {map &&
        places.map((place, rank) => (
          <Pin
            key={place.id}
            map={map}
            place={place}
            large={large.has(place.id)}
            active={place.id === hovered || place.id === selectedId}
            // Photos lie over dots, the more important ones on top.
            depth={large.has(place.id) ? places.length * 2 - rank : 1}
            href={hrefOf(place.id)}
            onHover={onHover}
            onOpen={onOpen}
          />
        ))}
    </>
  );
}

interface PinProps {
  map: MapLibre;
  place: PlacePin;
  large: boolean;
  active: boolean;
  depth: number;
  href: string;
  onHover: (id: number | null) => void;
  onOpen: (id: number) => void;
}

function Pin({ map, place, large, active, depth, href, onHover, onOpen }: PinProps) {
  const { id, lng, lat } = place;
  const [marker] = useState(
    () =>
      new Marker({
        element: document.createElement('div'),
        anchor: 'top',
        offset: [0, PHOTO_OFFSET],
      }),
  );
  useEffect(() => {
    marker.setLngLat([lng, lat]).addTo(map);
    return () => {
      marker.remove();
    };
  }, [marker, map, lng, lat]);
  useEffect(() => {
    marker.setOffset([0, large ? PHOTO_OFFSET : DOT_OFFSET]);
    marker.getElement().style.zIndex = String(active ? 1000 : depth);
  }, [marker, large, active, depth]);

  const photo = photoOf(id);
  const className = [styles.pin, !large && styles.dot, active && styles.on]
    .filter(Boolean)
    .join(' ');
  return createPortal(
    <a
      className={className}
      href={href}
      aria-label={place.name}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        onOpen(id);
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
      <span className={styles.photo} style={photo && { backgroundImage: `url(${photo.url})` }}>
        {!photo && <Icon name={categoryIcon(place.category)} />}
      </span>
      <span className={styles.name}>{pinLabel(place)}</span>
    </a>,
    marker.getElement(),
  );
}
