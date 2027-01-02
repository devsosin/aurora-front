// Finds free photos on Wikimedia Commons for places that have none. A person or an agent chooses.
// `add` also takes photos of 한국관광공사 (공공누리 type 1) by the address of the picture.
// Usage, step by step (work files are in photos.local/, which git ignores):
//   node scripts/photos.mjs places [city...]  places people see first, from the live API → places.json
//   node scripts/photos.mjs search [city...]  reads the Commons categories in queries.json → found.json, thumbs/
//   node scripts/photos.mjs sheet [city...]   contact sheets of the candidates → sheets/
//   node scripts/photos.mjs add [choices [ids]]  photos in choices.json → public/photos/, credits
//   node scripts/photos.mjs done [city...]    contact sheets of the photos in use → done/
/* global URL, console, fetch */
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { URLSearchParams, fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { byPlaceId, checkWidth, encode, isKogl, koglFile } from './photosKorea.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WORK = `${ROOT}photos.local/`;
const PHOTOS = `${ROOT}public/photos/`;
const CREDITS = `${ROOT}src/components/photoCredits.json`;
const IDS = `${ROOT}src/components/photoIds.json`;

const AURORA = { base: 'https://aurora.sosin.biz/v1', gapMs: 1050 };
const COMMONS = { base: 'https://commons.wikimedia.org/w/api.php', gapMs: 50 };
const FLICKR = 'https://www.flickr.com/';
/** Between two pictures from 한국관광공사 */
const KOGL_GAP_MS = 400;
/** Commons asks every client to say what it is and where its code is. */
const HEADERS = {
  'User-Agent': 'aurora-front-photos/1.0 (https://github.com/devsosin/aurora-front)',
};

/** A free photo of these is seldom the right one: they keep their icon unless a query names them. */
const ICON_ONLY = ['식당', '카페', '숙소'];
/** Routes that are on the screen when their page opens */
const FIRST_ROUTES = 5;
const FREE = /^(CC0|CC0 1\.0|Public domain|CC BY(-SA)? \d\.\d( [a-z]{2})?)$/;
const CANDIDATES = 7;
/** A photo taken farther away shows something else. */
const MAX_KM = 15;
const MIN_WIDTH = 900;

/** Commons thumbnails are asked for so wide that a crop still covers this. */
const LARGE = { width: 800, height: 600 };
/** The thumbnail widths we ask Commons for. It answers 429 to other than its standard ones. */
const THUMB_WIDTHS = [1920, 3840];

const readJson = (path, fallback) =>
  existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
const writeJson = (path, value) => {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
};

/** Per server, when its last request is done */
const queues = new Map();
/** One request at a time to a server, with a pause between them. */
function request(url, gapMs) {
  const { host } = new URL(url);
  const answer = (queues.get(host) ?? Promise.resolve()).then(() => patientFetch(url));
  queues.set(
    host,
    answer.catch(() => null).then(() => sleep(gapMs)),
  );
  return answer;
}

/** Waits longer and longer when the server is busy. */
async function patientFetch(url) {
  for (let tries = 1; ; tries++) {
    const response = await fetch(url, { headers: HEADERS }).catch(() => null);
    if (response?.ok) return response;
    const isBusy = !response || response.status === 429 || response.status >= 500;
    if (!isBusy || tries === 6) throw new Error(`${response?.status ?? 'No answer'}: ${url}`);
    const seconds = Number(response?.headers.get('retry-after')) || 5 * tries;
    console.log(`${response?.status ?? 'No answer'}: waiting ${seconds} s`);
    await sleep(seconds * 1000);
  }
}

const aurora = async (path) => (await request(AURORA.base + path, AURORA.gapMs)).json();
const commons = async (params) => {
  const query = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let tries = 1; ; tries++) {
    const answer = await (await request(`${COMMONS.base}?${query}`, COMMONS.gapMs)).json();
    if (!answer.error) return answer;
    // Too busy, for the search or for all: it says so with an error of its own.
    if (tries === 6) throw new Error(answer.error.info);
    console.log(`${answer.error.code}: waiting ${5 * tries} s`);
    await sleep(5000 * tries);
  }
};

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

const text = (html = '') =>
  html
    .replace(/<(style|script).*?<\/\1>/gs, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&(nbsp|lt|gt);/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const FILE_PROPS = {
  prop: 'imageinfo|coordinates|globalusage',
  colimit: 'max',
  gulimit: 'max',
  iiprop: 'url|size|mime|extmetadata',
  iiurlwidth: '250',
  iiextmetadatafilter: 'LicenseShortName|Artist|Attribution|Assessments|Restrictions',
};

function toFile(page) {
  const info = page.imageinfo[0];
  const meta = (key) => text(info.extmetadata[key]?.value);
  const [at] = page.coordinates ?? [];
  return {
    title: page.title,
    source: info.descriptionurl,
    width: info.width,
    height: info.height,
    mime: info.mime,
    original: info.url,
    thumb: info.thumburl,
    author: meta('Attribution') || meta('Artist'),
    licence: meta('LicenseShortName').replace(/^CC0 1\.0$/, 'CC0'),
    assessed: meta('Assessments') !== '',
    /** Wikipedia articles and the like that show it */
    uses: page.globalusage?.length ?? 0,
    at: at && { lat: at.lat, lng: at.lon },
  };
}

async function places(cities) {
  const found = new Map();
  const add = (city, tier) => (place) => {
    const { id, name, category, lat, lng } = place;
    const known = found.get(id) ?? { id, city, name, category, lat, lng, tier, shown: 0 };
    found.set(id, {
      ...known,
      tier: Math.min(known.tier, tier),
      shown: known.shown + 1,
      visitors: Math.max(known.visitors ?? 0, place.authorCount ?? 0),
      reason: known.reason ?? place.reason?.text,
    });
  };
  for (const { city, views } of await aurora('/cities')) {
    if (cities.length > 0 && !cities.includes(city)) continue;
    const path = `/cities/${encodeURIComponent(city)}`;
    let themes = [];
    for (const { view } of views.filter((v) => v.open)) {
      const page = await aurora(`${path}/picks?view=${view}`);
      page.places.forEach(add(city, view === 'top' ? 0 : 1));
      if (view === 'top') themes = page.themes ?? [];
    }
    for (const { name } of themes.filter((theme) => theme.placeCount > 0)) {
      const page = await aurora(`${path}/picks?view=top&themes=${encodeURIComponent(name)}`);
      page.places.forEach(add(city, 2));
    }
    const { routes } = await aurora(`${path}/routes?page=0&pageSize=${FIRST_ROUTES}`);
    routes.flatMap((r) => r.stops.flatMap((stop) => stop.place ?? [])).forEach(add(city, 3));
    console.log(city);
  }
  const sorted = [...found.values()].sort(
    (a, b) => a.tier - b.tier || b.shown - a.shown || b.visitors - a.visitors,
  );
  writeJson(`${WORK}places.json`, sorted);

  const queries = readJson(`${WORK}queries.json`, {});
  const credits = readJson(CREDITS, {});
  const nameless = sorted.filter(
    ({ id, category }) => !credits[id] && !queries[id] && !ICON_ONLY.includes(category),
  );
  console.log(`${sorted.length} places. Without a photo and a query in queries.json:`);
  for (const p of nameless) console.log(`${p.id}\t${p.city}\t${p.name}\t${p.reason ?? ''}`);
}

const wanted = (cities) =>
  readJson(`${WORK}places.json`, []).filter((p) => cities.length === 0 || cities.includes(p.city));

/** The places still without a photo and without a choice. */
function undecided(cities) {
  const credits = readJson(CREDITS, {});
  const choices = readJson(`${WORK}choices.json`, {});
  return wanted(cities).filter(({ id }) => !credits[id] && choices[id] === undefined);
}

/** The best first: assessed as good at Commons, used in articles, and then the largest. */
function rank(files, place) {
  const seen = new Set();
  return files
    .filter((file) => {
      if (seen.has(file.title)) return false;
      seen.add(file.title);
      return (
        FREE.test(file.licence) &&
        /jpeg|png|webp|tiff/.test(file.mime) &&
        file.width >= MIN_WIDTH &&
        file.width / file.height < 3 &&
        file.author !== '' &&
        !(file.at && distanceKm(file.at, place) > MAX_KM)
      );
    })
    .map((file) => ({
      ...file,
      km: file.at && Number(distanceKm(file.at, place).toFixed(2)),
      score: (file.assessed ? 5 : 0) + Math.min(file.uses, 5),
    }))
    .sort((a, b) => b.score - a.score || b.width * b.height - a.width * a.height)
    .slice(0, CANDIDATES);
}

const thumbPath = (title) => `${WORK}thumbs/${title.replace(/[^\p{L}\p{N}.]+/gu, '_').slice(-120)}`;

/** Which of the categories Commons has: asked for 50 at a time, it saves a request for each other. */
async function existing(categories) {
  const known = new Set();
  for (let i = 0; i < categories.length; i += 50) {
    const titles = categories.slice(i, i + 50).map((name) => `Category:${name}`);
    const { query } = await commons({
      action: 'query',
      titles: titles.join('|'),
      prop: 'categoryinfo',
    });
    const asked = new Map((query.normalized ?? []).map(({ from, to }) => [to, from]));
    for (const { title, categoryinfo } of query.pages) {
      if (categoryinfo?.files > 0) known.add((asked.get(title) ?? title).slice(9));
    }
  }
  return known;
}

async function search(cities) {
  mkdirSync(`${WORK}thumbs`, { recursive: true });
  const queries = readJson(`${WORK}queries.json`, {});
  const found = readJson(`${WORK}found.json`, {});
  const names = (query = '') => query.split(' / ').filter(Boolean);
  const todo = undecided(cities).filter(({ id }) => found[id]?.query !== queries[id]);
  const known = await existing(
    [...new Set(todo.flatMap(({ id }) => names(queries[id])))].filter(
      (name) => !name.startsWith('?'),
    ),
  );
  const isKnown = (name) => name.startsWith('?') || known.has(name);
  // The thumbnails come from another server than the lists: neither waits for the other.
  const thumbs = [];
  // Word searches last: Commons often refuses them for a while, then the next run tries again.
  const places = undecided(cities).toSorted(
    (a, b) => Number(/\?/.test(queries[a.id])) - Number(/\?/.test(queries[b.id])),
  );
  for (const place of places) {
    // Names of Commons categories, or words to search for after a "?", separated by " / "
    const query = queries[place.id];
    if (!query) continue;
    if (found[place.id]?.query !== query) {
      const files = [];
      let refused = false;
      for (const category of names(query).filter(isKnown)) {
        const generator = category.startsWith('?')
          ? {
              generator: 'search',
              gsrsearch: `${category.slice(1)} filetype:bitmap`,
              gsrnamespace: '6',
              gsrlimit: '30',
            }
          : {
              generator: 'categorymembers',
              gcmtitle: `Category:${category}`,
              gcmtype: 'file',
              gcmlimit: '200',
            };
        const { query: result } = await commons({
          action: 'query',
          ...generator,
          ...FILE_PROPS,
        }).catch((error) => {
          refused = true;
          console.log(`${place.id} ${place.name}: ${error.message}`);
          return {};
        });
        files.push(...(result?.pages ?? []).filter((page) => page.imageinfo).map(toFile));
      }
      if (refused) continue;
      found[place.id] = { query, files: rank(files, place) };
      writeJson(`${WORK}found.json`, found);
      console.log(`${place.city} ${place.name}: ${found[place.id].files.length}`);
    }
    thumbs.push(...found[place.id].files.map(saveThumb));
  }
  await Promise.all(thumbs);
}

async function saveThumb({ title, thumb }) {
  if (existsSync(thumbPath(title))) return;
  const response = await request(thumb, COMMONS.gapMs);
  writeFileSync(thumbPath(title), new Uint8Array(await response.arrayBuffer()));
}

const escapeXml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (words, width, height, size) => ({
  input: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="2" y="${size}" font-family="sans-serif" font-size="${size}">${escapeXml(words)}</text></svg>`,
  ),
});

/** Rows of tiles with words, as one image per city and `perSheet` rows. */
async function drawSheets(dir, rows, perSheet) {
  const TILE = 164;
  const HEAD = 24;
  const NOTE = 14;
  const height = HEAD + TILE + NOTE;
  mkdirSync(`${WORK}${dir}`, { recursive: true });
  const cities = Map.groupBy(rows, (row) => row.city);
  const width = TILE * Math.max(CANDIDATES, ...rows.map(({ tiles }) => tiles.length));
  for (const [city, all] of cities) {
    for (let start = 0; start < all.length; start += perSheet) {
      const layers = await Promise.all(
        all.slice(start, start + perSheet).flatMap(({ title, tiles }, y) => [
          { ...label(title, width, HEAD, 16), left: 0, top: y * height },
          ...tiles.flatMap(async ({ path, note }, x) => {
            const place = { left: x * TILE, top: y * height + HEAD };
            const size = { width: TILE - 4, height: TILE - 4 };
            const input = await sharp(path)
              .resize({ ...size, fit: 'cover' })
              .toBuffer();
            return [
              { input, ...place },
              { ...label(note, TILE - 4, NOTE, 11), left: place.left, top: place.top + TILE - 4 },
            ];
          }),
        ]),
      );
      const count = Math.min(perSheet, all.length - start);
      const path = `${WORK}${dir}/${city}-${start / perSheet + 1}.jpg`;
      await sharp({
        create: {
          width,
          height: count * height,
          channels: 3,
          background: '#fff',
        },
      })
        .composite(layers.flat())
        .jpeg({ quality: 82 })
        .toFile(path);
      console.log(path);
    }
  }
}

async function sheet(cities) {
  const found = readJson(`${WORK}found.json`, {});
  const rows = undecided(cities)
    .filter(({ id }) => found[id]?.files.length > 0)
    .filter(({ id }) => found[id].files.every((file) => existsSync(thumbPath(file.title))))
    .map((place) => ({
      city: place.city,
      title: `${place.id}  ${place.name}: ${place.reason ?? ''} [${found[place.id].query}]`,
      tiles: found[place.id].files.map((file, i) => ({
        path: thumbPath(file.title),
        note: `${i + 1}${file.km === undefined ? '' : ` ${file.km}km`} ${file.title.slice(5)}`,
      })),
    }));
  await drawSheets('sheets', rows, 8);
}

async function done(cities) {
  const credits = readJson(CREDITS, {});
  const PER_ROW = 5;
  const all = wanted(cities).filter(({ id }) => credits[id]);
  const rows = [...Map.groupBy(all, (place) => place.city)].flatMap(([city, group]) =>
    Array.from({ length: Math.ceil(group.length / PER_ROW) }, (_, i) => ({
      city,
      title: i === 0 ? city : '',
      tiles: group.slice(i * PER_ROW, (i + 1) * PER_ROW).map(({ id, name }) => ({
        path: `${PHOTOS}small/${id}.webp`,
        note: `${id} ${name}`,
      })),
    })),
  );
  await drawSheets('done', rows, 8);
}

/**
 * choices.json: { "<place ID>": 3 } for the third candidate, or { "file": "File:….jpg", "crop":
 * [left, top, width, height] } with the crop in parts of 1. "file" can be the page of a Flickr photo. null keeps the icon. The licence is read again from Commons.
 * "author" is the name to credit where Commons has none, or has something other than a name.
 * For 한국관광공사 see `koglFile`; "smallCrop" is the part for the square of lists and pins.
 * A key that is no place ID yet needs its ID in `ids` ({ "제주-0006": 1234 }), or waits.
 */
async function add([choicesPath = `${WORK}choices.json`, idsPath = `${WORK}place-ids.json`]) {
  const found = readJson(`${WORK}found.json`, {});
  const credits = readJson(CREDITS, {});
  const { known, waiting } = byPlaceId(readJson(choicesPath, {}), readJson(idsPath, {}));
  if (waiting.length > 0) console.log(`Without an ID yet, not added: ${waiting.length}`);
  const chosen = Object.entries(known)
    .filter(([, choice]) => choice !== null)
    .map(([id, choice]) => {
      const { file = choice, crop, smallCrop, author } = typeof choice === 'object' ? choice : {};
      const title = typeof file === 'number' ? found[id]?.files[file - 1]?.title : file;
      if (!title) throw new Error(`${id}: no candidate ${file}`);
      const kogl = isKogl(title) ? koglFile(choice) : undefined;
      return { id, title, crop, smallCrop, author, kogl };
    });
  // To change a crop, remove the file first.
  const todo = chosen.filter(
    ({ id, title }) => !(existsSync(`${PHOTOS}${id}.webp`) && isFrom(credits[id]?.source, title)),
  );
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const titles = batch.filter(({ kogl }) => !kogl).map(({ title }) => title);
    const files = await Promise.all(titles.filter(isFlickr).map(flickrFile));
    const onCommons = titles.filter((title) => !isFlickr(title)).join('|');
    if (onCommons) {
      const { query } = await commons({
        action: 'query',
        titles: onCommons,
        ...FILE_PROPS,
        iiurlwidth: String(THUMB_WIDTHS[0]),
      });
      files.push(...query.pages.filter((page) => page.imageinfo).map(toFile));
    }
    // While one photo is encoded, the next is on its way.
    const save = async ({ id, title, crop, smallCrop, author, kogl }) => {
      const file = kogl ?? files.find(({ source }) => isFrom(source, title));
      if (!file) throw new Error(`${id}: not found: ${title}`);
      const name = author ?? file.author;
      if (!(kogl || FREE.test(file.licence)) || !name) {
        throw new Error(`${id}: ${file.licence} ${title}`);
      }
      const other = Object.keys(credits).find((k) => k !== id && credits[k].source === file.source);
      if (other) throw new Error(`${id}: ${title} is the photo of ${other}`);

      const url = kogl || isFlickr(title) ? file.thumb : await downloadUrl(file, crop);
      const response = await request(url, kogl ? KOGL_GAP_MS : COMMONS.gapMs);
      const original = new Uint8Array(await response.arrayBuffer());
      if (kogl) await checkWidth(title, original);
      await encode(PHOTOS, id, original, crop, smallCrop);
      const changes = crop ? '잘라 냄, 크기 조정' : '크기 조정';
      credits[id] = { author: name, licence: file.licence, source: file.source, changes };
      writeJson(CREDITS, credits);
      writeJson(IDS, Object.keys(credits).map(Number));
      console.log(`${id} ${title}`);
    };
    await Promise.all(batch.map(save));
  }
}

/** The smallest download from which the cropped part still covers the large size */
async function downloadUrl({ title, width, height, thumb, original }, crop) {
  if (!crop) return thumb;
  const [, , w, h] = crop;
  const needed = Math.max(LARGE.width / w, (LARGE.height / h) * (width / height));
  const step = THUMB_WIDTHS.find((size) => size >= needed);
  if (step === THUMB_WIDTHS[0]) return thumb;
  if (!step || step >= width) return original;
  const { query } = await commons({
    action: 'query',
    titles: title,
    ...FILE_PROPS,
    iiurlwidth: String(step),
  });
  return toFile(query.pages[0]).thumb;
}

const isFrom = (source, title) =>
  source !== undefined &&
  (source === title || decodeURIComponent(source).endsWith(`/wiki/${title.replaceAll(' ', '_')}`));

const isFlickr = (title) => title.startsWith(FLICKR);

/** The photo of a Flickr page, with the licence Flickr states for it now. */
async function flickrFile(page) {
  const url = `${FLICKR}services/oembed?${new URLSearchParams({ format: 'json', url: page })}`;
  const answer = await (await request(url, COMMONS.gapMs)).json();
  return {
    source: page,
    author: answer.author_name,
    licence: answer.license.replace(/^Public Domain Dedication \(CC0\)$/, 'CC0'),
    thumb: answer.url,
  };
}

const [step, ...cities] = process.argv.slice(2);
const steps = { places, search, sheet, add, done };
if (!Object.hasOwn(steps, step)) {
  console.error(`Steps: ${Object.keys(steps).join(', ')}. See the top of this file.`);
  process.exit(2);
}
mkdirSync(WORK, { recursive: true });
await steps[step](cities);
