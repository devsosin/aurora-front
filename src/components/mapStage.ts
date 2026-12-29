import { createContext, use, useEffect } from 'react';
import type { Checked, City, PlacePin } from '../lib/api/types';
import type { View } from '../lib/area';
import type { TravellerRoute, TripPlace } from '../lib/trip/types';

/** A place on the map. Its page is that of its own city, when it says one, or else of the open city. */
export type MapPlace = PlacePin & Checked & { city?: string | null } & Partial<CityPin>;

/** Stands for a whole city, to choose from. */
interface CityPin {
  opens: City;
}

/** IDs below zero: those of places are above. */
export const cityPins = (cities: City[]): (PlacePin & CityPin)[] =>
  cities.map((city, i) => ({
    id: -1 - i,
    name: city.city,
    category: '',
    lat: city.lat,
    lng: city.lng,
    opens: city,
  }));

/** What the map shows. The page of the panel sets it, the map only draws it. */
export interface Stage {
  /** The most important first: they keep their photo when pins are crowded */
  places: MapPlace[];
  /** So many of them, from the first on, win over the route too, and the map fits them alone */
  lead: number;
  /** The place whose page is open */
  selectedId: number | null;
  /**
   * The map moves when this changes, not when a page of places is added: to `view`, or else to show
   * all places
   */
  frame: string;
  /** Where the map is to be. The places follow the map then, and not the other way round */
  view: View | null;
  /** Someone else's route, shown instead of the user's own */
  preview: PlacePin[] | null;
  /** The days of a route that someone shared, instead of the user's own */
  shared: TripPlace[][] | null;
  /** All places must be in sight, also on a small screen */
  whole: boolean;
}

export const EMPTY_STAGE: Stage = {
  places: [],
  lead: 0,
  selectedId: null,
  frame: '',
  view: null,
  preview: null,
  shared: null,
  whole: false,
};

interface MapStage {
  setStage: (stage: Stage) => void;
  hovered: number | null;
  setHovered: (id: number | null) => void;
  /** Moves the map to a day */
  showDay: (day: PlacePin[]) => void;
  /** A course that is looked at from the trip, until the page changes */
  shownRoute: TravellerRoute | null;
  showRoute: (route: TravellerRoute | null) => void;
}

export const MapStageContext = createContext<MapStage>({
  setStage: () => undefined,
  hovered: null,
  setHovered: () => undefined,
  showDay: () => undefined,
  shownRoute: null,
  showRoute: () => undefined,
});

/** `places`, `view`, `preview` and `shared` must be memoized. */
export function useShowOnMap({
  places = EMPTY_STAGE.places,
  lead = 0,
  selectedId = null,
  frame,
  view = null,
  preview = null,
  shared = null,
  whole = false,
}: Partial<Stage> & Pick<Stage, 'frame'>) {
  const { setStage } = use(MapStageContext);
  useEffect(() => {
    setStage({ places, lead, selectedId, frame, view, preview, shared, whole });
  }, [setStage, places, lead, selectedId, frame, view, preview, shared, whole]);
}

export function useHoveredPlace() {
  const { hovered, setHovered } = use(MapStageContext);
  return [hovered, setHovered] as const;
}
