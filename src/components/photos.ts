import { queryOptions } from '@tanstack/react-query';
import ids from './photoIds.json';

export interface Photo {
  url: string;
  /** For lists and pins: the shorter side has 240 pixels */
  small: string;
}

export interface PhotoCredit {
  author: string;
  /** As Commons names it, with the version */
  licence: string;
  source: string;
  /** What we did to the photo: the licences ask to say so */
  changes: string;
}

const known: ReadonlySet<number> = new Set(ids);

/** Our own photos with a free licence, by place ID. Never one from a blog or a map service. */
export function photoOf(placeId: number): Photo | undefined {
  return known.has(placeId)
    ? { url: `/photos/${placeId}.webp`, small: `/photos/small/${placeId}.webp` }
    : undefined;
}

/** Only the place page shows them, and they grow with every photo: they are a file of their own. */
export const creditQuery = (placeId: number) =>
  queryOptions({
    queryKey: ['credit', placeId],
    queryFn: async (): Promise<PhotoCredit | null> => {
      const { default: credits } = await import('./photoCredits.json');
      return (credits as Record<string, PhotoCredit | undefined>)[placeId] ?? null;
    },
    enabled: known.has(placeId),
    staleTime: Infinity,
  });

/** "CC BY-SA 3.0 de" → its page at Creative Commons */
export function licenceUrl(licence: string) {
  const [, kind, version, country] =
    /^CC (BY(?:-SA)?) (\d\.\d)(?: ([a-z]{2}))?$/.exec(licence) ?? [];
  if (kind && version) {
    const path = [kind.toLowerCase(), version, country].filter(Boolean).join('/');
    return `https://creativecommons.org/licenses/${path}/`;
  }
  return licence === 'CC0'
    ? 'https://creativecommons.org/publicdomain/zero/1.0/'
    : 'https://creativecommons.org/publicdomain/mark/1.0/';
}

export const licenceLabel = (licence: string) =>
  licence === 'Public domain' ? '퍼블릭 도메인' : licence;
