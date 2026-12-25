import type { ReactNode } from 'react';
import { Button, Notice } from '../components/ui';

/** In place of the map: no WebGL, or its files did not load. The pages work without it. */
export function MapUnavailable(): ReactNode {
  return (
    <Notice
      title="지도를 그릴 수 없어요"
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
      목록과 내 경로는 그대로 쓸 수 있어요. 새로고침해도 그대로면 브라우저 설정에서 하드웨어 가속을
      켜 보세요.
    </Notice>
  );
}
