import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMemo, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { addNotes } from '../../components/routeActions';
import { hasRouteCard } from '../../components/screen';
import { showToast } from '../../components/toast';
import { Button, ButtonLink, Notice, backLink, field, primaryButton } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import { buildQuestion, readAnswer } from '../../lib/trip/question';
import { updateTrip, useTrip } from '../../lib/trip/store';
import type { Trip } from '../../lib/trip/types';
import { CHECK_ITEMS } from '../../lib/trip/types';
import { WITH, isCompanion } from '../../lib/words';
import styles from './check.module.css';

const CHATS = [
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/new'],
  ['Gemini', 'https://gemini.google.com/app'],
] as const;

/** A question for the user's own AI, and its answer back as notes. Nothing is sent by the app. */
export function CheckPage(): ReactNode {
  const { city } = useParams({ from: '/city/$city/check' });
  const search = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  const trip = useTrip(city);
  const { days, date, companion, items, answer, asked } = trip;
  const question = useRef<HTMLPreElement>(null);
  const places = useMemo(() => days.flat(), [days]);
  useShowOnMap({ places, frame: `my-route|${city}`, whole: true });
  usePageTitle('AI로 확인하기');
  usePanelPage(`check|${city}`);

  const change = (next: Partial<Trip>) => {
    updateTrip(city, next);
  };
  const rememberNumbers = () => {
    change({ asked: places.map((place) => place.id) });
  };
  const text = buildQuestion(city, trip);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      rememberNumbers();
      showToast('질문을 복사했어요');
    } catch {
      // Not allowed, or no secure page. Copying by hand is noticed by `onCopy`.
      if (question.current) getSelection()?.selectAllChildren(question.current);
      showToast('질문을 선택했어요. 직접 복사하세요');
    }
  };

  const keepNotes = () => {
    const inRoute = new Set(places.map((place) => String(place.id)));
    const numbered = asked.length > 0 ? asked : places.map((place) => place.id);
    const notes = Object.fromEntries(
      Object.entries(readAnswer(answer, numbered)).filter(([id]) => inRoute.has(id)),
    );
    if (Object.keys(notes).length === 0) {
      showToast('[1]처럼 번호로 시작하는 줄을 찾지 못했어요');
      return;
    }
    addNotes(city, notes);
    if (!hasRouteCard()) {
      void navigate({ to: '/city/$city/my-route', params: { city }, search });
    }
  };

  return (
    <>
      <Link className={backLink} to="/city/$city/my-route" params={{ city }} search={search}>
        <Icon name="back" />내 경로
      </Link>
      {places.length === 0 ? (
        <Notice
          title="확인할 경로가 없어요"
          actions={
            <Link className={primaryButton} to="/city/$city" params={{ city }} search={search}>
              장소 고르기
            </Link>
          }
        >
          장소를 담으면 질문을 만들어 드려요.
        </Notice>
      ) : (
        <>
          <div className={styles.head}>
            <h1 tabIndex={-1}>떠나기 전에 AI로 확인하기</h1>
            <p>쓰고 있는 AI에 붙여 넣을 질문이에요. 받은 답은 장소마다 메모로 남아요.</p>
            <label className={styles.label}>
              첫날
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
              누구와
              <select
                className={field}
                value={companion ?? ''}
                onChange={(event) => {
                  const { value } = event.target;
                  change({ companion: isCompanion(value) ? value : null });
                }}
              >
                <option value="">정하지 않았어요</option>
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
              <label htmlFor="answer">받은 답</label>
            </h2>
            <textarea
              id="answer"
              className={`${field} ${styles.answer}`}
              placeholder="[1] 답을 여기에 붙여 넣으세요"
              value={answer}
              onChange={(event) => {
                change({ answer: event.target.value });
              }}
            />
            <Button primary onClick={keepNotes} disabled={!answer.trim()}>
              메모로 남기기
            </Button>
          </section>
        </>
      )}
    </>
  );
}
