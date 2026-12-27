import type { Photo } from './photos';
import { photoOf } from './photos';

/** The place whose photo stands for its city. Its page has the credit. */
const PLACE_OF: Record<string, number | undefined> = {
  타이베이: 73,
  방콕: 158,
  후쿠오카: 179,
  도쿄: 403,
  싱가포르: 6542,
  나트랑: 324,
  오사카: 32,
  상하이: 5871,
  치앙마이: 694,
  교토: 486,
  발리: 272,
  세부: 4679,
  다낭: 45,
  파리: 1186,
  나고야: 754,
  바르셀로나: 10,
  하노이: 4388,
  보홀: 918,
  로마: 55,
  푸켓: 3112,
  푸꾸옥: 4138,
  삿포로: 1673,
  코타키나발루: 5217,
  가오슝: 554,
  칭다오: 942,
  코펜하겐: 7287,
  홍콩: 138,
};

export function cityPhoto(city: string): Photo | undefined {
  const place = PLACE_OF[city];
  return place === undefined ? undefined : photoOf(place);
}
