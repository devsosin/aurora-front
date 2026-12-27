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

const QUESTIONS: Record<PlaceStatus['kind'] | 'open', Question> = {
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
  // `open` is only for places that were shut.
  partial: {
    text: '벌써 다시 열었나요?',
    answers: [
      ['differs', '전부 열었어요'],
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
};

/** The buttons are gone: the focus goes on to what took their place, which also reads it out. */
const focusOn = (element: HTMLElement | null) => {
  element?.focus({ preventScroll: true });
};

/** One tap sends an answer. */
export function Report({ placeId, about }: { placeId: number; about: keyof typeof QUESTIONS }) {
  const questionId = useId();
  const report = useMutation({
    mutationFn: (answer: ReportAnswer) => sendReport(placeId, answer),
    // Without a connection it fails at once instead of waiting for one.
    networkMode: 'always',
  });
  const { text, answers } = QUESTIONS[about];
  if (report.isSuccess) {
    return (
      <p ref={focusOn} tabIndex={-1} className={`${styles.report} ${styles.thanks}`}>
        <Icon name="check" />
        알려 주셔서 고마워요. 확인해 볼게요.
      </p>
    );
  }
  return (
    <div className={styles.report} role="group" aria-labelledby={questionId}>
      <h3 id={questionId}>{text}</h3>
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
}
