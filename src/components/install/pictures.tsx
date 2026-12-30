// What the install scene shows for each browser. The phones and menus are drawn; what a menu has
// besides the named entry is only a grey line, as its words are not known.
import type { ReactNode } from 'react';
import type { IconName } from '../Icon';
import { Icon } from '../Icon';
import { tap } from '../guide/Stage';
import type { Playable, Step } from '../guide/Stage';
import styles from './install.module.css';
import startPhone from './pictures/start-phone.webp';
import tripPhone from './pictures/trip-phone.webp';
import tripWide from './pictures/trip-wide.webp';
import type { Way } from './way';

type Moment = 'icon' | 'open' | 'c1' | 'c2' | 'c3' | 'c4' | 'down' | 'end';
type Has = (moment: Moment) => boolean;

interface InstallSceneWords {
  title: string;
  sub: string;
  /** The picture, for whoever does not see it */
  said: string;
  scene: Playable<Moment>;
}

const ICON = '/icons/maskable-192.png';
const OFFLINE = '인터넷이 안 돼도 내 일정을 볼 수 있어요.';
const HOME = '홈 화면에 추가';
const names = (...all: (string | false | undefined)[]) => all.filter(Boolean).join(' ');

const DRAWN = {
  menu: <path d="M4 6h16M4 12h16M4 18h11" />,
  tabs: (
    <path d="M4 10.5a2.5 2.5 0 0 1 2.5-2.5h7a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 17.5ZM8 5h9a3 3 0 0 1 3 3v8" />
  ),
  dots: <path d="M12 5v.01M12 12v.01M12 19v.01" strokeWidth="3" />,
  compass: <path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M15.5 8.5l-2 5-5 2 2-5z" />,
  globe: (
    <path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18" />
  ),
};
type Sign = keyof typeof DRAWN | Extract<IconName, 'share' | 'check' | 'copy' | 'more' | 'add'>;

const isDrawn = (name: Sign): name is keyof typeof DRAWN => name in DRAWN;

function Mark({ name }: { name: Sign }) {
  if (!isDrawn(name)) return <Icon name={name} />;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DRAWN[name]}
    </svg>
  );
}

// ── Android and computers ──

const Empty = ({ count }: { count: number }) =>
  Array.from({ length: count }, (_, i) => (
    <div key={i}>
      <b />
    </div>
  ));

/** The pointer goes, and the result stays */
const leave: Step<Moment> = { wait: 500 };

const open: Step<Moment>[] = [
  { wait: 700, then: 'icon' },
  { wait: 700 },
  ...tap<Moment>('icon', 'open'),
  leave,
];

const Android = ({ has }: { has: Has }) => (
  <>
    <div className={styles.home}>
      <Empty count={9} />
      <div className={names(styles.me, has('icon') && styles.on)} data-spot="icon">
        <img src={ICON} alt="" />
        오로라
      </div>
      <Empty count={2} />
    </div>
    <div className={names(styles.opened, has('open') && styles.on)}>
      <img src={tripPhone} alt="" />
    </div>
  </>
);

const Desktop = ({ has }: { has: Has }) => (
  <div className={styles.desk}>
    <div className={names(styles.window, has('open') && styles.on)}>
      <p>
        <img src={ICON} alt="" />
        오로라
      </p>
      <img src={tripWide} alt="" />
    </div>
    <div className={styles.dock}>
      <b />
      <b />
      <b />
      <img className={has('icon') ? styles.on : undefined} src={ICON} alt="" data-spot="icon" />
    </div>
  </div>
);

// ── A browser on a phone ──

interface Row {
  text: string;
  /** The same on two lines, where it does not fit on one */
  lines?: [string, string];
  sign: Sign;
}

/** All steps at once, at the end of the scene */
const Steps = ({ rows, note, isOn }: { rows: Row[]; note?: string; isOn: boolean }) => (
  <div className={names(styles.layer, styles.steps, isOn && styles.on)}>
    <h3>이 순서대로 해 보세요</h3>
    <ol>
      {rows.map(({ text, lines, sign }, i) => (
        <li key={text}>
          <i>{i + 1}</i>
          <span>
            {lines ? (
              <>
                {lines[0]}
                <br />
                {lines[1]}
              </>
            ) : (
              text
            )}
          </span>
          <Mark name={sign} />
        </li>
      ))}
    </ol>
    {note && <p>{note}</p>}
  </div>
);

const saidSteps = (rows: Row[], note?: string) =>
  [...rows.map(({ text }, i) => `${i + 1}번, ${text}.`), note].filter(Boolean).join(' ');

/** What to do now, above the picture. It gives way to the next one. */
const Captions = ({ texts, moments, has }: { texts: string[]; moments: Moment[]; has: Has }) =>
  texts.map((text, i) => {
    const [own, next] = [moments[i], moments[i + 1]];
    const isOn = own !== undefined && has(own) && !(next && has(next));
    return (
      <div key={text} className={names(styles.layer, styles.caption, isOn && styles.on)}>
        <i>{i + 1}</i>
        <span>{text}</span>
      </div>
    );
  });

const Bar = ({ grey }: { grey: number }) => (
  <div className={styles.item}>
    <u style={{ width: grey }} />
  </div>
);

interface ItemProps {
  sign: Sign;
  text: string;
  spot: string;
}

const Named = ({ sign, text, spot }: ItemProps) => (
  <div className={`${styles.item} ${styles.hit}`} data-spot={spot}>
    <Mark name={sign} />
    {text}
  </div>
);

const Site = () => (
  <div className={styles.site}>
    <img src={ICON} alt="" />
    <span>
      오로라<small>aurora.sosin.biz</small>
    </span>
  </div>
);

const Round = ({ sign, spot }: { sign: Sign; spot?: string }) => (
  <span className={styles.round} data-spot={spot}>
    <Mark name={sign} />
  </span>
);

const Screen = ({ children }: { children: ReactNode }) => (
  <div className={styles.screen}>
    <img src={startPhone} alt="" />
    {children}
  </div>
);

const layer = (isOn: boolean) => names(styles.layer, styles.rising, isOn && styles.on);

// ── An iPhone or an iPad ──

type From = Extract<Way, { kind: 'iphone' }>['from'];

const IPHONE_ROWS: Row[] = [
  { text: '주소창 왼쪽 버튼 누르기', sign: 'menu' },
  { text: "'공유' 누르기", sign: 'share' },
  {
    text: `아래로 내려서 '${HOME}' 누르기`,
    lines: ['아래로 내려서', `'${HOME}' 누르기`],
    sign: 'add',
  },
  { text: "'추가' 누르기", sign: 'check' },
];
const CAPTIONS = [
  '주소창 왼쪽의 버튼을 눌러요',
  "'공유'를 눌러요",
  `아래로 내려서 '${HOME}'를 눌러요`,
  "'추가'를 누르면 끝이에요",
];

function iphone(from: From): InstallSceneWords {
  /** The share button is in sight: there is no menu before it. */
  const isShort = from === 'share-top' || from === 'share-bottom';
  const isDots = from === 'dots';
  const rows = IPHONE_ROWS.slice(isShort ? 1 : 0);
  if (isDots) rows[0] = { text: '주소창 오른쪽 ··· 버튼 누르기', sign: 'more' };
  const captions = CAPTIONS.slice(isShort ? 1 : 0);
  if (isDots) captions[0] = '주소창 오른쪽의 ··· 버튼을 눌러요';
  const moments: Moment[] = isShort ? ['c2', 'c3', 'c4'] : ['c1', 'c2', 'c3', 'c4'];
  const note = isShort ? undefined : '공유 버튼이 이미 보이면 2번부터 하세요.';
  const menu: Step<Moment>[] = isShort
    ? [{ wait: 50, then: 'c2' }]
    : [{ wait: 50, then: 'c1' }, { wait: 900 }, ...tap<Moment>('menu', 'c2')];
  return {
    title: `${HOME}하면 앱처럼 열려요`,
    sub: OFFLINE,
    said: saidSteps(rows, note),
    scene: {
      steps: [
        ...menu,
        { wait: isShort ? 900 : 700 },
        ...tap<Moment>('share', 'c3'),
        { wait: 700, then: 'down' },
        { wait: 700 },
        ...tap<Moment>('home', 'c4'),
        { wait: 900 },
        ...tap<Moment>('add', 'end'),
        leave,
      ],
      Picture: ({ has }) => (
        <>
          <Captions texts={captions} moments={moments} has={has} />
          <Screen>
            <div className={names(styles.toolbar, from === 'share-top' && styles.top)}>
              {from === 'menu' || from === 'dots' ? (
                <>
                  <div className={styles.url}>
                    {from === 'menu' && (
                      <span data-spot="menu">
                        <Mark name="menu" />
                      </span>
                    )}
                    <span>aurora.sosin.biz</span>
                  </div>
                  <Round sign={isDots ? 'more' : 'tabs'} spot={isDots ? 'menu' : undefined} />
                </>
              ) : (
                <>
                  <div className={styles.url}>
                    <span>aurora.sosin.biz</span>
                  </div>
                  <Round sign="share" spot="share" />
                </>
              )}
            </div>
            {!isShort && (
              <div className={layer(has('c2') && !has('c3'))}>
                <div className={names(styles.menu, isDots && styles.right)}>
                  <Bar grey={120} />
                  <Named sign="share" text="공유" spot="share" />
                  <Bar grey={96} />
                  <Bar grey={140} />
                </div>
              </div>
            )}
            <div className={layer(has('c3') && !has('c4'))}>
              <div className={styles.sheet}>
                <Site />
                <div className={styles.scrolled}>
                  <div className={names(styles.entries, has('down') && styles.to)}>
                    {[130, 90, 150, 110, 80].map((grey) => (
                      <Bar key={grey} grey={grey} />
                    ))}
                    <Named sign="add" text={HOME} spot="home" />
                    <Bar grey={120} />
                    <Bar grey={90} />
                  </div>
                </div>
              </div>
            </div>
            <div className={layer(has('c4'))}>
              <div className={styles.sheet}>
                <div className={styles.form}>
                  <span>취소</span>
                  {HOME}
                  <em data-spot="add">추가</em>
                </div>
                <div className={styles.box}>
                  <Site />
                </div>
                <div className={styles.box}>
                  웹 앱으로 열기
                  <span className={styles.switch} />
                </div>
              </div>
            </div>
          </Screen>
          <Steps rows={rows} note={note} isOn={has('end')} />
        </>
      ),
    },
  };
}

// ── Inside of another app ──

const outOfKakao = (
  spot: ReactNode,
  sheet: ReactNode,
  captions: string[],
  rows: Row[],
  note?: string,
) => ({
  steps: [
    { wait: 50, then: 'c1' as const },
    { wait: 900 },
    ...tap<Moment>('menu', 'c2'),
    { wait: 700 },
    ...tap<Moment>('open', 'end'),
    leave,
  ],
  Picture: ({ has }: { has: Has }) => (
    <>
      <Captions texts={captions} moments={['c1', 'c2']} has={has} />
      <Screen>
        <div className={names(styles.toolbar, styles.end)}>{spot}</div>
        <div className={layer(has('c2'))}>{sheet}</div>
      </Screen>
      <Steps rows={rows} note={note} isOn={has('end')} />
    </>
  ),
});

function kakaoIphone(): InstallSceneWords {
  const rows: Row[] = [
    { text: '오른쪽 아래 공유 버튼 누르기', sign: 'share' },
    { text: 'Safari 고르기', sign: 'compass' },
    { text: `Safari에서 ${HOME}하기`, sign: 'add' },
  ];
  const note = "Safari가 보이지 않으면 '더 보기'를 눌러 보세요.";
  return {
    title: 'Safari에서 열어 보세요',
    sub: `카카오톡에서는 ${HOME}할 수 없어요.`,
    said: saidSteps(rows, note),
    scene: outOfKakao(
      <Round sign="share" spot="menu" />,
      <div className={names(styles.sheet, styles.lower)}>
        <Site />
        <div className={styles.apps}>
          <span>
            <b />
          </span>
          <span className={styles.hit} data-spot="open">
            <b>
              <Mark name="compass" />
            </b>
            Safari
          </span>
          <span>
            <b />
          </span>
          <span>
            <b />
          </span>
        </div>
        <div className={styles.box}>
          <Bar grey={120} />
          <Bar grey={90} />
        </div>
      </div>,
      ['오른쪽 아래 공유 버튼을 눌러요', 'Safari를 골라요'],
      rows,
      note,
    ),
  };
}

function kakaoAndroid(): InstallSceneWords {
  const rows: Row[] = [
    { text: '오른쪽 아래 ⋮ 버튼 누르기', sign: 'dots' },
    { text: "'다른 브라우저로 열기' 누르기", sign: 'globe' },
    { text: "열린 화면에서 '설치하기' 누르기", sign: 'check' },
  ];
  return {
    title: '다른 브라우저로 열어 보세요',
    sub: '카카오톡에서는 앱으로 설치할 수 없어요.',
    said: saidSteps(rows),
    scene: outOfKakao(
      <Round sign="dots" spot="menu" />,
      <div className={names(styles.menu, styles.right, styles.wide)}>
        <Bar grey={120} />
        <Bar grey={96} />
        <Named sign="globe" text="다른 브라우저로 열기" spot="open" />
        <Bar grey={110} />
      </div>,
      ['오른쪽 아래 ⋮ 버튼을 눌러요', "'다른 브라우저로 열기'를 눌러요"],
      rows,
    ),
  };
}

/** Naver and Instagram: what their menus are called is not known, so only the address. */
function inApp(): InstallSceneWords {
  const rows: Row[] = [
    { text: "아래 '주소 복사하기' 누르기", sign: 'copy' },
    { text: 'Safari나 Chrome 열기', sign: 'compass' },
    { text: '주소창에 붙여넣기', sign: 'globe' },
  ];
  return {
    title: 'Safari나 Chrome에서 열어 보세요',
    sub: `지금 화면에서는 ${HOME}할 수 없어요.`,
    said: saidSteps(rows),
    scene: { steps: [], Picture: () => <Steps rows={rows} isOn /> },
  };
}

export function sceneOf(way: Way): InstallSceneWords {
  switch (way.kind) {
    case 'android':
      return {
        title: '앱으로 설치하면 홈 화면에서 바로 열려요',
        sub: OFFLINE,
        said: '예시: 홈 화면에 생긴 오로라 아이콘을 누르면 내 일정이 바로 열려요.',
        scene: { steps: open, Picture: Android },
      };
    case 'desktop':
      return {
        title: '컴퓨터에도 앱으로 설치할 수 있어요',
        sub: `아이콘을 누르면 오로라가 바로 열려요. ${OFFLINE}`,
        said: '예시: 오로라 아이콘을 누르면 오로라가 따로 창으로 열려요.',
        scene: { steps: open, Picture: Desktop },
      };
    case 'iphone':
      return iphone(way.from);
    case 'kakao-iphone':
      return kakaoIphone();
    case 'kakao-android':
      return kakaoAndroid();
    case 'in-app':
      return inApp();
  }
}
