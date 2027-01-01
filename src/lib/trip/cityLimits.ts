export interface CityLimits {
  /** So far around its middle a place is surely in the city */
  inCityKm: number;
  /** A day with a longer way within the city is one to split */
  farKm: number;
}

/** Kyoto is 43 km from Osaka. */
const USUAL: CityLimits = { inCityKm: 20, farKm: 40 };

/**
 * Where a city is not shaped like one. 제주 is a whole island: 우도 is 43 km from its middle, and
 * the way from the airport to 성산 alone is about 40 km. 100 is a first guess.
 */
const OWN: Record<string, CityLimits | undefined> = {
  제주: { inCityKm: 60, farKm: 100 },
};

export const limitsOf = (city: string) => OWN[city] ?? USUAL;
