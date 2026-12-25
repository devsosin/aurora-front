// Responses of aurora-back (`src/dto/city.rs`, `src/dto/place.rs`).

export type Companion = 'parents' | 'kids' | 'couple' | 'friends' | 'solo';
export type View = 'top' | 'first' | Companion | 'repeat';

export interface ViewStatus {
  view: View;
  open: boolean;
  closedReason: { code: string; message: string } | null;
  authorCount: number;
  /** Places of the view without a theme */
  placeCount: number;
}

export interface City {
  city: string;
  country: string | null;
  lat: number;
  lng: number;
  articleCount: number;
  authorCount: number;
  placeCount: number;
  views: ViewStatus[];
}

export interface Reason {
  text: string;
  articleId: number;
  sourceUrl: string;
  companions: Companion[];
}

export interface CompanionStat {
  companion: Companion;
  authorCount: number;
  /** null when too few people to tell it from chance */
  lift: number | null;
}

export interface PlacePin {
  id: number;
  name: string;
  category: string;
  lat: number;
  lng: number;
}

export interface PickedPlace extends PlacePin {
  authorCount: number;
  reason: Reason | null;
  companions: CompanionStat[];
}

export interface ThemeCount {
  /** One of the names in `lib/themes.ts` */
  name: string;
  /** Places the chosen list of the view has with only this theme */
  placeCount: number;
}

export interface PicksPage {
  city: string;
  view: ViewStatus;
  /** Whatever theme was asked for. Empty = not known; missing on servers from before the counts */
  themes?: ThemeCount[];
  places: PickedPlace[];
  hasMore: boolean;
  /** Places on all pages, whatever the view */
  total: number;
}

export interface FoundPlace extends PlacePin {
  /** The other name that matched. null when the current name did */
  matchedAlias: string | null;
}

export interface Article {
  id: number;
  title: string;
  sourceUrl: string;
  thumbnail: string | null;
  companions: Companion[];
}

export interface PlaceDetail extends PlacePin {
  aliases: string[];
  themes: { name: string; score: number }[];
  authorCount: number;
  inCity: { city: string; authorCount: number; companions: CompanionStat[] } | null;
  reasons: Reason[];
  /** Missing on servers that still send every reason at once */
  reasonCount?: number;
  articles: Article[];
  articleCount?: number;
}

export interface ReasonsPage {
  reasons: Reason[];
  hasMore: boolean;
  total: number;
}

/** The order of places in one article. The API sends more: these are the parts in use. */
export interface CityRoute {
  articleId: number;
  sourceUrl: string;
  companions: Companion[];
  duration: string | null;
  /** `place` is null when it is unknown where the stop is */
  stops: { place: PlacePin | null }[];
}

export interface CityRoutesPage {
  routes: CityRoute[];
  hasMore: boolean;
  total: number;
}
