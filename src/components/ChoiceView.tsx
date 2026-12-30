import { Fragment } from 'react';
import styles from './ChoiceView.module.css';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { ask, useChoice } from './choice';
import { colorVar, dayColor } from './dayColor';

/** Shows the question that is asked: next to its button, on a phone at the lower end. */
export function ChoiceView() {
  const choice = useChoice();
  if (!choice) return null;
  const close = () => {
    ask(null);
  };
  return (
    <Dialog title={choice.title} at={choice.at} onClose={close}>
      {choice.text && <p>{choice.text}</p>}
      <div className={styles.options}>
        {choice.options.map(({ label, detail, icon, photo, day, isChosen, isApart, run }, i) => (
          <Fragment key={i}>
            {isApart && <hr />}
            <button
              type="button"
              aria-current={isChosen || undefined}
              onClick={() => {
                close();
                run();
              }}
            >
              {photo ? (
                <img src={photo} alt="" />
              ) : day === undefined ? (
                <span className={styles.icon}>{icon && <Icon name={icon} />}</span>
              ) : (
                <span className={styles.day} style={colorVar(dayColor(day))} aria-hidden="true">
                  {day + 1}
                </span>
              )}
              <span>
                {label} {detail && <small>{detail}</small>}
              </span>
              {isChosen && <Icon name="check" />}
            </button>
          </Fragment>
        ))}
      </div>
      <button type="button" className={styles.close} aria-label="닫기" onClick={close}>
        <Icon name="close" />
      </button>
    </Dialog>
  );
}
