import { Link, useRouter } from '@tanstack/react-router';
import { Icon } from './Icon';
import { backLink } from './ui';

/** To the page before this one. Opened by its address, there is none. */
export function PageBack() {
  const router = useRouter();
  const label = (
    <>
      <Icon name="back" />
      뒤로
    </>
  );
  return router.history.canGoBack() ? (
    <button
      type="button"
      className={backLink}
      onClick={() => {
        router.history.back();
      }}
    >
      {label}
    </button>
  ) : (
    <Link className={backLink} to="/">
      {label}
    </Link>
  );
}
