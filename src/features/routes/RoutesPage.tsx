import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { RouteStory } from '../../components/RouteStory';
import { TargetTrip } from '../../components/TargetTrip';
import { useCity, useCityView } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import {
  Button,
  LoadError,
  LoadingRows,
  Notice,
  field,
  secondaryButton,
  tabs,
} from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { isNotFound } from '../../lib/api/client';
import { routesQuery } from '../../lib/api/queries';
import type { Companion } from '../../lib/api/types';
import type { ListSearch } from '../../lib/search';
import { THEMES, parseThemes } from '../../lib/themes';
import { WITH, durationLabel } from '../../lib/words';
import styles from './routes.module.css';
import { toTravellerRoute } from './travellerRoute';

const COMPANIONS = Object.entries(WITH) as [Companion, string][];

/** Orders of places from real blog posts, to look at and to start from. */
export function RoutesPage(): ReactNode {
  const city = useCity();
  const search = useSearch({ from: '__root__' });
  const { with: companion, topic, duration } = search;
  const navigate = useNavigate();
  const pages = useInfiniteQuery(routesQuery(city, companion, topic));
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = pages;

  const routes = useMemo(
    () =>
      data?.pages.flatMap((page) =>
        page.routes.flatMap((route) => toTravellerRoute(city, route) ?? []),
      ) ?? [],
    [data, city],
  );
  const durations = [
    ...new Set([...(duration ? [duration] : []), ...routes.flatMap((r) => r.duration ?? [])]),
  ].sort();
  const matching = duration ? routes.filter((route) => route.duration === duration) : routes;

  // The API does not know the duration: look on until there is one.
  const looksOn = matching.length === 0 && hasNextPage && !isFetchNextPageError;
  useEffect(() => {
    if (looksOn && !isFetchingNextPage) void fetchNextPage();
  }, [looksOn, isFetchingNextPage, fetchNextPage]);

  const filter = [city, companion, topic, duration].join('|');
  const [shown, setShown] = useState({ filter, id: 0, moved: 0 });
  const current =
    (shown.filter === filter && matching.find((route) => route.articleId === shown.id)) ||
    matching[0];
  const cityView = useCityView(city);
  useShowOnMap({
    view: data && !current && !hasNextPage ? cityView : null,
    preview: current?.stops ?? NONE,
    frame: ['routes', filter, shown.filter === filter ? shown.moved : 0].join('|'),
    whole: true,
  });
  const title = `${city} 여행 코스 둘러보기`;
  usePageTitle(`${city} 여행 코스`);
  usePanelPage(`routes|${city}`, { title, restores: true });

  const show = (change: ListSearch) =>
    void navigate({
      to: '/city/$city/routes',
      params: { city },
      search: { ...search, ...change },
      replace: true,
    });

  return (
    <>
      <div className={styles.head}>
        <h1 tabIndex={-1}>{title}</h1>
        <p>블로그 후기에 나온 방문 순서예요. 내 일정에 담아 자유롭게 바꿔 보세요.</p>
        <TargetTrip />
      </div>
      <div className={tabs} role="group" aria-label="동행">
        {[[undefined, '전체'] as const, ...COMPANIONS].map(([key, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={companion === key}
            onClick={() => {
              show({ with: key });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={styles.filters}>
        <select
          className={field}
          aria-label="테마"
          value={topic ?? ''}
          onChange={(event) => {
            show({ topic: parseThemes([event.target.value])[0] });
          }}
        >
          <option value="">모든 테마</option>
          {THEMES.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select
          className={field}
          aria-label="여행 기간"
          value={duration ?? ''}
          onChange={(event) => {
            show({ duration: event.target.value || undefined });
          }}
        >
          <option value="">모든 기간</option>
          {durations.map((name) => (
            <option key={name} value={name}>
              {durationLabel(name)}
            </option>
          ))}
        </select>
      </div>
      {isNotFound(pages.error) ? (
        <Notice
          title={`${city} 여행 코스는 아직 없어요`}
          actions={
            <Link className={secondaryButton} to="/cities" search={{ ...search, page: 'routes' }}>
              다른 도시 고르기
            </Link>
          }
        >
          다른 도시의 여행 코스를 둘러보세요.
        </Notice>
      ) : pages.isError && !data ? (
        <LoadError what="코스를" onRetry={() => void pages.refetch()} />
      ) : !data || looksOn ? (
        <LoadingRows count={3} />
      ) : (
        <>
          {matching.length === 0 && !isFetchNextPageError && (
            <Notice title="조건에 맞는 코스가 아직 없어요">
              동행이나 테마, 기간을 바꿔 보세요.
            </Notice>
          )}
          {matching.map((route) => (
            <RouteStory
              key={route.articleId}
              route={route}
              wanted={companion}
              shown={route === current}
              onShow={(moves) => {
                setShown((old) => ({
                  filter,
                  id: route.articleId,
                  moved: moves ? route.articleId : old.filter === filter ? old.moved : 0,
                }));
              }}
            />
          ))}
          {isFetchNextPageError ? (
            <LoadError what="다음 코스를" onRetry={() => void fetchNextPage()} />
          ) : (
            hasNextPage && (
              <div className={styles.more}>
                <Button onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? '불러오는 중이에요' : '더 보기'}
                </Button>
              </div>
            )
          )}
        </>
      )}
    </>
  );
}

const NONE: never[] = [];
