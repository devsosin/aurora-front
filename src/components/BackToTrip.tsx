import { Link, useRouter } from '@tanstack/react-router';
import type { ListSearch } from '../lib/search';
import { Icon } from './Icon';
import { useIsFromTrip } from './tripSteps';
import { backLink } from './ui';

/** From a page that the trip opened, the same step as the browser's own way back */
export function BackToTrip({ city, search }: { city: string; search: ListSearch }) {
  const router = useRouter();
  const label = (
    <>
      <Icon name="back" />내 일정
    </>
  );
  return useIsFromTrip() ? (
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
    <Link className={backLink} to="/city/$city/my-route" params={{ city }} search={search}>
      {label}
    </Link>
  );
}
