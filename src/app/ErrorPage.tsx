import type { ReactNode } from 'react';
import { Button, Notice } from '../components/ui';

/** Something broke that no page handles. */
export function ErrorPage(): ReactNode {
  return (
    <Notice
      alert
      title="화면을 열지 못했어요"
      actions={
        <Button
          onClick={() => {
            window.location.reload();
          }}
        >
          새로고침
        </Button>
      }
    >
      저장한 장소와 코스, 내 일정은 이 브라우저에 그대로 있어요.
    </Notice>
  );
}
