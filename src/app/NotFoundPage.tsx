import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { usePageTitle } from '../components/usePageTitle';
import { Notice, sourceLink } from '../components/ui';

export function NotFoundPage(): ReactNode {
  usePageTitle('없는 주소');
  return (
    <Notice
      title="없는 주소예요"
      actions={
        <Link className={sourceLink} to="/">
          장소 보러 가기
        </Link>
      }
    >
      주소를 다시 확인해 주세요.
    </Notice>
  );
}
