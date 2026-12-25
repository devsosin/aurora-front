import { existsSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import credits from './photoCredits.json';
import ids from './photoIds.json';
import { licenceUrl, photoOf } from './photos';

const entries = Object.entries(credits);
const webpNames = (folder: string) =>
  readdirSync(folder)
    .filter((name) => name !== 'small')
    .sort();

it('has a large and a small file for each photo, and no other file', () => {
  const names = ids.map((id) => `${id}.webp`).sort();
  expect(webpNames('public/photos')).toEqual(names);
  expect(webpNames('public/photos/small')).toEqual(names);
});

it('knows the photos that have a credit, no more and no less', () => {
  expect(ids).toEqual(entries.map(([id]) => Number(id)));
  for (const id of ids) {
    const photo = photoOf(id);
    expect(existsSync(`public${photo?.url}`) && existsSync(`public${photo?.small}`)).toBe(true);
  }
  expect(photoOf(-1)).toBeUndefined();
});

it.each(entries)('credits photo %s completely, with a licence that allows it', (_, credit) => {
  expect(credit.author.trim()).not.toBe('');
  expect(credit.licence).toMatch(/^(CC0|Public domain|CC BY(-SA)? \d\.\d( [a-z]{2})?)$/);
  expect(credit.source).toMatch(
    /^https:\/\/(commons\.wikimedia\.org\/wiki\/File:|www\.flickr\.com\/photos\/[^/]+\/\d+\/$)/,
  );
  expect(['크기 조정', '잘라 냄, 크기 조정']).toContain(credit.changes);
});

it('never shows one photo for two places', () => {
  const sources = entries.map(([, credit]) => credit.source);
  expect(new Set(sources).size).toBe(sources.length);
});

it.each([
  ['CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/'],
  ['CC BY-SA 3.0 de', 'https://creativecommons.org/licenses/by-sa/3.0/de/'],
  ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ['Public domain', 'https://creativecommons.org/publicdomain/mark/1.0/'],
])('links %s to its text', (licence, url) => {
  expect(licenceUrl(licence)).toBe(url);
});
