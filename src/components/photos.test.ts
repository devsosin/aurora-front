import { existsSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cityPhoto } from './cityPhotos';
import credits from './photoCredits.json';
import ids from './photoIds.json';
import type { PhotoCredit } from './photos';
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

const CC = /^(CC0|Public domain|CC BY(-SA)? \d\.\d( [a-z]{2})?)$/;
const CC_SOURCE =
  /^https:\/\/(commons\.wikimedia\.org\/wiki\/File:|www\.flickr\.com\/photos\/[^/]+\/\d+\/$)/;
/** Of 한국관광공사: only type 1, and the author names it before the photographer, if one is known. */
const KOGL = {
  licence: '공공누리 제1유형',
  author: /^한국관광공사(, .+)?$/,
  source: /^https:\/\/([a-z]+\.visitkorea\.or\.kr|www\.data\.go\.kr)\//,
};

const isCredit = ({ author, licence, source }: Omit<PhotoCredit, 'changes'>) =>
  licence === KOGL.licence
    ? KOGL.author.test(author) && KOGL.source.test(source)
    : author.trim() !== '' && CC.test(licence) && CC_SOURCE.test(source);

it.each(entries)('credits photo %s completely, with a licence that allows it', (_, credit) => {
  expect(isCredit(credit)).toBe(true);
  expect(['크기 조정', '잘라 냄, 크기 조정']).toContain(credit.changes);
});

it('takes a photo of 한국관광공사 only with type 1 and its name', () => {
  const credit = {
    author: '한국관광공사, 홍길동',
    licence: '공공누리 제1유형',
    source: 'https://phoko.visitkorea.or.kr/example',
  };
  expect(isCredit(credit)).toBe(true);
  expect(isCredit({ ...credit, author: '한국관광공사' })).toBe(true);
  expect(isCredit({ ...credit, author: '홍길동' })).toBe(false);
  expect(isCredit({ ...credit, licence: '공공누리 제3유형' })).toBe(false);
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
  ['공공누리 제1유형', 'https://www.kogl.or.kr/info/licenseType1.do'],
])('links %s to its text', (licence, url) => {
  expect(licenceUrl(licence)).toBe(url);
});

it.each(['제주', '부산', '경주', '전주', '강릉'])('has a photo for the city %s', (city) => {
  expect(cityPhoto(city)).toBeDefined();
});
