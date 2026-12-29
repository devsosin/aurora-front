import { createContext, use } from 'react';
import type { Bounds, View, Where } from '../lib/area';
import type { Choice } from '../lib/api/queries';
import type { MapPickedPlace, SeasonalPlaces } from '../lib/api/types';

/** The places of an area, as the API last answered */
export interface Listed {
  /** Rounded, as they were asked for */
  bounds: Bounds;
  choice: Choice;
  places: MapPickedPlace[];
  total: number;
  hasMore: boolean;
  /** The chosen view has nothing here: these are the recommended places instead. */
  isInstead: boolean;
}

/** The list that follows the map. It stays while the next one loads, and when that fails. */
export interface MapList {
  /** Where the map is to be, null until that is known. `frame` changes with it, and is empty until then */
  view: View | null;
  frame: string;
  listed: Listed | null;
  /** `listed` is about another area or choice, and the right one did not come. */
  isFailed: boolean;
  retry: () => void;
  /** The next page of `listed` */
  more: { load: () => void; isLoading: boolean; isFailed: boolean };
  /** null until known */
  where: Where | null;
  /** Of the city in the address. Undefined from older servers, and between cities */
  seasonal: SeasonalPlaces[] | undefined;
  /** The address names no city of ours, and says nowhere else to look either. */
  isUnknown: boolean;
  /** The address names a region instead, such as that of a place of a trip. */
  isRegion: boolean;
}

const NOTHING: MapList = {
  view: null,
  frame: '',
  listed: null,
  isFailed: false,
  retry: () => undefined,
  more: { load: () => undefined, isLoading: false, isFailed: false },
  where: null,
  seasonal: undefined,
  isUnknown: false,
  isRegion: false,
};

/** Of the pages with places. The shell provides it, because the header and the map need it too. */
export const MapListContext = createContext(NOTHING);

export const useMapList = () => use(MapListContext);

/** Always the same one: it is a dependency of memos. */
export const NO_PLACES: MapPickedPlace[] = [];
