import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { PlaceRow } from '../../components/PlaceRow';
import { Button, LoadError, LoadingRows, Notice } from '../../components/ui';
import { picksQuery } from '../../lib/api/queries';
import type { PickedPlace, View } from '../../lib/api/types';
import type { ListSearch } from '../../lib/search';
import { writtenLine } from '../../lib/search';
import { placesInSeason, seasonKey, seasonNote, seasonPlaces } from '../../lib/seasons';
import type { ThemeKey } from '../../lib/themes';
import { themeLabel } from '../../lib/themes';
import { placeMeta } from '../../lib/words';
import styles from './city.module.css';
import { closedTitle, emptyTitle } from './summary';

interface PickedListProps {
  city: string;
  view: View;
  themes: ThemeKey[];
  /** The label whose places come first */
  season?: string;
  onChange: (search: ListSearch) => void;
}

/** Fewer places than this in a view: the recommended ones with the theme are worth a look. */
const FEW = 5;

/** The chosen places of a view and theme, then the other places page by page. */
export function PickedList({ city, view, themes, season, onChange }: PickedListProps) {
  const picks = useInfiniteQuery(picksQuery(city, view, themes));
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = picks;
  const [chosen, ...others] = data?.pages ?? [];

  // Nothing was chosen: what else there is about the theme helps more than an empty page.
  const isEmpty = chosen?.view.open === true && chosen.places.length === 0;
  const wantsOthers = isEmpty && others.length === 0 && hasNextPage && !isFetchNextPageError;
  useEffect(() => {
    if (wantsOthers) void fetchNextPage();
  }, [wantsOthers, fetchNextPage]);

  if (!chosen) {
    return picks.isError ? (
      <LoadError what="장소를" onRetry={() => void picks.refetch()} />
    ) : (
      <LoadingRows />
    );
  }
  if (!chosen.view.open) {
    return (
      <Notice
        title={closedTitle(city, view)}
        actions={
          view !== 'top' && (
            <Button
              onClick={() => {
                onChange({ theme: themes });
              }}
            >
              추천 탭에서 보기
            </Button>
          )
        }
      >
        후기가 더 모이면 볼 수 있어요.
      </Notice>
    );
  }

  const search: ListSearch = { theme: themes, view, season };
  const inSeason = placesInSeason(chosen.seasonal, season);
  // Each place is there once: those of the season are not repeated below.
  const notInSeason = (places: PickedPlace[]) =>
    places.filter((place) => !inSeason.some(({ id }) => id === place.id));
  const seasonReason = ({ seasons }: PickedPlace) =>
    seasons?.find((label) => seasonKey(label) === season)?.line;
  const rows = (places: PickedPlace[]) =>
    places.map((place) => (
      <PlaceRow
        key={place.id}
        place={place}
        city={city}
        search={search}
        reason={
          (inSeason.includes(place) && seasonReason(place)) ||
          writtenLine(place, search) ||
          place.reason?.text
        }
        seasons={place.seasons}
        meta={placeMeta(place.category, place.authorCount)}
      />
    ));
  const label = themeLabel(themes);
  const chosenRest = notInSeason(chosen.places);
  const othersRest = notInSeason(others.flatMap((page) => page.places));

  return (
    <>
      {season && inSeason.length > 0 && (
        <>
          <div className={styles.inSeason}>
            <h2>{seasonPlaces(season)}</h2>
            <p>{seasonNote(season)}</p>
          </div>
          <ul>{rows(inSeason)}</ul>
          {chosenRest.length > 0 && (
            <h2 className={styles.rest}>
              {themes.length > 0 ? '그 밖의 추천 장소' : '그 밖에 많이 찾는 곳'}
            </h2>
          )}
        </>
      )}
      {isEmpty && inSeason.length === 0 ? (
        <Notice
          title={emptyTitle(view, themes)}
          actions={
            <>
              {view !== 'top' && (
                <Button
                  onClick={() => {
                    onChange({ theme: themes });
                  }}
                >
                  추천 탭에서 보기
                </Button>
              )}
              <Button
                onClick={() => {
                  onChange({ view, season });
                }}
              >
                모든 테마 보기
              </Button>
            </>
          }
        >
          {chosen.total > 0
            ? '대신 이 테마의 후기에 나온 곳을 아래에 모았어요.'
            : '다른 테마를 골라 보세요.'}
        </Notice>
      ) : (
        <>
          <ul className={inSeason.length > 0 ? undefined : styles.list}>{rows(chosenRest)}</ul>
          {themes.length > 0 && view !== 'top' && chosen.places.length < FEW && (
            <div className={styles.more}>
              <Button
                onClick={() => {
                  onChange({ theme: themes });
                }}
              >
                추천 탭에서 &apos;{label}&apos; 더 보기
              </Button>
            </div>
          )}
        </>
      )}
      {othersRest.length > 0 && (
        <>
          {/* These pages are looser: one article with the theme is enough. */}
          {themes.length > 0 && (
            <h2 className={styles.group}>&apos;{label}&apos; 후기에 나온 다른 곳</h2>
          )}
          <ul>{rows(othersRest)}</ul>
        </>
      )}
      {isFetchNextPageError ? (
        <LoadError what="다음 장소를" onRetry={() => void fetchNextPage()} />
      ) : wantsOthers ? (
        <LoadingRows count={3} />
      ) : (
        hasNextPage && (
          <div className={styles.more}>
            <Button onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
              {isFetchingNextPage ? '불러오는 중이에요' : '더 보기'}
            </Button>
          </div>
        )
      )}
      <p className={styles.foot}>
        {themes.length > 0
          ? `'${label}' 후기에 나온 곳까지 모두 ${chosen.total}곳이에요.`
          : `${city} 장소 ${chosen.total}곳을 많이 찾는 순서로 보여 드려요.`}
      </p>
    </>
  );
}
