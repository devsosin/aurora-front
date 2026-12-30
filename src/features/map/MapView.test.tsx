import { render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, it, vi } from 'vitest';
import { EMPTY_STAGE } from '../../components/mapStage';
import { pin } from '../../test/fixtures';
import MapView from './MapView';

// The real component, on a map that only records what it is told.
vi.unmock('./MapView');
const camera = vi.hoisted(() => ({ stop: vi.fn(), fitBounds: vi.fn(), flyTo: vi.fn() }));
vi.mock('maplibre-gl', () => {
  class Map {
    stop = camera.stop;
    fitBounds = camera.fitBounds;
    flyTo = camera.flyTo;
    touchZoomRotate = { disableRotation: () => undefined };
    keyboard = { disableRotation: () => undefined };
    on() {}
    off() {}
    once() {}
    remove() {}
    resize() {}
    addControl() {}
    getSource() {}
    getZoom = () => 10;
    project = () => ({ x: 0, y: 0 });
    getCanvasContainer = () => document.createElement('div');
    getContainer = () => ({ clientWidth: 800, clientHeight: 600, querySelector: () => null });
  }
  class Marker {
    addTo = () => this;
    remove = () => this;
    setLngLat = () => this;
    setOffset = () => this;
    getElement = () => document.createElement('div');
  }
  const LngLatBounds = vi.fn(
    class {
      extend = () => undefined;
    },
  );
  const Control = vi.fn();
  return {
    Map,
    Marker,
    LngLatBounds,
    AttributionControl: Control,
    NavigationControl: Control,
    setWorkerUrl: () => undefined,
  };
});

const nothing = () => undefined;
const props: ComponentProps<typeof MapView> = {
  stage: EMPTY_STAGE,
  lines: [],
  undated: [],
  others: new Map(),
  trip: 'nothing',
  day: null,
  hovered: null,
  city: undefined,
  start: undefined,
  dark: false,
  way: null,
  height: null,
  onHover: nothing,
  onOpen: nothing,
  hrefOf: () => '/',
  onRest: null,
  asked: null,
  onLabel: nothing,
  onGo: nothing,
  hrefOfCity: () => '/',
};

it('keeps the places of the last list from moving the map while the next one is unknown', () => {
  const stage = { ...EMPTY_STAGE, places: [pin(1, '탑')], frame: 'city|가상시' };
  const { rerender } = render(<MapView {...props} stage={stage} />);
  expect(camera.fitBounds).toHaveBeenCalledOnce();
  rerender(<MapView {...props} stage={{ ...stage, places: [pin(1, '탑')], frame: '' }} />);
  expect(camera.fitBounds).toHaveBeenCalledOnce();
});

it('ends a movement that began before the list followed the map', () => {
  const { rerender } = render(<MapView {...props} />);
  expect(camera.stop).not.toHaveBeenCalled();
  rerender(<MapView {...props} onRest={nothing} />);
  expect(camera.stop).toHaveBeenCalledOnce();
  // Not while it goes on following: somebody may be dragging it.
  rerender(<MapView {...props} onRest={() => undefined} />);
  expect(camera.stop).toHaveBeenCalledOnce();
});
