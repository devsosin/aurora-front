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

export interface Described {
  /**
   * A sentence written for the place, from no single post. null when it has none, missing on
   * servers from before the lines
   */
  line?: string | null;
}

/** A place is best in this season, as several people say. */
export interface SeasonLabel {
  when: string;
  /** What for, such as 벚꽃 */
  what: string;
  /** One sentence to show */
  line: string;
  authorCount: number;
}

export interface PickedPlace extends PlacePin, Described {
  authorCount: number;
  reason: Reason | null;
  companions: CompanionStat[];
  /** Missing on servers from before the labels */
  seasons?: SeasonLabel[];
}

/** All places of the city with one label, also those that are not on the chosen list */
export interface SeasonalPlaces extends Pick<SeasonLabel, 'when' | 'what'> {
  places: PickedPlace[];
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
  /** Only of the view `top`. Missing on servers from before the labels */
  seasonal?: SeasonalPlaces[];
  places: PickedPlace[];
  hasMore: boolean;
  /** Places on all pages, whatever the view */
  total: number;
}

export interface FoundPlace extends PlacePin {
  /** The other name that matched. null when the current name did */
  matchedAlias: string | null;
  seasons?: SeasonLabel[];
}

export interface Article {
  id: number;
  title: string;
  sourceUrl: string;
  thumbnail: string | null;
  companions: Companion[];
}

export interface PlaceDetail extends PlacePin, Described {
  aliases: string[];
  themes: { name: string; score: number }[];
  authorCount: number;
  inCity: { city: string; authorCount: number; companions: CompanionStat[] } | null;
  reasons: Reason[];
  /** Missing on servers that still send every reason at once */
  reasonCount?: number;
  articles: Article[];
  articleCount?: number;
  /** With the lines the label comes from. Missing on servers from before the labels */
  seasons?: (SeasonLabel & { reasons?: Reason[] })[];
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
