import type { ReactNode } from 'react';

const SHAPES = {
  back: <path d="m15 18-6-6 6-6" />,
  next: <path d="m9 6 6 6-6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  up: <path d="m6 15 6-6 6 6" />,
  go: <path d="M5 12h14M13 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M20 6 9 17l-5-5" />,
  add: (
    <path d="M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM12 8.5v7M8.5 12h7" />
  ),
  close: <path d="M18 6 6 18M6 6l12 12" />,
  split: <path d="M4 12h16M12 8V3M9.5 5.5 12 3l2.5 2.5M12 16v5M9.5 18.5 12 21l2.5-2.5" />,
  join: <path d="M4 12h16M12 3v5.5M9.5 6 12 8.5 14.5 6M12 21v-5.5M9.5 18l2.5-2.5 2.5 2.5" />,
  share: <path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  pen: <path d="M4 20h4L19 9l-4-4L4 16ZM13 7l4 4" />,
  copy: <path d="M9 9h11v11H9ZM5 15H4V4h11v1" />,
  calendar: <path d="M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4" />,
  bag: <path d="M4 8h16v11H4ZM9 8V5h6v3M4 13h16" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  food: <path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-2.5 1-4 4-4 7v3h4" />,
  cafe: (
    <path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v2M12 3v2" />
  ),
  shop: <path d="M5 8h14l1 13H4ZM9 11V7a3 3 0 0 1 6 0v4" />,
  transit: (
    <>
      <rect x="5" y="3" width="14" height="14" rx="3" />
      <path d="M5 11h14M8 21l2-4M16 21l-2-4" />
    </>
  ),
  sight: <path d="M3 21h18M5 21V10M19 21V10M9.5 21V10M14.5 21V10M3 10l9-6 9 6Z" />,
  place: (
    <>
      <path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof SHAPES;

const CATEGORY_ICON: Record<string, IconName> = {
  식당: 'food',
  카페: 'cafe',
  쇼핑몰: 'shop',
  교통시설: 'transit',
  관광명소: 'sight',
};

export const categoryIcon = (category: string): IconName => CATEGORY_ICON[category] ?? 'place';

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[name]}
    </svg>
  );
}
