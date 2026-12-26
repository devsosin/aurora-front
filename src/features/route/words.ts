import type { PlacePin } from '../../lib/api/types';

export const EMPTY_TEXT = '마음에 드는 장소를 담거나 다른 여행자의 코스를 가져와 보세요.';

export const countLabel = (days: PlacePin[][]) => `${days.length}일, ${days.flat().length}곳`;
