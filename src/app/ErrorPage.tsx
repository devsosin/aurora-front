import type { ReactNode } from 'react';
import { Button, Notice, secondaryButton } from '../components/ui';

/** Something broke that no page handles. */
export function ErrorPage(): ReactNode {
  return (
    <Notice
      alert
      title="화면을 열지 못했어요"
      actions={
        <>
          <Button
            onClick={() => {
              window.location.reload();
            }}
          >
            새로고침
          </Button>
          {/* An installed app has no address bar to leave with. Not a step of the router: it may be what broke. */}
          <a className={secondaryButton} href="/">
            첫 화면으로 가기
          </a>
        </>
      }
    >
      내 일정은 이 브라우저에 그대로 있어요.
    </Notice>
  );
}
