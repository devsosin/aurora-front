import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { byPlaceId, checkWidth, encode, KOGL_1, koglFile } from '../../scripts/photosKorea.mjs';
import { licenceUrl } from './photos';

const file = 'https://tong.visitkorea.or.kr/cms2/website/28/3052928.jpg';
const choice = { file, licence: KOGL_1, author: '한국관광공사, 홍길동' };

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#fff' } })
    .jpeg()
    .toBuffer();

it('credits a picture with its address, as the credit test and the place page expect', () => {
  const found = koglFile(choice);
  expect(found).toMatchObject({ source: file, author: '한국관광공사, 홍길동', licence: KOGL_1 });
  expect(found.source).toMatch(/^https:\/\/([a-z]+\.visitkorea\.or\.kr|www\.data\.go\.kr)\//);
  expect(licenceUrl(found.licence)).toBe('https://www.kogl.or.kr/info/licenseType1.do');
});

it.each([
  { ...choice, licence: '공공누리 제3유형' },
  { ...choice, licence: undefined },
  { ...choice, author: '홍길동' },
  { ...choice, file: 'https://example.com/a.jpg' },
])('refuses %o', (bad) => {
  expect(() => koglFile(bad)).toThrow();
});

it('turns place keys into IDs and leaves the ones without an ID', () => {
  expect(byPlaceId({ 12: 'a', '제주-0006': 'b', '제주-0008': 'c' }, { '제주-0006': 34 })).toEqual({
    known: { 12: 'a', 34: 'b' },
    waiting: ['제주-0008'],
  });
  expect(() => byPlaceId({ 34: 'a', '제주-0006': 'b' }, { '제주-0006': 34 })).toThrow();
});

it('refuses a narrow picture', async () => {
  await expect(checkWidth(file, await picture(899, 600))).rejects.toThrow('899');
});

it('cuts each size from its own part', async () => {
  const folder = `${mkdtempSync(join(tmpdir(), 'photos-'))}/`;
  try {
    const original = await picture(1200, 900);
    await encode(folder, '1', original, [0, 0, 1, 1], [0.125, 0, 0.75, 1]);
    expect(await sharp(`${folder}1.webp`).metadata()).toMatchObject({ width: 800, height: 600 });
    expect(await sharp(`${folder}small/1.webp`).metadata()).toMatchObject({
      width: 240,
      height: 240,
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
});
