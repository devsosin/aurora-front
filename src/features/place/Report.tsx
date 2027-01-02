import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { Icon } from '../../components/Icon';
import { Button } from '../../components/ui';
import { sendReport } from '../../lib/api/queries';
import type { PlaceStatus, ReportAnswer } from '../../lib/api/types';
import styles from './place.module.css';

interface Question {
  text: string;
  answers: [ReportAnswer, string][];
}

const QUESTIONS: Record<PlaceStatus['kind'] | 'open' | 'unknown', Question> = {
  closed: {
    text: '혹시 지금 영업하고 있나요?',
    answers: [
      ['open', '영업하고 있어요'],
      ['same', '영업하지 않아요'],
    ],
  },
  paused: {
    text: '벌써 다시 열었나요?',
    answers: [
      ['open', '다시 열었어요'],
      ['same', '아직 쉬고 있어요'],
    ],
  },
  partial: {
    text: '벌써 다시 열었나요?',
    answers: [
      ['open', '전부 열었어요'],
      ['same', '아직 일부만 열어요'],
    ],
  },
  open: {
    text: '이 정보가 지금도 맞나요?',
    answers: [
      ['same', '맞아요'],
      ['differs', '달라요'],
      ['closed', '폐업했어요'],
    ],
  },
  // Most places: nothing was checked yet.
  unknown: {
    text: '이곳에 달라진 점이 있나요?',
    answers: [
      ['closed', '폐업했어요'],
      ['differs', '달라졌어요'],
    ],
  },
};

/** The buttons are gone: the focus goes on to what took their place, which also reads it out. */
const focusOn = (element: HTMLElement | null) => {
  element?.focus({ preventScroll: true });
};

interface ReportProps {
  placeId: number;
  about: keyof typeof QUESTIONS;
  /** Says so above the question: see `isUnconfirmed` */
  isUnconfirmed?: boolean;
}

/** One tap sends an answer. */
export function Report({ placeId, about, isUnconfirmed = false }: ReportProps) {
  const questionId = useId();
  const report = useMutation({
    mutationFn: (answer: ReportAnswer) => sendReport(placeId, answer),
    // Without a connection it fails at once instead of waiting for one.
    networkMode: 'always',
  });
  const { text, answers } = QUESTIONS[about];
  const isQuiet = about === 'unknown';
  const className = isQuiet ? `${styles.report} ${styles.quiet}` : styles.report;
  const block = report.isSuccess ? (
    <p ref={focusOn} tabIndex={-1} className={`${className} ${styles.thanks}`}>
      <Icon name="check" />
      알려 주셔서 고마워요. 확인해 볼게요.
    </p>
  ) : (
    <div className={className} role="group" aria-labelledby={questionId}>
      {isQuiet ? <p id={questionId}>{text}</p> : <h3 id={questionId}>{text}</h3>}
      <div className={styles.answers}>
        {answers.map(([answer, label]) => (
          <Button
            key={answer}
            disabled={report.isPending}
            onClick={() => {
              report.mutate(answer);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {report.isError && <p role="alert">보내지 못했어요. 잠시 뒤에 다시 눌러 주세요.</p>}
    </div>
  );
  return (
    <>
      {isUnconfirmed && (
        <p className={styles.unconfirmed}>
          영업하는지 아직 확인하지 못했어요. 가기 전에 한 번 확인해 주세요.
        </p>
      )}
      {block}
    </>
  );
}
