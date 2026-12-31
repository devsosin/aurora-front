import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dialog, dialogActions } from '../../components/Dialog';
import { showNews } from '../../components/toast';
import { Button } from '../../components/ui';
import { getAdConsentText, setAdConsent } from '../../lib/api/account';
import { ApiError } from '../../lib/api/client';
import styles from './accountMenu.module.css';
import { DAY } from './finish';
import { problemOf } from './messages';
import { endIfLoggedOut } from './request';
import { useRequest } from './Screen';
import { useMe } from './useMe';

const dayOf = (at: string | null) => DAY.format(at ? new Date(at) : new Date());

/** To agree to mail with advertising, or to withdraw */
export function ConsentDialog({ accountId, onClose }: { accountId: number; onClose: () => void }) {
  const client = useQueryClient();
  const me = useMe(accountId, true);
  const wording = useQuery({
    queryKey: ['ad-consent'],
    queryFn: getAdConsentText,
    enabled: me.data?.adConsent === false,
    retry: false,
    staleTime: 0,
    networkMode: 'always',
  });
  const { problem, isPending, run } = useRequest();
  const isAgreed = me.data?.adConsent;
  const change = (version?: number) =>
    void run(
      async () => {
        const account = await setAdConsent(version);
        client.setQueryData(['me', accountId], account);
        onClose();
        const day = dayOf(account.adConsentChangedAt);
        const done = version === undefined ? '동의를 철회했어요' : '에 동의했어요';
        const gap = version === undefined ? ' ' : '';
        showNews(`${day}에 광고성 정보 수신${gap}${done}. 메일로도 알려 드려요.`);
      },
      (error) => {
        endIfLoggedOut(accountId, error);
        if (error instanceof ApiError && error.code === 'OLD_CONSENT_TEXT') void wording.refetch();
      },
    );

  const error = me.error ?? (isAgreed === false ? wording.error : null);
  const isReady = isAgreed === true || (isAgreed === false && wording.data !== undefined);
  const [first, ...rest] = wording.data?.text.split('\n') ?? [];
  return (
    <Dialog title="광고성 정보 수신 동의" hasClose onClose={onClose}>
      {isAgreed === true && (
        <p>
          {dayOf(me.data?.adConsentChangedAt ?? null)}에 동의했어요. 철회하면 광고 메일을 보내지
          않아요.
        </p>
      )}
      {isAgreed === false && wording.data && (
        <>
          <p>{first}</p>
          <p className={styles.say}>{rest.join('\n')}</p>
        </>
      )}
      {!isReady && !error && <p role="status">불러오는 중이에요</p>}
      {(error || problem) && (
        <p className={styles.bad} role="alert">
          {problem?.text ?? problemOf(error).text}
        </p>
      )}
      <div className={dialogActions}>
        <Button onClick={onClose}>닫기</Button>
        {error ? (
          <Button primary onClick={() => void (me.error ? me.refetch() : wording.refetch())}>
            다시 시도
          </Button>
        ) : (
          <Button
            primary
            disabled={!isReady || isPending}
            onClick={() => {
              change(isAgreed ? undefined : wording.data?.version);
            }}
          >
            {isAgreed ? '동의 철회하기' : '동의하기'}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
