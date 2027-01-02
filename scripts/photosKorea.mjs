// Photos of 한국관광공사 for `photos.mjs add`: what a choice must say and how it is cut and saved.
/* global URL */
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

/** The one type of 공공누리 that lets us cut a photo: 3 forbids changes. */
export const KOGL_1 = '공공누리 제1유형';
const KOGL_HOST = 'https://tong.visitkorea.or.kr/';
const MIN_WIDTH = 900;

/** The place page shows it 376 pixels wide: enough for two device pixels each. */
const LARGE = { width: 800, height: 600 };
/** Lists show it at 80 pixels, pins at 40. */
const SMALL = { width: 240, height: 240 };
const WEBP = { quality: 65, effort: 6 };

export const isKogl = (title) => title.startsWith(KOGL_HOST);

/**
 * { "file": "https://tong.visitkorea.or.kr/….jpg", "licence": "공공누리 제1유형",
 *   "author": "한국관광공사, 촬영자", "crop": […], "smallCrop": […] }
 * Nothing tells the type of a picture from its address: whoever chooses says it.
 */
export function koglFile({ file, licence, author }) {
  if (!isKogl(file)) throw new Error(`Not a picture of 한국관광공사: ${file}`);
  if (licence !== KOGL_1) throw new Error(`Only ${KOGL_1}, not ${licence}: ${file}`);
  if (!/^한국관광공사(, .+)?$/.test(author ?? '')) {
    throw new Error(`The author is "한국관광공사" or "한국관광공사, <photographer>": ${file}`);
  }
  const { href } = new URL(file);
  return { title: file, source: file, thumb: href, author, licence };
}

/** Commons names its photos by place ID already. Places that are new have a key until they are added. */
export function byPlaceId(choices, ids) {
  const known = {};
  const waiting = [];
  for (const [key, choice] of Object.entries(choices)) {
    const id = /^\d+$/.test(key) ? key : ids[key];
    if (id === undefined) waiting.push(key);
    else if (known[id] !== undefined) throw new Error(`${key}: two choices for place ${id}`);
    else known[id] = choice;
  }
  return { known, waiting };
}

export async function checkWidth(file, original) {
  const { width } = await sharp(original).metadata();
  if (width < MIN_WIDTH) throw new Error(`${width} pixels wide, under ${MIN_WIDTH}: ${file}`);
}

/** `crop` is [left, top, width, height] in parts of 1. */
async function cut(image, crop) {
  if (!crop) return image;
  const whole = await image.toBuffer();
  const { width, height } = await sharp(whole).metadata();
  const [x, y, w, h] = crop;
  const left = Math.round(x * width);
  const top = Math.round(y * height);
  return sharp(whole).extract({
    left,
    top,
    width: Math.min(Math.round(w * width), width - left),
    height: Math.min(Math.round(h * height), height - top),
  });
}

/** Writes both sizes. The small one is cut from `smallCrop` if there is one, else from `crop`. */
export async function encode(folder, id, original, crop, smallCrop) {
  mkdirSync(`${folder}small`, { recursive: true });
  const save = async (part, size, path) =>
    (await cut(sharp(original).rotate(), part))
      .resize({ ...size, fit: 'outside', withoutEnlargement: true })
      .webp(WEBP)
      .toFile(folder + path);
  await save(crop, LARGE, `${id}.webp`);
  await save(smallCrop ?? crop, SMALL, `small/${id}.webp`);
}
