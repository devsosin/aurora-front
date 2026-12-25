import { createContext, use, useEffect } from 'react';
import type { PlacePin } from '../lib/api/types';

/** What the map shows. The page of the panel sets it, the map only draws it. */
export interface Stage {
  /** The most important first: they keep their photo when pins are crowded */
  places: PlacePin[];
  /** The place whose page is open */
  selectedId: number | null;
  /** The map moves to show all places when this changes, not when a page of places is added */
  frame: string;
}

export const EMPTY_STAGE: Stage = { places: [], selectedId: null, frame: '' };

interface MapStage {
  setStage: (stage: Stage) => void;
  hovered: number | null;
  setHovered: (id: number | null) => void;
}

export const MapStageContext = createContext<MapStage>({
  setStage: () => undefined,
  hovered: null,
  setHovered: () => undefined,
});

/** `places` must be memoized. */
export function useShowOnMap(places: PlacePin[], selectedId: number | null, frame: string) {
  const { setStage } = use(MapStageContext);
  useEffect(() => {
    setStage({ places, selectedId, frame });
  }, [setStage, places, selectedId, frame]);
}

export function useHoveredPlace() {
  const { hovered, setHovered } = use(MapStageContext);
  return [hovered, setHovered] as const;
}
