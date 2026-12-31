// After a login: tells what came of it, and leads back to where one came from.
import { useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { takeAfterSignIn } from '../../components/install/login';
import { showNews } from '../../components/toast';
import type { Entered } from '../../lib/session';
import { draft } from './draft';
import { askToPick } from './pick';
import { forgetCode } from './pending';

export type Way = 'login' | 'signup' | 'password';

export const DAY = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeZone: 'Asia/Seoul' });

/** Empty if there is nothing to tell */
export function newsOf(way: Way, { account, opened, unsentOfOther }: Entered) {
  const texts: string[] = [];
  if (way === 'signup') texts.push('가입했어요.');
  if (way === 'password') texts.push('비밀번호를 바꾸고 로그인했어요.');
  if (opened && opened.moved > 0) {
    texts.push(`이 기기의 일정 ${opened.moved}개를 계정에 저장했어요.`);
  }
  if (way === 'signup' && account.adConsent && account.adConsentChangedAt) {
    const day = DAY.format(new Date(account.adConsentChangedAt));
    texts.push(`${day}에 광고성 정보 수신에 동의했어요. 메일로도 알려 드려요.`);
  }
  if (unsentOfOther > 0) {
    texts.push(`다른 계정의 일정 ${unsentOfOther}개는 저장하지 못해 이 기기에 남겨 뒀어요.`);
  }
  return texts.join(' ');
}

export function useFinish(way: Way) {
  const router = useRouter();
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  return (entered: Entered) => {
    forgetCode();
    draft.clear();
    const news = newsOf(way, entered);
    if (news) showNews(news);
    // Those that the account did not take by itself
    if (entered.opened?.waiting) askToPick(entered.account.accountId);
    // Gone elsewhere while the answer was on its way: one stays there.
    if (!isHere.current) return;
    const next = takeAfterSignIn();
    if (next) {
      const stop = router.subscribe('onRendered', () => {
        stop();
        setTimeout(next);
      });
    }
    // All screens of the login leave the history at once.
    const { state } = router.history.location;
    const depth = state.accountDepth ?? 1;
    if (state.__TSR_index >= depth) router.history.go(-depth);
    else void router.navigate({ to: '/', replace: true });
  };
}
