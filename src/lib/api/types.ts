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
  /**
   * Only there when true, in `top`: the city is known for a few places. Missing on servers from
   * before the cities with few places
   */
  fewPlaces?: boolean;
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

/** What was checked about a place. `open` = it is certain that it is open */
export type FactKind = 'closed' | 'paused' | 'partial' | 'open' | 'hours' | 'fee' | 'booking';

export interface PlaceFact {
  kind: FactKind;
  /**
   * Only the reason and what comes next. The title comes from `kind` and `endsOn`: a text that says
   * "closed until ..." again would repeat it.
   */
  text: string;
  /** Dates are YYYY-MM-DD, null when not known */
  startsOn: string | null;
  endsOn: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  checkedOn: string | null;
}

/** Not simply open: for the lists */
export interface PlaceStatus {
  kind: 'closed' | 'paused' | 'partial';
  /** As in `PlaceFact`. The lists show only the title */
  text: string;
  endsOn: string | null;
}

export interface Checked {
  /** null when there is nothing to say, missing on servers from before the facts */
  status?: PlaceStatus | null;
}

/** What a visitor can say. `open` = a place that was closed, paused or partly open is open again */
export type ReportAnswer = 'same' | 'closed' | 'open' | 'differs';

/** A place is best in this season, as several people say. */
export interface SeasonLabel {
  when: string;
  /** What for, such as 벚꽃 */
  what: string;
  /** One sentence to show */
  line: string;
  authorCount: number;
}

export interface DayTrip {
  /** Straight, from the middle of the city */
  distanceKm: number;
  /**
   * How travellers usually get there, the most usual first: 'tour', 'car', 'train', 'bus'. Others
   * may come and say nothing. Missing when it is not known
   */
  by?: string[];
}

export interface PickedPlace extends PlacePin, Described, Checked {
  authorCount: number;
  reason: Reason | null;
  companions: CompanionStat[];
  /** Missing on servers from before the labels */
  seasons?: SeasonLabel[];
  /**
   * A sight outside of the city that its travellers go to for a day. Missing for all others, and on
   * servers from before the day trips
   */
  dayTrip?: DayTrip;
}

/** All places of the city with one label, also those that are not on the chosen list */
export interface SeasonalPlaces extends Pick<SeasonLabel, 'when' | 'what'> {
  places: PickedPlace[];
}

export interface PicksPage {
  city: string;
  view: ViewStatus;
  /** Only of the view `top`. Missing on servers from before the labels */
  seasonal?: SeasonalPlaces[];
  places: PickedPlace[];
  hasMore: boolean;
  /** Places on all pages, whatever the view */
  total: number;
}

/** A place of the visible map. Without a city it may have the name of its region. */
export interface MapPickedPlace extends PickedPlace {
  /** One of `/v1/cities` */
  city: string | null;
  region?: string | null;
}

export interface MapPicksPage {
  /** What the middle of the map is called. null when unknown, or when the map shows too much */
  center: { name: string | null; city: string | null };
  places: MapPickedPlace[];
  hasMore: boolean;
  /** Places on all pages */
  total: number;
}

export interface FoundPlace extends PlacePin, Checked {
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
  /** Missing on servers from before the facts: those take no reports either */
  facts?: PlaceFact[];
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
