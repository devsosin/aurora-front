import type { Listed, MapList } from '../../components/area';
import type { City } from '../../lib/api/types';

/** The chosen list of a well-covered city. With as many around it, a city is no small one to look at. */
const ENOUGH = 20;

/** Whether the list is that of a city with few places, and has little to show itself. */
export const isOfFew = (listed: Listed, where: MapList['where'], cities: City[] = []) =>
  listed.choice.view === 'top' &&
  listed.total > 0 &&
  listed.total < ENOUGH &&
  cities.some(
    ({ city, views }) => city === where?.city && views.some((status) => status.fewPlaces),
  );
