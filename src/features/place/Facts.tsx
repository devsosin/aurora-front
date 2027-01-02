import type { PlaceFact } from '../../lib/api/types';
import { bySource, dateText, sourceHref, statusLine } from '../../lib/facts';
import type { stateOf } from '../../lib/facts';
import { line } from '../../lib/words';
import { sourceLink } from '../../components/ui';
import { Report } from './Report';
import styles from './place.module.css';

const LABEL: Record<PlaceFact['kind'], string> = {
  closed: '폐업',
  paused: '휴업',
  partial: '이용 범위',
  open: '영업',
  hours: '운영 시간',
  fee: '요금',
  booking: '예약',
};

interface StateNoticeProps {
  placeId: number;
  state: NonNullable<ReturnType<typeof stateOf>>;
}

/** Why one cannot go as usual, and right there the question whether that is still so. */
export function StateNotice({ placeId, state }: StateNoticeProps) {
  const title = statusLine(state);
  return (
    <section className={`${styles.warning} ${styles.state}`}>
      <h2>{title}</h2>
      {line(state.text) !== title && <p>{state.text}</p>}
      <Source fact={state} />
      <Report placeId={placeId} about={state.kind} />
    </section>
  );
}

interface FactsProps {
  placeId: number;
  facts: PlaceFact[];
  /** Not when the notice has already asked */
  asks: boolean;
  isUnconfirmed: boolean;
}

export function Facts({ placeId, facts, asks, isUnconfirmed }: FactsProps) {
  if (facts.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2>가기 전에 알아 두세요</h2>
      {bySource(facts).map((group) => (
        <div key={group.map(({ kind, text }) => `${kind}|${text}`).join()} className={styles.facts}>
          <dl>
            {group.map(({ kind, text }) => (
              <div key={`${kind}|${text}`}>
                <dt>{LABEL[kind]}</dt>
                <dd>{line(text)}</dd>
              </div>
            ))}
          </dl>
          {group[0] && <Source fact={group[0]} />}
        </div>
      ))}
      {asks && <Report placeId={placeId} about="open" isUnconfirmed={isUnconfirmed} />}
    </section>
  );
}

/** When it was checked, and where. */
function Source({ fact }: { fact: PlaceFact }) {
  const href = sourceHref(fact.sourceUrl);
  const label = fact.sourceLabel ?? (href && '출처 보기');
  if (!fact.checkedOn && !label) return null;
  return (
    <p className={styles.checked}>
      {fact.checkedOn && <span>{dateText(fact.checkedOn)} 확인</span>}
      {href ? (
        <a className={sourceLink} href={href} target="_blank" rel="noopener">
          {label}
        </a>
      ) : (
        label && <span>{label}</span>
      )}
    </p>
  );
}
