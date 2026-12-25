import credits from './photos.json';

export interface Photo {
  url: string;
  /** For lists and pins: the shorter side has 240 pixels */
  small: string;
  author: string;
  licence: string;
  licenceUrl: string;
  source: string;
}

type Credit = Pick<Photo, 'author' | 'licence' | 'source'>;

/** "CC BY-SA 3.0" → its page at Creative Commons */
function licenceUrl(licence: string) {
  const [, kind, version] = /^CC (BY(?:-SA)?) (\d\.\d)$/.exec(licence) ?? [];
  return kind && version
    ? `https://creativecommons.org/licenses/${kind.toLowerCase()}/${version}/`
    : 'https://creativecommons.org/publicdomain/zero/1.0/';
}

/** Our own photos with a free licence, by place ID. Never one from a blog or a map service. */
export function photoOf(placeId: number): Photo | undefined {
  const credit = (credits as Record<string, Credit | undefined>)[placeId];
  return (
    credit && {
      ...credit,
      url: `/photos/${placeId}.jpg`,
      small: `/photos/small/${placeId}.webp`,
      licenceUrl: licenceUrl(credit.licence),
    }
  );
}
