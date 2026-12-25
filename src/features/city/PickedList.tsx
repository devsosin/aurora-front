import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { PlaceRow } from '../../components/PlaceRow';
import { Button, LoadError, LoadingRows, Notice } from '../../components/ui';
import { picksQuery } from '../../lib/api/queries';
import type { PickedPlace, View } from '../../lib/api/types';
import type { ListSearch } from '../../lib/search';
import type { ThemeKey } from '../../lib/themes';
import { themeLabel } from '../../lib/themes';
import { VIEW_LABEL, placeMeta } from '../../lib/words';
import styles from './city.module.css';
import { emptyTitle } from './summary';

interface PickedListProps {
  city: string;
  view: View;
  themes: ThemeKey[];
  onChange: (search: ListSearch) => void;
}

/** Fewer places than this in a view: the recommended ones with the theme are worth a look. */
const FEW = 5;

/** The chosen places of a view and theme, then the other places page by page. */
export function PickedList({ city, view, themes, onChange }: PickedListProps) {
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
        title={`${city}에는 ${VIEW_LABEL[view]} 보기가 아직 없어요`}
        actions={
          view !== 'top' && (
            <Button
              onClick={() => {
                onChange({ theme: themes });
              }}
            >
              추천 보기
            </Button>
          )
        }
      >
        다녀온 글이 더 모이면 열려요.
      </Notice>
    );
  }

  const search: ListSearch = { theme: themes, view };
  const rows = (places: PickedPlace[]) =>
    places.map((place) => (
      <PlaceRow
        key={place.id}
        place={place}
        city={city}
        search={search}
        reason={place.reason?.text}
        meta={placeMeta(place.category, place.authorCount)}
      />
    ));
  const label = themeLabel(themes);

  return (
    <>
      {isEmpty ? (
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
                  추천에서 보기
                </Button>
              )}
              <Button
                onClick={() => {
                  onChange({ view });
                }}
              >
                모든 테마 보기
              </Button>
            </>
          }
        >
          {chosen.total > 0
            ? '대신 이 테마의 글에 나온 곳을 아래에 모았어요.'
            : '다른 테마를 골라 보세요.'}
        </Notice>
      ) : (
        <>
          <ul className={styles.list}>{rows(chosen.places)}</ul>
          {themes.length > 0 && view !== 'top' && chosen.places.length < FEW && (
            <div className={styles.more}>
              <Button
                onClick={() => {
                  onChange({ theme: themes });
                }}
              >
                추천에서 {label} 장소 보기
              </Button>
            </div>
          )}
        </>
      )}
      {others.length > 0 && (
        <>
          {/* These pages are looser: one article with the theme is enough. */}
          {themes.length > 0 && <h2 className={styles.group}>{label} 글에 나온 다른 곳</h2>}
          <ul>{rows(others.flatMap((page) => page.places))}</ul>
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
          ? `${label} 글에 나온 곳까지 모두 ${chosen.total}곳이에요.`
          : `${city}에는 모두 ${chosen.total}곳이 있어요. 자주 찾는 곳부터 보여 드려요.`}
      </p>
    </>
  );
}
