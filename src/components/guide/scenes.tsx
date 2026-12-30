// What the guide shows. The places, photos and numbers are fixed examples; words of the app come
// from where its pages have them.
import type { ReactNode } from 'react';
import { distanceKm, distanceLabel } from '../../lib/geo';
import { hasTyped } from '../../lib/hangul';
import { buildQuestion } from '../../lib/trip/question';
import type { TripPlace } from '../../lib/trip/types';
import { EMPTY_TRIP } from '../../lib/trip/types';
import {
  ASK_CITY,
  CHECK_TITLE,
  CITY_SEARCH,
  COPY_QUESTION,
  GIVE_DAY,
  KEEP,
  KEPT,
  QUESTION,
  QUESTION_COPIED,
  TAKE_TRIP,
  TRIP_TAKEN,
  keptIn,
  placeMeta,
  sharedTitle,
} from '../../lib/words';
import { Icon } from '../Icon';
import { cityPhoto } from '../cityPhotos';
import { photoOf } from '../photos';
import { primaryButton, secondaryButton } from '../ui';
import styles from './guide.module.css';
import { LAND } from './land';

/** Something that has happened in a scene, from then on */
export type Moment =
  | 'search'
  | 'ㅍ'
  | '파'
  | '팔'
  | '파리'
  | 'found'
  | 'read'
  | 'kept'
  | 'question'
  | 'copied'
  | 'sent'
  | 'answering'
  | 'taken'
  | 'lifted'
  | 'second'
  | 'first'
  | 'put down';

interface Step {
  /** Before it, in milliseconds */
  wait: number;
  /** The `data-spot` that the pointer is at. Without one there is no pointer. */
  spot?: string;
  isDown?: boolean;
  then?: Moment;
}

export interface Scene {
  title: string;
  sub: string;
  /** The picture, for whoever does not see it */
  said: string;
  steps: Step[];
  Picture: (props: { has: (moment: Moment) => boolean }) => ReactNode;
}

const tap = (spot: string, then: Moment): Step[] => [
  { wait: 350, spot },
  { wait: 720, spot, isDown: true },
  { wait: 230, spot, then },
];
const leave: Step = { wait: 500 };
const names = (...all: (string | false | undefined)[]) => all.filter(Boolean).join(' ');

/** Which of the pictures that take turns is there */
const view = (isGone: boolean, isThere = true) =>
  names(styles.view, isGone && styles.gone, !isThere && styles.later);

interface ToastProps {
  text: string;
  isOn: boolean;
  /** There is a button at the end of the picture. */
  isHigh?: boolean;
}

const Toast = ({ text, isOn, isHigh }: ToastProps) => (
  <div className={names(styles.toast, isHigh && styles.high, isOn && styles.on)}>{text}</div>
);

// ── A city ──

const CITIES = [
  ['파리', '프랑스'],
  ['타이베이', '대만'],
  ['다낭', '베트남'],
  ['시드니', '호주'],
  ['파타야', '태국'],
] as const;
/** So many have room before something is typed. */
const SHOWN = 4;
/** On the map of `land.ts` */
const PINS = [
  { city: '파리', left: 150, top: 45 },
  { city: '바르셀로나', left: 148, top: 149 },
  { city: '로마', left: 249, top: 142 },
  { city: '프라하', left: 268, top: 27 },
] as const;
const TYPED = ['파리', '팔', '파', 'ㅍ'] as const;

const chooseCity: Scene = {
  title: '도시를 검색하거나 골라 보세요',
  sub: '이름으로 찾거나, 목록이나 지도에서 골라요.',
  said: "예시: 검색창에 '파리'를 입력하면 바로 아래 목록에 파리가 나와요. 목록이나 지도에서 파리를 고르면 돼요.",
  steps: [
    { wait: 500 },
    ...tap('search', 'search'),
    { wait: 380, spot: 'search', then: 'ㅍ' },
    { wait: 220, spot: 'search', then: '파' },
    { wait: 220, spot: 'search', then: '팔' },
    { wait: 240, spot: 'search', then: '파리' },
    { wait: 300, spot: 'search' },
    ...tap('found', 'found'),
    leave,
  ],
  Picture: ({ has }) => {
    const typed = TYPED.find(has) ?? '';
    const cities = typed
      ? CITIES.filter(([city]) => hasTyped(city, typed))
      : CITIES.slice(0, SHOWN);
    return (
      <>
        <div className={styles.map}>
          <svg viewBox="0 0 342 200">
            <path d={LAND} />
          </svg>
          {PINS.map(({ city, ...at }) => (
            <div
              key={city}
              className={names(styles.pin, city === '파리' && has('found') && styles.chosen)}
              style={at}
            >
              <img src={cityPhoto(city)?.small} alt="" />
              {city}
            </div>
          ))}
        </div>
        <div className={styles.sheet}>
          <h3>{ASK_CITY}</h3>
          <div className={names(styles.find, has('search') && styles.typing)} data-spot="search">
            <Icon name="search" />
            {typed ? <span>{typed}</span> : <small>{CITY_SEARCH}</small>}
          </div>
          <div className={styles.cities}>
            {cities.map(([city, country]) => (
              <div
                key={city}
                className={names(styles.city, city === '파리' && has('found') && styles.chosen)}
                data-spot={city === '파리' ? 'found' : undefined}
              >
                <img src={cityPhoto(city)?.small} alt="" />
                <span>
                  <b>{city}</b>
                  <small>{country}</small>
                </span>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  },
};

// ── A place ──

const JIUFEN = 237;
/** The same as in `photoCredits.json`, which is too large to load for one photo */
export const JIUFEN_CREDIT = {
  id: JIUFEN,
  author: 'Another Believer',
  licence: 'CC BY-SA 4.0',
  changes: '크기 조정',
};
export const JIUFEN_PHOTO = photoOf(JIUFEN)?.url ?? '';

const addPlace = (title: string): Scene => ({
  title,
  sub: '다녀온 여행자의 후기에서 가는 이유를 모았어요.',
  said: `예시: 지우펀에 가는 이유를 읽고 '${KEEP}' 버튼을 누르면 내 일정에 담겨요.`,
  steps: [{ wait: 700, then: 'read' }, { wait: 1100 }, ...tap('keep', 'kept'), leave],
  Picture: ({ has }) => (
    <>
      <img className={styles.hero} src={JIUFEN_PHOTO} alt="" />
      <div className={styles.place}>
        <small>
          사진 {JIUFEN_CREDIT.author} {JIUFEN_CREDIT.licence}, {JIUFEN_CREDIT.changes}
        </small>
        <h3>지우펀</h3>
        <small>{placeMeta('관광명소', 106)}</small>
        <p className={names(styles.reason, has('read') && styles.read)}>
          <span>홍등 거리가 아름다운 야경 명소</span>
        </p>
        <div
          className={has('kept') ? `${secondaryButton} ${styles.kept}` : primaryButton}
          data-spot="keep"
        >
          <Icon name={has('kept') ? 'check' : 'plus'} />
          {has('kept') ? `${KEPT} · ${GIVE_DAY}` : KEEP}
          {has('kept') && <Icon name="down" />}
        </div>
      </div>
      <Toast text={keptIn('내 일정')} isOn={has('kept')} />
    </>
  ),
});

// ── The question for an AI ──

const inDanang = (id: number, name: string, lat: number, lng: number): TripPlace => ({
  id,
  name,
  category: '관광명소',
  lat,
  lng,
  city: '다낭',
});
const DANANG = [
  inDanang(383, '미케비치', 16.0617, 108.2469),
  inDanang(30, '한시장', 16.0681, 108.2241),
  inDanang(45, '다낭대성당', 16.0666, 108.2233),
  inDanang(382, '드래곤브릿지', 16.0611, 108.2277),
];
const DANANG_QUESTION = buildQuestion({ ...EMPTY_TRIP, days: [DANANG] });
/** Only that it is the question: nobody reads all of it here. */
const MESSAGE = `${DANANG_QUESTION.split('\n').slice(0, 2).join('\n')} …`;

const askAi: Scene = {
  title: '일정을 짰다면 AI로 점검해 보세요',
  sub: '오로라가 만든 질문을 복사해 AI에 붙여 넣어요.',
  said: `예시: 다낭 일정에서 '${CHECK_TITLE}' 버튼을 누르면 질문이 만들어져요. 질문을 복사해 자주 쓰는 AI에 붙여 넣으면 AI가 답변해요.`,
  steps: [
    { wait: 700 },
    ...tap('check', 'question'),
    { wait: 200 },
    { wait: 1700 },
    ...tap('copy', 'copied'),
    leave,
    { wait: 900, then: 'sent' },
    { wait: 900, then: 'answering' },
  ],
  Picture: ({ has }) => (
    <>
      <div className={view(has('question'))}>
        <h3>다낭</h3>
        <p className={styles.day}>1일차</p>
        {DANANG.map((place, i) => {
          const next = DANANG[i + 1];
          return (
            <div key={place.id}>
              <Stop number={i + 1} name={place.name} />
              {next && <p className={styles.way}>{distanceLabel(distanceKm(place, next))}</p>}
            </div>
          );
        })}
        <div className={styles.low} data-spot="check">
          <div className={primaryButton}>{CHECK_TITLE}</div>
        </div>
      </div>
      <div className={view(has('sent'), has('question'))}>
        <h4>{QUESTION}</h4>
        <div className={styles.question}>{has('question') && <p>{DANANG_QUESTION}</p>}</div>
        <div className={styles.low} data-spot="copy">
          <div className={primaryButton}>{COPY_QUESTION}</div>
        </div>
      </div>
      <div className={names(view(false, has('sent')), styles.chat)}>
        <p className={styles.mine}>{MESSAGE}</p>
        <p className={names(styles.answer, has('answering') && styles.on)}>답변하는 중…</p>
      </div>
      <Toast text={QUESTION_COPIED} isOn={has('copied') && !has('sent')} isHigh />
    </>
  ),
};

const Stop = ({ number, name }: { number: number; name: string }) => (
  <div className={styles.stop}>
    <i>{number}</i>
    {name}
  </div>
);

// ── A trip that someone sent ──

const BARCELONA = [
  { id: 10, name: '사그라다 파밀리아 성당', reason: '안팎의 분위기가 전혀 달라 내부도 볼만함' },
  { id: 447, name: '까사 밀라', reason: '바위산을 닮은 거친 외벽이 독특한 가우디 건물' },
  { id: 446, name: '까사 바트요', reason: '뼈를 닮은 곡선 외관이 독특함' },
] as const;

const takeTrip: Scene = {
  title: '공유받은 일정을 가져와 보세요',
  sub: '내 일정으로 가져오면 마음대로 바꿀 수 있어요.',
  said: `예시: 공유받은 바르셀로나 일정에서 '${TAKE_TRIP}' 버튼을 누르면 내 일정이 되고, 장소 순서를 바꿀 수 있어요.`,
  steps: [
    { wait: 900 },
    ...tap('take', 'taken'),
    { wait: 700, spot: 'slot 2' },
    { wait: 700, spot: 'slot 2', isDown: true, then: 'lifted' },
    { wait: 300, spot: 'slot 1', isDown: true, then: 'second' },
    { wait: 420, spot: 'slot 0', isDown: true, then: 'first' },
    { wait: 620, spot: 'slot 0', then: 'put down' },
    leave,
  ],
  Picture: ({ has }) => {
    // Where each of the three is
    const order = has('first') ? [1, 2, 0] : has('second') ? [0, 2, 1] : [0, 1, 2];
    return (
      <>
        <div className={view(has('taken'))}>
          <h3>{sharedTitle('바르셀로나')}</h3>
          <p className={styles.day}>1일차</p>
          {BARCELONA.map(({ id, name, reason }, i) => (
            <div key={id} className={styles.row}>
              <img src={photoOf(id)?.small} alt="" />
              <i>{i + 1}</i>
              <span>
                <b>{name}</b>
                <small>{reason}</small>
              </span>
            </div>
          ))}
          <div className={styles.low} data-spot="take">
            <div className={primaryButton}>{TAKE_TRIP}</div>
          </div>
        </div>
        <div className={view(false, has('taken'))}>
          <h3>바르셀로나</h3>
          <p className={styles.day}>1일차</p>
          <div className={styles.slots}>
            {BARCELONA.map(({ id, name }, i) => (
              <div key={id}>
                <span data-spot={`slot ${i}`} />
                <div
                  className={names(
                    styles.moving,
                    i === 2 && has('lifted') && !has('put down') && styles.lifted,
                  )}
                  style={{ transform: `translateY(${((order[i] ?? i) - i) * 100}%)` }}
                >
                  <Stop number={(order[i] ?? i) + 1} name={name} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <Toast text={TRIP_TAKEN} isOn={has('taken')} />
      </>
    );
  },
};

/** By what the first page is */
export const WAYS = {
  start: {
    scenes: [chooseCity, addPlace('이유를 보고 일정에 담아 보세요'), askAi],
    last: '도시 고르러 가기',
  },
  shared: {
    scenes: [takeTrip, addPlace('마음에 드는 곳을 더 담아 보세요'), askAi],
    last: '공유받은 일정 보기',
  },
};
