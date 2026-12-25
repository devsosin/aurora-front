import type { PlacePin } from '../../lib/api/types';

export const EMPTY_TEXT = '마음에 드는 장소를 담거나, 다녀온 사람의 경로에서 시작하세요.';

export const countLabel = (days: PlacePin[][]) => `${days.length}일, ${days.flat().length}곳`;
