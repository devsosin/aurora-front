import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { useCity } from '../../components/destination';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { addNotes } from '../../components/routeActions';
import { hasRouteCard } from '../../components/screen';
import { showToast } from '../../components/toast';
import { Button, ButtonLink, Notice, backLink, field, primaryButton } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { citiesQuery } from '../../lib/api/queries';
import { buildQuestion, readAnswer } from '../../lib/trip/question';
import { updateTrip, useTrip, useTrips } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { CHECK_ITEMS } from '../../lib/trip/types';
import { CHECK_TITLE, WITH, isCompanion } from '../../lib/words';
import styles from './check.module.css';

const CHATS = [
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/new'],
  ['Gemini', 'https://gemini.google.com/app'],
] as const;

/** A question for the user's own AI, and its answer back as notes. Nothing is sent by the app. */
export function CheckPage(): ReactNode {
  const city = useCity();
  const search = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  const trip = useTrip();
  const hasUndated = useTrips().places.length > 0;
  const { days, date, companion, items, answer, asked } = trip;
  const question = useRef<HTMLPreElement>(null);
  const places = useMemo(() => days.flat(), [days]);
  useShowOnMap({ places, frame: `my-route|${trip.id}`, whole: true });
  usePageTitle(CHECK_TITLE);
  usePanelPage(`check|${city}`, { title: CHECK_TITLE });

  const change = (next: Partial<Trip>) => {
    updateTrip(next);
  };
  const rememberNumbers = () => {
    change({ asked: places.map((place) => place.id) });
  };
  const text = buildQuestion(trip, useQuery(citiesQuery).data);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      rememberNumbers();
      showToast('질문을 복사했어요');
    } catch {
      // Not allowed, or no secure page. Copying by hand is noticed by `onCopy`.
      if (question.current) getSelection()?.selectAllChildren(question.current);
      showToast('질문을 선택했어요. 직접 복사해 주세요.');
    }
  };

  const keepNotes = () => {
    const inRoute = new Set(places.map((place) => String(place.id)));
    const numbered = asked.length > 0 ? asked : places.map((place) => place.id);
    const notes = Object.fromEntries(
      Object.entries(readAnswer(answer, numbered)).filter(([id]) => inRoute.has(id)),
    );
    if (Object.keys(notes).length === 0) {
      showToast('답변에 [1] 같은 장소 번호가 없어요. 번호까지 함께 붙여 넣어 주세요.');
      return;
    }
    addNotes(notes);
    if (!hasRouteCard()) {
      void navigate({ to: '/city/$city/my-route', params: { city }, search });
    }
  };

  return (
    <>
      <Link className={backLink} to="/city/$city/my-route" params={{ city }} search={search}>
        <Icon name="back" />내 일정
      </Link>
      {places.length === 0 ? (
        <Notice
          title="점검할 일정이 없어요"
          actions={
            <Link
              className={primaryButton}
              to={hasUndated ? '/city/$city/my-route' : '/city/$city'}
              params={{ city }}
              search={search}
            >
              {hasUndated ? '날짜 정하러 가기' : '장소 고르기'}
            </Link>
          }
        >
          장소를 담고 날짜를 정하면 AI에 물어볼 질문을 만들어 드려요.
        </Notice>
      ) : (
        <>
          <div className={styles.head}>
            <h1 tabIndex={-1}>{CHECK_TITLE}</h1>
            <p>
              아래 질문을 복사해 ChatGPT 같은 AI에 물어보세요. 답변을 붙여 넣으면 장소별 메모로
              저장돼요.
            </p>
            <label className={styles.label}>
              여행 시작일
              <input
                type="date"
                className={field}
                value={date}
                onChange={(event) => {
                  change({ date: event.target.value });
                }}
              />
            </label>
            <label className={styles.label}>
              동행
              <select
                className={field}
                value={companion ?? ''}
                onChange={(event) => {
                  const { value } = event.target;
                  change({ companion: isCompanion(value) ? value : null });
                }}
              >
                <option value="">선택 안 함</option>
                {Object.entries(WITH).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className={styles.items}>
              <legend>확인할 것</legend>
              {CHECK_ITEMS.map(({ key, label }) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={items.includes(key)}
                    onChange={(event) => {
                      const { checked } = event.target;
                      change({
                        items: checked ? [...items, key] : items.filter((item) => item !== key),
                      });
                    }}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          </div>
          <section className={styles.section}>
            <h2 id="question">질문</h2>
            <pre
              ref={question}
              // Scrolls, so the keyboard must reach it.
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
              role="region"
              aria-labelledby="question"
              className={styles.question}
              onCopy={rememberNumbers}
            >
              {text}
            </pre>
            <Button primary onClick={() => void copy()}>
              질문 복사하기
            </Button>
            <div className={styles.chats}>
              {CHATS.map(([name, url]) => (
                <ButtonLink key={name} href={url}>
                  {name}
                </ButtonLink>
              ))}
            </div>
          </section>
          <section className={styles.section}>
            <h2>
              <label htmlFor="answer">AI 답변</label>
            </h2>
            <textarea
              id="answer"
              className={`${field} ${styles.answer}`}
              placeholder="AI 답변을 여기에 붙여 넣으세요"
              value={answer}
              onChange={(event) => {
                change({ answer: event.target.value });
              }}
            />
            <Button primary onClick={keepNotes} disabled={!answer.trim()}>
              메모로 저장하기
            </Button>
          </section>
        </>
      )}
    </>
  );
}
