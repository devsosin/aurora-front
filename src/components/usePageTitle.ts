import { useEffect } from 'react';

export const APP_NAME = '오로라';
export const TAGLINE = '당신의 여행 나침반';

/** Without a title it is the start page. */
export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} - ${APP_NAME}` : `${APP_NAME} - ${TAGLINE}`;
  }, [title]);
}
